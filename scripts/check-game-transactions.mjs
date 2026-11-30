import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Actual PostgreSQL in an ephemeral WASM database. Only Supabase's hosted auth
// schema/roles and UUID extension are stubbed; all application migrations run.
const db = new PGlite();
const hunter = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks++; };
const rpc = async (name, args) => (await db.query(`SELECT public.${name}(${args.map((_, i) => `$${i + 1}`).join(',')}) AS result`, args)).rows[0].result;
const reject = async (name, args, code) => { await assert.rejects(() => rpc(name, args), error => error.code === code); checks++; };
try {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'authenticated'::text $$;
    CREATE FUNCTION public.uuid_generate_v4() RETURNS uuid LANGUAGE sql AS $$ SELECT gen_random_uuid() $$;
  `);
  const files = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(file => file.endsWith('.sql')).sort();
  for (const file of files) {
    const sql = await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8');
    try { await db.exec(sql); } catch (error) { throw new Error(`Migration ${file}: ${error.message}`, { cause: error }); }
  }
  await db.exec(await readFile(new URL('../supabase/seed-shadows.sql', import.meta.url), 'utf8'));
  check((await db.query('SELECT count(*) AS count FROM public.shadows')).rows[0].count === 17, 'fresh schema seeds all shadows');
  await db.query(`INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,'demo@example.invalid','{"username":"Demo"}'),($2,'other@example.invalid','{"username":"Other"}')`, [hunter, other]);
  check((await db.query('SELECT count(*) AS count FROM public.user_stats')).rows[0].count === 2, 'auth trigger creates stats');

  await db.query(`INSERT INTO public.daily_quests(user_id,quest_date,quests) VALUES ($1,(now() AT TIME ZONE 'UTC')::date,$2::jsonb)`, [hunter, JSON.stringify([{id:'q1',target:10,current:0,completed:false,xp_reward:200},{id:'q2',target:10,current:0,completed:false,xp_reward:300}])]);
  await reject('record_quest_progress', [hunter,'q1',null,true], '22023');
  check((await rpc('record_quest_progress',[hunter,'q1',10,false])).xpEarned === 0, 'partial daily completion does not award all-day bonus');
  const complete = await rpc('record_quest_progress',[hunter,'q2',20,false]);
  check(complete.xpEarned === 500 && complete.newXp === 500, 'daily completion awards persisted quest reward sum once');
  const replay = await rpc('record_quest_progress',[hunter,'q2',10,false]);
  check(replay.xpEarned === 0 && replay.newXp === 500, 'quest replay cannot award XP twice');
  check((await rpc('record_quest_progress',[hunter,'q1',0,false])).newCurrent === 10, 'stale progress cannot reopen completed quest');

  const requestId = '00000000-0000-4000-8000-000000000010';
  const workout = await rpc('award_workout_xp',[hunter,600,requestId]);
  check(workout.newLevel === 2 && workout.newXp === 100 && workout.statPointsAwarded === 3, 'workout level-up commits XP and points together');
  const retry = await rpc('award_workout_xp',[hunter,600,requestId]);
  check(retry.alreadyAwarded && retry.amountAwarded === 0 && retry.newXp === 100, 'workout retry is idempotent');
  await reject('award_workout_xp',[hunter,601,requestId], '22023');
  check((await db.query('SELECT total_workouts FROM public.user_stats WHERE user_id=$1',[hunter])).rows[0].total_workouts === 1, 'workout count persists once across reward retries');
  await reject('advance_hunter_rank',[hunter,'E',true], '42501');
  await db.query(`UPDATE public.users SET level=10 WHERE id=$1;`, [hunter]);
  await db.query(`UPDATE public.user_stats SET total_xp_earned=5000 WHERE user_id=$1`, [hunter]);
  const rank = await rpc('advance_hunter_rank',[hunter,'E',true]);
  check(rank.newRank === 'D' && rank.xpBonus === 1000 && rank.statPoints === 5, 'rank advance applies saved-rank gates and fixed bonus');
  const rankRetry = await rpc('advance_hunter_rank',[hunter,'E',true]);
  check(rankRetry.alreadyAdvanced && rankRetry.xpBonus === 0 && rankRetry.statPoints === 0, 'trial retry cannot advance another rank');
  await db.query('UPDATE public.users SET level=20 WHERE id=$1',[hunter]);
  await db.query('UPDATE public.user_stats SET total_xp_earned=20000 WHERE user_id=$1',[hunter]);
  await rpc('advance_hunter_rank',[hunter,'D',false]);
  await reject('advance_hunter_rank',[hunter,'D',true], '42501');

  const boss = await rpc('spawn_world_boss',['Test Gate',100,'test-gate',200]);
  const sameBoss = await rpc('spawn_world_boss',['Other Gate',100,'other-gate',200]);
  check(boss.id === sameBoss.id, 'visitors share the active world boss');
  await reject('claim_boss_reward',[hunter,boss.id], '22023');
  const damage = await rpc('damage_world_boss',[hunter,boss.id,100]);
  check(damage.bossDefeated && damage.damageDealt === 100, 'bounded damage atomically defeats boss');
  await reject('claim_boss_reward',[other,boss.id], '22023');
  const reward = await rpc('claim_boss_reward',[hunter,boss.id]);
  check(reward.xpEarned === 200 && reward.extraction_tokens === 1, 'contributor receives one boss reward and token');
  const bossRetry = await rpc('claim_boss_reward',[hunter,boss.id]);
  check(bossRetry.alreadyClaimed && bossRetry.xpEarned === 0 && bossRetry.extraction_tokens === 1, 'boss retry cannot mint more tokens');

  const permissions = await db.query(`SELECT has_function_privilege('authenticated','public.award_workout_xp(uuid,integer,uuid)','EXECUTE') AS client, has_function_privilege('service_role','public.award_workout_xp(uuid,integer,uuid)','EXECUTE') AS server`);
  check(!permissions.rows[0].client && permissions.rows[0].server, 'privileged transaction RPCs are service-role only');
  console.log(`PostgreSQL checks passed: ${files.length} migrations, 17 seeded shadows, ${checks} assertions.`);
} finally { await db.close(); }
