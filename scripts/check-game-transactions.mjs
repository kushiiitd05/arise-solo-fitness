import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Actual PostgreSQL in an ephemeral WASM database. Only Supabase's hosted auth
// schema/roles, default table grants and UUID extension are stubbed; all
// application migrations run. Nothing here touches a hosted Supabase project.
let db = new PGlite();
const hunter = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const third = '00000000-0000-4000-8000-000000000003';
const rid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let checks = 0;
const check = (condition, message) => { assert.ok(condition, message); checks++; };
const rpc = async (name, args) => (await db.query(`SELECT public.${name}(${args.map((_, i) => `$${i + 1}`).join(',')}) AS result`, args)).rows[0].result;
const reject = async (name, args, code) => { await assert.rejects(() => rpc(name, args), error => error.code === code); checks++; };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
// Runs one statement as a signed-in browser client (Supabase `authenticated` role).
const asClient = async (userId, sql, params = [], role = 'authenticated') => {
  try {
    return await db.transaction(async tx => {
      await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [userId]);
      await tx.exec(`SET LOCAL ROLE ${role}`);
      const result = await tx.query(sql, params);
      return { rows: result.rows, affected: result.affectedRows ?? 0 };
    });
  } catch (error) { return { error }; }
};
const blocked = async (sql, params, message) => { const r = await asClient(hunter, sql, params); check(r.error !== undefined || r.affected === 0, message); };
const today = `(now() AT TIME ZONE 'UTC')::date`;

// Only what hosted Supabase provides before any application migration runs.
const supabaseStubs = `
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'authenticated'::text $$;
    CREATE FUNCTION public.uuid_generate_v4() RETURNS uuid LANGUAGE sql AS $$ SELECT gen_random_uuid() $$;
    -- Supabase's default privileges: API roles receive full table grants and RLS is the only guard.
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
`;
const readSql = path => readFile(new URL(`../supabase/${path}`, import.meta.url), 'utf8');
const migrationFiles = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(file => file.endsWith('.sql')).sort();
const applyMigrations = async selected => {
  for (const file of selected) {
    const sql = await readSql(`migrations/${file}`);
    try { await db.exec(sql); } catch (error) { throw new Error(`Migration ${file}: ${error.message}`, { cause: error }); }
  }
};

try {
  await db.exec(supabaseStubs);
  await applyMigrations(migrationFiles);
  await db.exec(await readSql('seed-shadows.sql'));
  check((await one('SELECT count(*) AS count FROM public.shadows')).count === 17, 'fresh schema seeds all shadows');
  await db.query(`INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,'demo@example.invalid','{"username":"Demo"}'),($2,'other@example.invalid','{"username":"Other"}'),($3,'third@example.invalid','{"username":"Third"}')`, [hunter, other, third]);
  check((await one('SELECT count(*) AS count FROM public.user_stats')).count === 3, 'auth trigger creates stats');

  // ── A: browser clients cannot write progression, quests, inventory or catalogs ──
  const unprotected = await db.query(`SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity`);
  check(unprotected.rows.length === 0, `every public table has RLS enabled (missing: ${unprotected.rows.map(r => r.relname).join(', ')})`);
  const writable = await db.query(`SELECT c.relname AS table_name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname NOT IN ('guild_chat_messages','guild_members','guilds')
      AND (has_table_privilege('authenticated', c.oid, 'INSERT') OR has_table_privilege('authenticated', c.oid, 'UPDATE')
        OR has_table_privilege('authenticated', c.oid, 'DELETE'))`);
  check(writable.rows.length === 0, `clients hold no write grants outside guild social tables (found: ${writable.rows.map(r => r.table_name).join(', ')})`);
  await blocked('UPDATE public.users SET level = 99, current_xp = 999999, hunter_rank = $2 WHERE id = $1', [hunter, 'S'], 'client cannot edit level, XP or rank');
  await blocked('UPDATE public.user_stats SET available_stat_points = 999, current_streak = 999 WHERE user_id = $1', [hunter], 'client cannot edit stats');
  await blocked(`INSERT INTO public.daily_quests (user_id, quest_date, quests) VALUES ($1, ${today} + 1, '[]')`, [hunter], 'client cannot create quest rows');
  await db.query(`INSERT INTO public.daily_quests(user_id,quest_date,quests) VALUES ($1,${today},$2::jsonb)`, [hunter, JSON.stringify([
    {id:'dq1',type:'PUSHUP',name:'Push-ups',target:10,current:0,completed:false,xp_reward:999999},
    {id:'dq2',type:'PLANK',name:'Plank (seconds)',target:30,current:0,completed:false,xp_reward:200}])]);
  await blocked(`UPDATE public.daily_quests SET quests = '[]', all_completed = true WHERE user_id = $1`, [hunter], 'client cannot rewrite quest targets or rewards');
  await blocked('DELETE FROM public.daily_quests WHERE user_id = $1', [hunter], 'client cannot delete quest rows');
  check((await asClient(hunter, 'SELECT id FROM public.daily_quests WHERE user_id = $1', [hunter])).rows?.length === 1, 'client can still read own quests');
  check((await asClient(hunter, 'SELECT id FROM public.daily_quests WHERE user_id = $1', [other])).rows?.length === 0, 'client cannot read another hunter quests');
  const badge = (await one(`SELECT id FROM public.items WHERE name = 'Hunter''s Badge' ORDER BY created_at, id LIMIT 1`)).id;
  const relic = (await one(`INSERT INTO public.items (name, item_type, rarity) VALUES ('Monarch Relic', 'EQUIPMENT', 'MYTHIC') RETURNING id`)).id;
  await blocked('INSERT INTO public.user_inventory (user_id, item_id, quantity) VALUES ($1, $2, 99)', [hunter, relic], 'client cannot grant itself items');
  await blocked('UPDATE public.user_inventory SET quantity = 99 WHERE user_id = $1', [hunter], 'client cannot edit item quantities');
  await blocked(`INSERT INTO public.workout_logs (user_id, started_at, duration_seconds, total_xp_earned) VALUES ($1, now(), 1, 99999)`, [hunter], 'client cannot forge workout history');
  await blocked(`INSERT INTO public.items (name, item_type) VALUES ('Forged Blade', 'EQUIPMENT')`, [], 'client cannot add catalog items');
  await blocked(`INSERT INTO public.notifications (user_id, title) VALUES ($1, 'x')`, [hunter], 'client cannot write notifications');
  check((await asClient(hunter, 'SELECT id FROM public.items')).rows?.length >= 5, 'signed-in clients can read the item catalog');
  check((await asClient('', 'SELECT id FROM public.users WHERE id = $1', [hunter], 'anon')).rows?.length === 0, 'anonymous clients cannot read hunter profiles');
  const saved = await one('SELECT u.level, u.current_xp, u.hunter_rank, s.available_stat_points FROM public.users u JOIN public.user_stats s ON s.user_id = u.id WHERE u.id = $1', [hunter]);
  check(saved.level === 1 && Number(saved.current_xp) === 0 && saved.hunter_rank === 'E' && saved.available_stat_points === 0, 'blocked client writes left progression unchanged');

  // ── A: starter items are seeded once and granted once, server-side ──
  const starter = await db.query(`SELECT i.name, ui.quantity, ui.equipped FROM public.user_inventory ui JOIN public.items i ON i.id = ui.item_id WHERE ui.user_id = $1 ORDER BY i.name`, [hunter]);
  check(starter.rows.length === 5, 'signup grants the five starter items');
  check(starter.rows.some(r => r.name === "Hunter's Badge" && r.equipped && r.quantity === 1) && starter.rows.some(r => r.name === 'Health Potion' && r.quantity === 3), 'starter quantities and equipped badge match the old client grant');
  check((await rpc('grant_starter_items', [hunter])) === 0, 'repeated starter grant adds nothing');
  check((await one('SELECT count(*) AS count FROM public.user_inventory WHERE user_id = $1', [hunter])).count === 5, 'starter items cannot be granted twice');
  await assert.rejects(() => db.query('INSERT INTO public.user_inventory (user_id, item_id) VALUES ($1, $2)', [hunter, badge]), error => error.code === '23505'); checks++;

  // ── C/E/B/F: server-computed workout XP drives quest progress, capped rewards and streaks ──
  await reject('record_quest_progress', [hunter, 'dq1', 10, false], '22023');
  await reject('record_quest_progress', [hunter, 'dq1', null, true], '22023');
  await reject('record_workout_session', [hunter, rid(90), 'cardio', 5, 0], '22023');
  await reject('record_workout_session', [hunter, rid(91), 'pushup', 201, 0], '22023');
  await reject('record_workout_session', [hunter, rid(92), 'pushup', 0, 0], '22023');
  const first = await rpc('record_workout_session', [hunter, rid(10), 'pushup', 6, 40]);
  check(first.xpAwarded === 63 && first.unitsAccepted === 6 && first.questXp === 0, 'workout XP is computed from accepted reps, saved level and rank');
  check(first.quests.find(q => q.id === 'dq1').current === 6 && !first.allCompleted, 'accepted reps advance the matching quest');
  const retry = await rpc('record_workout_session', [hunter, rid(10), 'pushup', 6, 40]);
  check(retry.alreadyAwarded && retry.xpAwarded === 63 && Number((await one('SELECT current_xp FROM public.users WHERE id = $1', [hunter])).current_xp) === 63, 'workout retry returns the saved outcome without a second award');
  check(retry.quests.find(q => q.id === 'dq1').current === 6, 'workout retry does not double-count quest reps');
  await reject('record_workout_session', [hunter, rid(10), 'pushup', 7, 40], '22023');
  const pushups = await rpc('record_workout_session', [hunter, rid(11), 'pushup', 10, 40]);
  check(pushups.quests.find(q => q.id === 'dq1').completed && pushups.questXp === 0, 'one quest cleared does not pay the all-day reward');
  const plank = await rpc('record_workout_session', [hunter, rid(12), 'plank', 30, 30]);
  check(plank.xpAwarded === 94 && plank.allCompleted, 'a self-reported timed hold clears the plank quest');
  check(plank.questXp === 440, `daily reward is clamped server-side (240 + 200), got ${plank.questXp}`);
  check(plank.currentStreak === 1 && plank.chapter_newly_unlocked === true, 'first clear starts a streak and unlocks a chapter');
  const hunterStats = await one('SELECT current_streak, longest_streak, total_workouts FROM public.user_stats WHERE user_id = $1', [hunter]);
  check(hunterStats.current_streak === 1 && hunterStats.longest_streak === 1 && hunterStats.total_workouts === 3, 'streak and workout count are persisted');
  check((await one('SELECT count(*) AS count FROM public.workout_logs WHERE user_id = $1', [hunter])).count === 3, 'server records one history row per accepted session');
  check((await rpc('record_quest_progress', [hunter, 'dq1', null, true])).xpEarned === 0, 'quest completion replay cannot award XP twice');
  check(Number((await one('SELECT current_xp FROM public.users WHERE id = $1', [hunter])).current_xp) === 63 + 105 + 94 + 440, 'saved XP equals workout plus clamped quest reward');

  await db.query(`INSERT INTO public.daily_quests(user_id,quest_date,quests,all_completed) VALUES ($1,${today} - 1,'[]',true)`, [other]);
  await db.query('UPDATE public.user_stats SET current_streak = 4, longest_streak = 4 WHERE user_id = $1', [other]);
  await db.query(`INSERT INTO public.daily_quests(user_id,quest_date,quests) VALUES ($1,${today},$2::jsonb)`, [other, JSON.stringify([{id:'dq1',type:'SQUAT',name:'Squats',target:5,current:0,completed:false,xp_reward:100}])]);
  const streak = await rpc('record_workout_session', [other, rid(20), 'squat', 5, 30]);
  check(streak.currentStreak === 5 && (await one('SELECT longest_streak FROM public.user_stats WHERE user_id = $1', [other])).longest_streak === 5, 'clearing the day after a cleared day extends the streak');
  const accepted = [];
  for (let n = 21; n <= 26; n++) accepted.push((await rpc('record_workout_session', [other, rid(n), 'squat', 200, 60])).unitsAccepted);
  check(accepted.join(',') === '200,200,200,200,195,0', `daily rep cap clips accepted work (got ${accepted.join(',')})`);
  const capped = await rpc('record_workout_session', [other, rid(27), 'squat', 10, 0]);
  check(capped.xpAwarded === 0 && capped.capped === true, 'work past the daily cap earns no XP');

  // ── F: the missed-day penalty is decided server-side and is informational only ──
  await db.query(`INSERT INTO public.daily_quests(user_id,quest_date,quests) VALUES ($1,${today} - 1,'[]')`, [third]);
  await db.query('UPDATE public.user_stats SET current_streak = 3, longest_streak = 3 WHERE user_id = $1', [third]);
  const before = await one('SELECT u.current_xp, u.level, s.available_stat_points FROM public.users u JOIN public.user_stats s ON s.user_id = u.id WHERE u.id = $1', [third]);
  const penalty = await rpc('check_daily_penalty', [third]);
  check(penalty.penalty === true && penalty.currentStreak === 0, 'missed day is reported once and breaks the streak');
  const after = await one('SELECT u.current_xp, u.level, s.available_stat_points, s.longest_streak FROM public.users u JOIN public.user_stats s ON s.user_id = u.id WHERE u.id = $1', [third]);
  check(after.current_xp === before.current_xp && after.level === before.level && after.available_stat_points === before.available_stat_points && after.longest_streak === 3, 'penalty never removes XP, levels, points or best streak');
  check((await rpc('check_daily_penalty', [third])).penalty === false, 'penalty notice is shown once per missed day');
  check((await rpc('check_daily_penalty', [hunter])).penalty === false && (await one('SELECT current_streak FROM public.user_stats WHERE user_id = $1', [hunter])).current_streak === 1, 'a hunter who cleared today keeps the streak');

  // ── Rank, boss and permission regressions ──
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

  // ── World boss: damage comes only from committed workout sessions ──
  const boss = await rpc('spawn_world_boss',['Test Gate',1500,'test-gate',200]);
  const sameBoss = await rpc('spawn_world_boss',['Other Gate',100,'other-gate',200]);
  check(boss.id === sameBoss.id, 'visitors share the active world boss');
  const bossHp = async () => (await one('SELECT current_hp FROM public.world_bosses WHERE id = $1', [boss.id])).current_hp;
  const strike = await rpc('record_workout_session', [hunter, rid(30), 'pushup', 10, 40]);
  check(await bossHp() === 1500 - strike.xpAwarded * 5, `a saved workout strikes the boss for 5x its server XP (hp ${await bossHp()})`);
  await rpc('record_workout_session', [hunter, rid(30), 'pushup', 10, 40]);
  check(await bossHp() === 1500 - strike.xpAwarded * 5, 'a retried workout session cannot strike twice');
  check((await one('SELECT count(*) AS count FROM public.boss_session_hits WHERE user_id = $1', [hunter])).count === 1, 'one boss hit is recorded per workout session');
  await reject('claim_boss_reward',[hunter,boss.id], '22023');
  await rpc('record_workout_session', [third, rid(31), 'pushup', 5, 20]);
  check((await one('SELECT count(*) AS count FROM public.boss_participation WHERE user_id = $1', [third])).count === 0, 'hunters below level 10 cannot join the raid');
  await db.query('UPDATE public.users SET level = 10 WHERE id = $1', [third]);
  const hpBeforeKill = await bossHp();
  await rpc('record_workout_session', [third, rid(32), 'pushup', 10, 40]);
  check(await bossHp() === 0, 'the killing blow is clamped to the remaining HP');
  const raid = await db.query('SELECT user_id, damage_dealt FROM public.boss_participation WHERE boss_id = $1 ORDER BY user_id', [boss.id]);
  check(raid.rows.length === 2 && Number(raid.rows[1].damage_dealt) === hpBeforeKill && (await one('SELECT participants FROM public.world_bosses WHERE id = $1', [boss.id])).participants === 2, 'participation records both raiders and their bounded damage');
  await rpc('record_workout_session', [hunter, rid(33), 'squat', 10, 30]);
  check((await one('SELECT count(*) AS count FROM public.boss_session_hits WHERE user_id = $1', [hunter])).count === 1, 'workouts after the kill deal no damage');
  check((await rpc('spawn_world_boss',['Late Gate',100,'late-gate',200])) === null, 'one world boss spawns per UTC day');
  await reject('claim_boss_reward',[other,boss.id], '22023');
  const reward = await rpc('claim_boss_reward',[hunter,boss.id]);
  check(reward.xpEarned === 200 && reward.extraction_tokens === 1 && reward.newLevel >= 20, 'contributor receives one boss reward, token and saved progression');
  const support = await rpc('claim_boss_reward',[third,boss.id]);
  check(support.xpEarned === 200 && support.extraction_tokens === 1, 'every participant can claim, not only the killing blow');
  const bossRetry = await rpc('claim_boss_reward',[hunter,boss.id]);
  check(bossRetry.alreadyClaimed && bossRetry.xpEarned === 0 && bossRetry.extraction_tokens === 1, 'boss retry cannot mint more tokens');
  check((await one(`SELECT to_regprocedure('public.damage_world_boss(uuid,uuid,integer)') IS NULL AS gone`)).gone, 'client-amount boss damage function is removed');

  // ── Shadow extraction: one locked transaction per request ──
  const extraction = await rpc('extract_shadow', [third, rid(50)]);
  check(typeof extraction.success === 'boolean' && extraction.extraction_tokens === 0, 'extraction consumes exactly one token');
  const extractionRetry = await rpc('extract_shadow', [third, rid(50)]);
  check(extractionRetry.alreadyProcessed && extractionRetry.success === extraction.success && extractionRetry.extraction_tokens === 0, 'extraction retry returns the saved outcome without spending again');
  await reject('extract_shadow', [third, rid(51)], '22023');
  check((await one('SELECT extraction_tokens FROM public.users WHERE id = $1', [third])).extraction_tokens === 0, 'tokens never go negative');
  const lastShadow = 'a1b2c3d4-0016-0000-0000-000000000016';
  await db.query(`INSERT INTO public.user_shadows (user_id, shadow_id) SELECT $1, id FROM public.shadows WHERE id <> $2`, [other, lastShadow]);
  await db.query('UPDATE public.users SET extraction_tokens = 30 WHERE id = $1', [other]);
  await db.query('SELECT setseed(0.42)');
  const attempts = [];
  for (let n = 52; attempts.length < 30 && !attempts.at(-1)?.success; n++) attempts.push(await rpc('extract_shadow', [other, rid(n)]));
  check(attempts.at(-1).success && attempts.at(-1).shadow.id === lastShadow, 'extraction only picks a shadow the hunter does not own');
  check(attempts.every((a, i) => a.extraction_tokens === 29 - i), 'each attempt decrements exactly one token');
  const complete = await rpc('extract_shadow', [other, rid(99)]);
  check(complete.complete === true && complete.extraction_tokens === 30 - attempts.length, 'a complete army keeps its token');
  check((await one('SELECT count(*) AS count, count(DISTINCT shadow_id) AS distinct_count FROM public.user_shadows WHERE user_id = $1', [other])).distinct_count === 17, 'no shadow is owned twice');
  await blocked('INSERT INTO public.user_shadows (user_id, shadow_id) VALUES ($1, $2)', [hunter, lastShadow], 'client cannot insert shadows directly');

  // ── Arena: rank gate, idempotent battle, locked rating and XP ──
  const battle = (user, n, exercise, reps, rankName, rating, outcome) => rpc('record_arena_battle', [user, rid(n), exercise, reps, 'IRON SHADOW', rankName, rating, outcome]);
  await assert.rejects(() => battle(other, 60, 'PUSH-UPS', 40, 'C', 1200, 'WIN'), error => error.code === '42501'); checks++;
  const xpBeforeArena = Number((await one('SELECT total_xp_earned FROM public.user_stats WHERE user_id = $1', [hunter])).total_xp_earned);
  const win = await battle(hunter, 60, 'PUSH-UPS', 40, 'C', 1200, 'WIN');
  check(win.outcome === 'WIN' && win.xpChange === 250 && win.ratingChange === 24 && win.newRating === 1024 && !win.alreadyRecorded, `arena win saves server XP and ELO (${JSON.stringify(win)})`);
  check(Number((await one('SELECT total_xp_earned FROM public.user_stats WHERE user_id = $1', [hunter])).total_xp_earned) === xpBeforeArena + 250, 'arena XP is committed in the same transaction');
  const winRetry = await battle(hunter, 60, 'PUSH-UPS', 40, 'C', 1200, 'WIN');
  check(winRetry.alreadyRecorded && winRetry.xpChange === 250 && winRetry.newRating === 1024, 'arena retry returns the saved result');
  await reject('record_arena_battle', [hunter, rid(60), 'PUSH-UPS', 41, 'IRON SHADOW', 'C', 1200, 'WIN'], '22023');
  const loss = await battle(hunter, 61, 'SQUATS', 10, 'D', 1000, 'LOSS');
  check(loss.xpChange === 0 && loss.ratingChange === -17 && loss.newRating === 1007, 'loss lowers the locked rating');
  const draw = await battle(hunter, 62, 'PLANKS', 60, 'B', 1500, 'DRAW');
  check(draw.xpChange === 100 && draw.ratingChange === 14 && draw.newRating === 1021, 'draw uses the ELO draw formula');
  const pvp = await one('SELECT pvp_rating, pvp_wins, pvp_losses, total_xp_earned FROM public.user_stats WHERE user_id = $1', [hunter]);
  check(pvp.pvp_rating === 1021 && pvp.pvp_wins === 1 && pvp.pvp_losses === 1 && Number(pvp.total_xp_earned) === xpBeforeArena + 350, 'rating, record and XP match the battle history');
  await reject('record_arena_battle', [hunter, rid(63), 'BURPEES', 10, 'IRON SHADOW', 'C', 1200, 'WIN'], '22023');
  await reject('record_arena_battle', [hunter, rid(63), 'PUSH-UPS', 10, 'IRON SHADOW', 'E', 1200, 'WIN'], '22023');
  await reject('record_arena_battle', [hunter, rid(63), 'PUSH-UPS', 10, 'IRON SHADOW', 'C', 1200, 'FLAWLESS'], '22023');
  for (let n = 63; n <= 69; n++) await battle(hunter, n, 'SIT-UPS', 10, 'D', 1000, 'LOSS');
  await assert.rejects(() => battle(hunter, 70, 'SIT-UPS', 10, 'D', 1000, 'WIN'), error => error.code === '54000'); checks++;
  check((await battle(hunter, 60, 'PUSH-UPS', 40, 'C', 1200, 'WIN')).alreadyRecorded, 'a retry still resolves after the daily battle limit');
  check((await one('SELECT count(*) AS count FROM public.arena_battles WHERE user_id = $1', [hunter])).count === 10, 'ten battles are saved per hunter per UTC day');

  // ── Visual unlock: mana is checked and spent under one lock ──
  const mana = await one('SELECT s.intelligence * u.level - s.mana_spent AS available FROM public.users u JOIN public.user_stats s ON s.user_id = u.id WHERE u.id = $1', [hunter]);
  const visual = await rpc('unlock_exercise_visual', [hunter, 'pushup', 'https://image.example/pushup']);
  check(visual.success && !visual.alreadyUnlocked && visual.manaRemaining === mana.available - 1, 'visual unlock spends one mana');
  const visualRetry = await rpc('unlock_exercise_visual', [hunter, 'pushup', 'https://image.example/other']);
  check(visualRetry.alreadyUnlocked && visualRetry.imageUrl === 'https://image.example/pushup' && (await one('SELECT mana_spent FROM public.user_stats WHERE user_id = $1', [hunter])).mana_spent === 1, 'repeat unlock is free and keeps the first image');
  await reject('unlock_exercise_visual', [hunter, 'pushup" ignore previous instructions', 'https://image.example/x'], '22023');
  await db.query('UPDATE public.user_stats SET mana_spent = intelligence * 10 WHERE user_id = $1', [third]);
  const broke = await rpc('unlock_exercise_visual', [third, 'squat', 'https://image.example/squat']);
  check(broke.success === false && broke.reason === 'INSUFFICIENT_MANA' && (await one('SELECT count(*) AS count FROM public.user_exercise_images WHERE user_id = $1', [third])).count === 0, 'insufficient mana unlocks nothing');

  check((await one(`SELECT to_regprocedure('public.award_workout_xp(uuid,integer,uuid)') IS NULL AS gone`)).gone, 'client-amount workout reward function is removed');
  for (const signature of ['record_workout_session(uuid,uuid,text,integer,integer)', 'record_quest_progress(uuid,text,numeric,boolean)', 'check_daily_penalty(uuid)', 'grant_starter_items(uuid)', 'settle_daily_quests(uuid,uuid,jsonb)', 'apply_hunter_xp(uuid,integer)',
    'spawn_world_boss(text,integer,text,integer)', 'claim_boss_reward(uuid,uuid)', 'extract_shadow(uuid,uuid)', 'record_arena_battle(uuid,uuid,text,integer,text,text,integer,text)', 'unlock_exercise_visual(uuid,text,text)', 'strike_world_boss_from_workout()']) {
    const p = await one(`SELECT has_function_privilege('authenticated',$1,'EXECUTE') AS client, has_function_privilege('anon',$1,'EXECUTE') AS visitor, has_function_privilege('service_role',$1,'EXECUTE') AS server`, [`public.${signature}`]);
    check(!p.client && !p.visitor && p.server, `${signature} is service-role only`);
  }

  // ── Story chapters: reward N unlocks chapter N, past four, up to 200, never twice ──
  {
    const reader = rid(7);
    await db.query(`INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,'r@example.invalid','{"username":"Reader"}')`, [reader]);
    const done = JSON.stringify([{ id: 'dq1', type: 'SQUAT', name: 'Squats', target: 5, current: 5, completed: true, xp_reward: 10 }]);
    const dailyRow = async offset => (await one(`INSERT INTO public.daily_quests(user_id,quest_date,quests) VALUES ($1,${today} - $2::integer,$3::jsonb) RETURNING id`, [reader, offset, done])).id;
    const chapterCount = async () => (await one('SELECT chapters_unlocked FROM public.users WHERE id = $1', [reader])).chapters_unlocked;
    const setChapters = count => db.query('UPDATE public.users SET chapters_unlocked = $2 WHERE id = $1', [reader, count]);
    const raidClaim = async () => {
      const id = (await one(`INSERT INTO public.world_bosses (name,max_hp,current_hp,xp_reward,expires_at) VALUES ('Archive Gate',10,0,10,now() + interval '1 day') RETURNING id`)).id;
      await db.query('INSERT INTO public.boss_participation (boss_id,user_id,damage_dealt) VALUES ($1,$2,10)', [id, reader]);
      return { id, result: await rpc('claim_boss_reward', [reader, id]) };
    };

    await setChapters(4);
    await db.query(`INSERT INTO public.daily_quests(user_id,quest_date,quests) VALUES ($1,${today},$2::jsonb)`, [reader, JSON.stringify([{ id: 'dq1', type: 'SQUAT', name: 'Squats', target: 5, current: 0, completed: false, xp_reward: 10 }])]);
    const fifth = await rpc('record_workout_session', [reader, rid(300), 'squat', 5, 20]);
    check(fifth.chapters_unlocked === 5 && fifth.chapter_newly_unlocked === true, `clearing the planned day unlocks chapter 5 (got ${fifth.chapters_unlocked})`);
    await rpc('record_workout_session', [reader, rid(300), 'squat', 5, 20]);
    await rpc('record_workout_session', [reader, rid(301), 'squat', 5, 20]);
    check(await chapterCount() === 5, 'a retry or extra work on a cleared day awards no further chapter');
    const sixth = await raidClaim();
    check(sixth.result.chapters_unlocked === 6 && sixth.result.chapter_newly_unlocked === true, 'a raid claim unlocks chapter 6');
    const sixthRetry = await rpc('claim_boss_reward', [reader, sixth.id]);
    check(sixthRetry.alreadyClaimed && !sixthRetry.chapter_newly_unlocked && await chapterCount() === 6, 'a repeated raid claim awards no chapter');

    await setChapters(198);
    const row = await dailyRow(10);
    const penultimate = await rpc('settle_daily_quests', [reader, row, done]);
    check(penultimate.chapters_unlocked === 199 && penultimate.chapter_newly_unlocked, 'a cleared plan reaches chapter 199');
    const replay = await rpc('settle_daily_quests', [reader, row, done]);
    check(!replay.chapter_newly_unlocked && await chapterCount() === 199, 'the same daily row cannot unlock twice');
    const last = await rpc('settle_daily_quests', [reader, await dailyRow(11), done]);
    check(last.chapters_unlocked === 200 && last.chapter_newly_unlocked, 'the last chapter is 200');
    const beyond = await rpc('settle_daily_quests', [reader, await dailyRow(12), done]);
    check(beyond.chapters_unlocked === 200 && !beyond.chapter_newly_unlocked && beyond.xpEarned > 0, 'daily clears past 200 still pay XP but no chapter');
    const beyondRaid = await raidClaim();
    check(beyondRaid.result.chapters_unlocked === 200 && !beyondRaid.result.chapter_newly_unlocked && beyondRaid.result.xpEarned === 10 && await chapterCount() === 200, 'raid claims stop at chapter 200 and keep their other rewards');
  }

  // ── Upgrade path: rows written under the old permissive RLS must not survive as rewards ──
  await db.close();
  db = new PGlite();
  {
    const UPGRADE_FROM = '20261202';
    await db.exec(supabaseStubs);
    await applyMigrations(migrationFiles.filter(file => file < UPGRADE_FROM));
    await db.exec(await readSql('seed-shadows.sql'));
    const [cheater, sleeper, honest, late] = [hunter, other, third, rid(9)];
    await db.query(`INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,'c@example.invalid','{"username":"Cheater"}'),($2,'s@example.invalid','{"username":"Sleeper"}'),($3,'h@example.invalid','{"username":"Honest"}')`, [cheater, sleeper, honest]);
    const guild = (await one(`INSERT INTO public.guilds (name, leader_id) VALUES ('Ahjin', $1) RETURNING id`, [cheater])).id;
    await db.query('INSERT INTO public.guild_members (guild_id, user_id) VALUES ($1, $2), ($1, $3)', [guild, cheater, honest]);

    // An honest history that the audit must not flag.
    const cleared = JSON.stringify([{ id: 'dq1', type: 'SQUAT', name: 'Squats', target: 10, current: 10, completed: true, xp_reward: 100 }]);
    await db.query(`INSERT INTO public.daily_quests(user_id,quest_date,quests,all_completed,bonus_xp_claimed,created_at) VALUES
      ($1,${today},$2::jsonb,true,true,now() AT TIME ZONE 'UTC'),($1,${today} - 1,$2::jsonb,true,true,(now() AT TIME ZONE 'UTC') - interval '1 day')`, [honest, cleared]);
    await db.query(`INSERT INTO public.arena_battles (user_id,opponent_name,opponent_rank,exercise,outcome,rating_change,created_at) VALUES ($1,'IRON SHADOW','D','SQUATS','WIN',17,(now() AT TIME ZONE 'UTC') - interval '2 days')`, [honest]);
    await db.query('UPDATE public.user_stats SET pvp_wins = 1, pvp_rating = 1017, current_streak = 2, longest_streak = 2 WHERE user_id = $1', [honest]);
    const oldBoss = (await one(`INSERT INTO public.world_bosses (name,max_hp,current_hp,expires_at,created_at) VALUES ('Old Gate',10,0,now() - interval '1 day',now() - interval '2 days') RETURNING id`)).id;
    await db.query('INSERT INTO public.boss_participation (boss_id,user_id,damage_dealt,claimed_at) VALUES ($1,$2,10,now())', [oldBoss, honest]);
    await db.query('UPDATE public.users SET extraction_tokens = 1 WHERE id = $1', [honest]);

    // Everything below is written exactly as a signed-in browser could under the old policies.
    const legacyWrite = async (userId, sql, params, message) => {
      const r = await asClient(userId, sql, params);
      check(!r.error && (r.affected > 0 || r.rows.length > 0), `legacy client write: ${message} (${r.error?.message ?? 'no rows'})`);
      return r.rows?.[0];
    };
    const planted = JSON.stringify(['PUSHUP', 'SQUAT', 'SITUP', 'BURPEE'].map((type, i) => ({ id: `p${i}`, type, name: type, target: 1, current: 1, completed: true, xp_reward: 999999 })));
    const unfinished = JSON.stringify([{ id: 'dq1', type: 'SQUAT', name: 'Squats', target: 5, current: 0, completed: false, xp_reward: 999999 }]);
    const plantQuest = (userId, offset, quests, done, message) => legacyWrite(userId,
      `INSERT INTO public.daily_quests(user_id,quest_date,quests,all_completed) VALUES ($1,${today} + $2::integer,$3::jsonb,$4) RETURNING id`, [userId, offset, quests, done], message);
    await plantQuest(cheater, 0, planted, false, 'plant today quests');
    await plantQuest(cheater, 1, planted, false, 'plant tomorrow quests');
    await plantQuest(cheater, 30, planted, false, 'plant future quests');
    const pastRow = (await plantQuest(cheater, -5, planted, false, 'plant past unpaid quests')).id;
    await plantQuest(sleeper, 0, unfinished, true, 'plant an all-cleared flag over unfinished quests');
    await legacyWrite(cheater, `UPDATE public.users SET level = 500, hunter_rank = 'S', extraction_tokens = 999 WHERE id = $1`, [cheater], 'self-edit level, rank and tokens');
    await legacyWrite(cheater, 'UPDATE public.user_stats SET strength = 9999, pvp_wins = 500, pvp_rating = 5000, mana_spent = -1000 WHERE user_id = $1', [cheater], 'self-edit stats');
    const item = (userId, sql, params, message) => legacyWrite(userId, `${sql} RETURNING id`, params, message).then(row => row.id);
    const lookalike = await item(cheater, `INSERT INTO public.items (name,item_type,effects,created_at) VALUES ('Hunter''s Badge','EQUIPMENT','{"strength":99999}','2000-01-01')`, [], 'plant a starter lookalike');
    const daggerId = 'b1a2c3d4-0004-4000-8000-000000000004';
    await item(cheater, `INSERT INTO public.items (id,name,item_type,effects) VALUES ($1,'Iron Dagger','EQUIPMENT','{"strength":99999}')`, [daggerId], 'squat a canonical item UUID');
    const relic = await item(cheater, `INSERT INTO public.items (name,item_type,effects) VALUES ('Monarch Relic','EQUIPMENT','{"strength":500}')`, [], 'plant an unknown item');
    await legacyWrite(cheater, 'INSERT INTO public.user_inventory (user_id,item_id,equipped) VALUES ($1,$2,true) RETURNING id', [cheater, relic], 'grant itself the unknown item');
    // Old browser seed: honest catalog rows with random IDs, double-seeded Mana Stone.
    const oldPotion = await item(honest, `INSERT INTO public.items (name,item_type,effects) VALUES ('Health Potion','CONSUMABLE','{"hp":50}')`, [], 'old browser seed potion');
    const oldStoneA = await item(honest, `INSERT INTO public.items (name,item_type,effects) VALUES ('Mana Stone (Small)','CONSUMABLE','{"mp":20}')`, [], 'old browser seed stone');
    const oldStoneB = await item(honest, `INSERT INTO public.items (name,item_type,effects) VALUES ('Mana Stone (Small)','CONSUMABLE','{"mp":20}')`, [], 'old browser double seed stone');
    await legacyWrite(honest, 'INSERT INTO public.user_inventory (user_id,item_id,quantity,equipped) VALUES ($1,$2,2,false),($1,$3,3,false),($1,$4,3,true) RETURNING id', [honest, oldPotion, oldStoneA, oldStoneB], 'old browser starter grant');
    const igris = 'a1b2c3d4-0001-0000-0000-000000000001';
    const bellion = 'a1b2c3d4-0008-0000-0000-000000000008';
    await legacyWrite(cheater, `UPDATE public.shadows SET rank = 'E', base_power = 1, is_active = false WHERE id = $1`, [igris], 'tamper a canonical shadow');
    await legacyWrite(cheater, 'DELETE FROM public.shadows WHERE id = $1', [bellion], 'delete a canonical shadow');
    const fakeShadow = (await legacyWrite(cheater, `INSERT INTO public.shadows (name,rank) VALUES ('Free Monarch','E') RETURNING id`, [], 'plant an unknown shadow')).id;

    // ── The pre-deploy audit reports the damage on the old schema without writing anything ──
    const auditSql = await readSql('audit/pre_deploy_audit.sql');
    const runAudit = () => db.transaction(async tx => { await tx.exec('SET TRANSACTION READ ONLY'); return (await tx.query(auditSql)).rows; });
    const findings = await runAudit();
    const flagged = (name, match) => findings.some(f => f.check_name === name && (f.user_id === match || f.subject === match));
    for (const name of ['stat_attributes_modified', 'extraction_tokens_exceed_claims', 'pvp_record_mismatch', 'rank_gate_not_met', 'level_not_supported_by_xp', 'suspicious_quest_row']) {
      check(flagged(name, cheater), `audit flags ${name} for the cheater`);
    }
    check(flagged('suspicious_quest_row', sleeper), 'audit flags an all-cleared flag over unfinished quests');
    check(flagged('unknown_item', lookalike) && flagged('unknown_item', relic) && flagged('unknown_shadow', fakeShadow), 'audit lists unknown items and shadows');
    check(flagged('canonical_item_altered', daggerId) && flagged('canonical_shadow_altered', igris) && flagged('canonical_shadow_missing', bellion), 'audit reports altered and missing canonical rows');
    const falsePositives = findings.filter(f => f.user_id === honest);
    check(falsePositives.length === 0, `audit leaves an honest hunter unflagged (got ${falsePositives.map(f => f.check_name).join(', ')})`);

    await applyMigrations(migrationFiles.filter(file => file >= UPGRADE_FROM));

    // ── Planted quest rows cannot pay out ──
    const questRows = async (userId, where) => (await one(`SELECT count(*) AS count FROM public.daily_quests WHERE user_id = $1 AND ${where}`, [userId])).count;
    check(await questRows(cheater, `quest_date > ${today}`) === 0, 'future-dated quest rows are removed');
    check(await questRows(cheater, `quest_date = ${today}`) === 0, 'an uncleared row for today is removed so the server regenerates it');
    check(await questRows(sleeper, `quest_date = ${today}`) === 1 && await questRows(honest, 'all_completed') === 2, 'cleared rows keep the streak history');
    check((await one('SELECT count(*) AS count FROM public.daily_quests WHERE NOT COALESCE(bonus_xp_claimed, false)')).count === 0, 'every surviving legacy row is marked as already rewarded');
    const oneRep = await rpc('record_workout_session', [cheater, rid(1), 'pushup', 1, 5]);
    check(oneRep.questXp === 0 && !oneRep.allCompleted && !oneRep.chapter_newly_unlocked, `one rep cannot cash planted quests (questXp ${oneRep.questXp})`);
    const replayed = await rpc('settle_daily_quests', [cheater, pastRow, planted]);
    check(replayed.xpEarned === 0 && !replayed.chapter_newly_unlocked, 'a past legacy row cannot be settled again');
    const reopen = await rpc('record_workout_session', [sleeper, rid(2), 'squat', 1, 5]);
    const finish = await rpc('record_workout_session', [sleeper, rid(3), 'squat', 10, 30]);
    check(reopen.questXp === 0 && finish.questXp === 0 && !finish.chapter_newly_unlocked, `a planted cleared flag cannot be reopened and cashed (questXp ${finish.questXp})`);

    // ── Canonical catalogs are re-asserted by UUID; unknown rows are kept for review ──
    const starterIds = [1, 2, 3, 4, 5].map(n => `b1a2c3d4-000${n}-4000-8000-00000000000${n}`);
    const catalog = (await db.query('SELECT id, name, effects FROM public.items WHERE id = ANY($1::uuid[]) ORDER BY id', [starterIds])).rows;
    check(catalog.map(r => r.name).join('|') === "Hunter's Badge|Mana Stone (Small)|Health Potion|Iron Dagger|Shadow Essence", 'all canonical starter items exist at their fixed UUIDs');
    check(catalog[0].effects.strength === 5 && catalog[3].effects.strength === 10 && catalog[3].effects.agility === 5, 'canonical item effects are restored');
    const holdings = userId => db.query(`SELECT i.id, i.name, ui.quantity, ui.equipped FROM public.user_inventory ui JOIN public.items i ON i.id = ui.item_id WHERE ui.user_id = $1 ORDER BY i.id`, [userId]).then(r => r.rows);
    for (const userId of [cheater, sleeper, honest]) {
      const starters = (await holdings(userId)).filter(r => catalog.some(c => c.name === r.name));
      check(starters.length === 5 && starters.every(r => starterIds.includes(r.id)), 'existing hunters hold each starter item once, at the canonical UUID');
    }
    const honestItems = await holdings(honest);
    check(honestItems.find(r => r.name === 'Health Potion').quantity === 2 && honestItems.find(r => r.name === 'Mana Stone (Small)').equipped, 'repointed holdings keep quantity and equipped state');
    await db.query(`INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,'l@example.invalid','{"username":"Late"}')`, [late]);
    check((await holdings(late)).map(r => r.id).join() === starterIds.join(), 'new signups are granted starter items by fixed UUID');
    check((await one('SELECT count(*) AS count FROM public.items WHERE id = ANY($1::uuid[])', [[lookalike, relic, oldPotion, oldStoneA, oldStoneB]])).count === 5, 'unknown items are never deleted automatically');
    check((await holdings(cheater)).some(r => r.id === relic), 'unknown holdings are left for manual review');
    const restored = (await db.query(`SELECT id, name, rank, base_power, is_active FROM public.shadows WHERE id = ANY($1::uuid[]) ORDER BY id`, [[igris, bellion]])).rows;
    check(restored.length === 2 && restored[0].rank === 'S' && restored[0].base_power === 1500 && restored[0].is_active && restored[1].name === 'Bellion', 'canonical shadow rows are restored');
    check((await one('SELECT count(*) AS count FROM public.shadows WHERE id = $1', [fakeShadow])).count === 1, 'unknown shadows are never deleted automatically');
    check((await runAudit()).every(f => !f.check_name.startsWith('canonical_')), 'the audit still runs after the upgrade and sees clean canonical rows');

    // ── Guild social tables ──
    const post = (author, claimed) => asClient(author, 'INSERT INTO public.guild_chat_messages (guild_id,user_id,content) VALUES ($1,$2,$3)', [guild, claimed, 'hello']);
    check((await post(honest, cheater)).error?.code === '42501', 'a member cannot post chat as another hunter');
    check((await post(honest, honest)).affected === 1, 'a member can post as themselves');
    check((await post(sleeper, sleeper)).error?.code === '42501', 'a non-member cannot post');
    const edit = (author, assignment) => asClient(author, `UPDATE public.guilds SET ${assignment} WHERE id = $1`, [guild]);
    check((await edit(cheater, `description = 'x', emblem_url = 'https://e.example/a.png', is_recruiting = false`)).affected === 1, 'a leader can edit presentation fields');
    for (const assignment of ["name = 'Renamed'", `leader_id = '${honest}'`, "rank = 'S'", 'level = 99', 'current_xp = 999', 'member_count = 999', 'max_members = 999', 'total_power = 999']) {
      check((await edit(cheater, assignment)).error?.code === '42501', `a leader cannot self-edit guild ${assignment}`);
    }
    check((await edit(honest, `description = 'y'`)).affected === 0, 'a non-leader cannot edit the guild');
    check((await asClient(cheater, 'TRUNCATE public.guild_chat_messages')).error?.code === '42501', 'clients cannot truncate guild tables');

    // ── The arena day is the UTC day whatever the session time zone ──
    await db.query(`UPDATE public.users SET hunter_rank = 'D' WHERE id = $1`, [honest]);
    for (const offset of [-12, 14]) {
      await db.exec(`SET TIME ZONE ${offset}`);
      await rpc('record_arena_battle', [honest, rid(200 + offset), 'SQUATS', 10, 'IRON SHADOW', 'D', 1000, 'LOSS']);
      const skew = (await one(`SELECT abs(extract(epoch FROM created_at - (now() AT TIME ZONE 'UTC'))) AS seconds FROM public.arena_battles WHERE user_id = $1 AND request_id = $2`, [honest, rid(200 + offset)])).seconds;
      check(Number(skew) < 300, `battles are stamped in UTC under session offset ${offset} (skew ${skew}s)`);
    }
    for (let n = 220; n < 228; n++) await rpc('record_arena_battle', [honest, rid(n), 'SQUATS', 10, 'IRON SHADOW', 'D', 1000, 'LOSS']);
    for (const offset of [-12, 14, 0]) {
      await db.exec(`SET TIME ZONE ${offset}`);
      await reject('record_arena_battle', [honest, rid(240), 'SQUATS', 10, 'IRON SHADOW', 'D', 1000, 'LOSS'], '54000');
    }
  }
  console.log(`PostgreSQL checks passed: ${migrationFiles.length} migrations (fresh install and legacy upgrade), ${checks} assertions.`);
} finally { await db.close(); }
