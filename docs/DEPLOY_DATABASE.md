# Upgrade the existing database

This is the procedure for a Supabase project that already holds player data. It applies migrations `20261202000000` to `20261202000009` and ships the matching app. If the project already ran `20261202000000` to `000008`, only [migration `000009`](#adding-migration-000009-to-an-upgraded-project) is pending.

For a **new, empty** project, use `supabase/APPLY_IN_SUPABASE_SQL_EDITOR.sql` instead (see [setup](SETUP.md)). Never run that file on an existing project.

## Adding migration `000009` to an upgraded project

`20261202000009_story_chapter_limit.sql` raises the chapter limit from 4 to 200 (reward N unlocks story chapter N). It redefines `settle_daily_quests` and `claim_boss_reward` only, changes no saved row, and is safe to run again.

Before applying it the first time, run this read-only query. Every earlier server path stopped at 4, so a higher value was not earned (old browser permissions allowed editing it). Review and correct such rows by hand:

```sql
SELECT id, username, chapters_unlocked FROM public.users WHERE chapters_unlocked > 4;
```

Then run the file in the SQL editor, or with `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f supabase/migrations/20261202000009_story_chapter_limit.sql`, and deploy the matching app. Until the migration runs, the new app keeps working but rewards stay capped at 4. Clears and claims made while capped are not added back.

## Why the database and app must change together

Neither version works against the other's database.

| Previous app, upgraded database | Upgraded app, previous database |
| --- | --- |
| Workout XP fails: `award_workout_xp` is dropped. | Workout saves fail: `record_workout_session` does not exist. |
| Boss damage fails: `damage_world_boss` is dropped. | Arena, shadow extraction and visual unlock fail: their transaction functions do not exist. |
| Quest progress writes are rejected. | The missed-day check fails: `check_daily_penalty` does not exist. |
| Browser writes (item grants, penalty flag, guild battle XP) are blocked. | Players can still edit their own progression from the browser. |

Browser tabs left open on the previous app also stop saving until they reload.

## 1. Check the starting point

Run this read-only query in the SQL editor:

```sql
SELECT
  to_regclass('public.world_bosses') IS NOT NULL                         AS has_20261130_boss_tables,
  to_regclass('public.workout_reward_claims') IS NOT NULL                AS has_20261130_xp_tables,
  to_regprocedure('public.record_quest_progress(uuid,text,numeric,boolean)') IS NOT NULL AS has_20261130_quest_function,
  to_regclass('public.workout_exercises') IS NULL                        AS upgrade_not_yet_applied;
```

All four must be `true`. If a `has_20261130_*` column is `false`, first apply the missing `20261130*` migrations in filename order (and any earlier ones that are missing). If `upgrade_not_yet_applied` is `false`, stop and find out which `20261202*` files already ran.

## 2. Open a maintenance window

1. Take the app offline and keep it offline until step 6. Pausing only the frontend does not stop direct database writes with the public anon key, so do steps 3 to 5 without a long gap.
2. Take a database backup and confirm you can restore it.
3. Avoid the minutes around 00:00 UTC.

Tell players that unfinished quest progress for the current UTC day will be reset.

## 3. Audit before changing anything

Run `supabase/audit/pre_deploy_audit.sql` and export the full result. It is a single `SELECT` and writes nothing. Do this **before** step 4: migration `20261202000008` overwrites tampered canonical rows and deletes quest rows, so some evidence exists only now.

| `check_name` | Meaning |
| --- | --- |
| `stat_attributes_modified` | An attribute differs from 10. No server path changes attributes. |
| `negative_mana_spent` | Spent mana below zero, which grants extra mana. |
| `extraction_tokens_exceed_claims` | Tokens plus owned shadows exceed the hunter's claimed raids. |
| `pvp_record_mismatch` | Saved wins, losses or rating disagree with `arena_battles`. |
| `rank_gate_not_met` | Rank is above what saved level and total XP allow. |
| `level_not_supported_by_xp` | Total XP earned is too low for the saved level. |
| `suspicious_quest_row` | Quest row with reasons listed in `detail`. |
| `starter_quantity_above_grant` | More of a starter item than was ever granted. |
| `unknown_item`, `unknown_shadow` | Catalog rows outside the repository seeds, with their owners. |
| `canonical_item_altered`, `canonical_shadow_altered`, `canonical_shadow_missing` | A seeded row was changed or deleted. |

Findings are leads, not proof. Older app versions saved some values without a transaction, and raids or XP from before the current tables existed can appear as mismatches. On a database seeded by an old browser version, honest starter items also show as `unknown_item` with `uses_starter_name: true`.

## 4. Apply the migrations, in order

1. `20261202000000_lock_down_client_writes.sql`
2. `20261202000001_starter_items.sql`
3. `20261202000002_daily_quest_settlement.sql`
4. `20261202000003_workout_sessions.sql`
5. `20261202000004_workout_boss_raids.sql`
6. `20261202000005_atomic_shadow_extraction.sql`
7. `20261202000006_atomic_arena_battles.sql`
8. `20261202000007_exercise_visual_unlock.sql`
9. `20261202000008_neutralize_legacy_writes.sql`
10. `20261202000009_story_chapter_limit.sql`

All files are in `supabase/migrations/`. Apply all ten or none. Run the `chapters_unlocked` query [above](#adding-migration-000009-to-an-upgraded-project) first. With `psql` and the project's direct connection string in `DATABASE_URL`:

```bash
args=()
for file in supabase/migrations/2026120200000[0-9]_*.sql; do args+=(-f "$file"); done
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction "${args[@]}"
```

In the SQL editor instead, paste the ten files in order into one query, with `BEGIN;` first and `COMMIT;` last. Do not use `supabase db push` unless you have first checked the project's migration history: two older files in this repository share the version `20260318000000`.

Apply `20261202000008` once. Running it again after players return would delete that day's unfinished quest rows.

### What `20261202000008` changes

- Deletes future-dated quest rows and today's uncleared rows. The server generates today's quests again on the next visit.
- Marks every remaining quest row as already rewarded.
- Overwrites the five starter items and seventeen shadows at their fixed UUIDs with the repository values, including `description` and image URLs. Custom edits to those rows are lost.
- Moves inventory holdings of same-named item rows onto the canonical starter UUIDs, merging duplicates.
- Keeps every unknown item and shadow.
- Requires guild chat messages to carry the sender's own ID, and limits leader edits to `description`, `emblem_url` and `is_recruiting`.
- Stamps arena battles in UTC regardless of the session time zone.

## 5. Review and correct hunter data

No migration changes anyone's level, XP, rank, stats, tokens, PvP record, mana, item quantities or owned shadows. Correct confirmed abuse by hand now, before players return. A self-edited level also raises the size of newly generated quests and rewards.

Unknown rows need a decision too. An unknown shadow that is still active **can be drawn by shadow extraction**, and an unknown equipped item still adds to displayed stats. After reviewing the audit output, disable the ones you do not recognise:

```sql
UPDATE public.shadows SET is_active = false WHERE id = '<unknown shadow id>';
UPDATE public.user_inventory SET equipped = false WHERE item_id = '<unknown item id>';
```

Run the audit again. `canonical_*` findings should be gone.

## 6. Deploy the app, then reopen

Deploy the matching app version immediately, with the same Supabase project and a server-only `SUPABASE_SERVICE_ROLE_KEY`. Then, with a test account: load the dashboard (today's quests appear), save one workout (XP is awarded once), and send a guild chat message if the account belongs to a guild. Reopen the app.

## If something fails

With the single transaction in step 4, an error leaves the database unchanged; keep the previous app offline or restore it, and fix the cause. After a successful commit there are no down migrations: going back to the previous app means restoring the step 2 backup.

`npm run test:db` rehearses this upgrade against an in-memory PostgreSQL with rows planted the way the old permissions allowed. It is not a substitute for a rehearsal on a staging copy of your own data.

## Private reading links (local only)

Chapter reading links are not part of the repository or the database. A local install can supply its own in `private/chapter-links.json`. The `private/` folder is git-ignored; keep it that way and never copy its contents into tracked files.

The file has this shape, with one entry per chapter that has a link:

```json
{ "schema": 1, "chapters": [ { "number": 1, "url": "<https address on an allowed host>" } ] }
```

Enable it by adding `ARISE_PRIVATE_LINKS=1` to `.env.local` (also git-ignored), or for one run:

```bash
ARISE_PRIVATE_LINKS=1 npm run dev
```

- Allowed hosts are listed in `ALLOWED_CHAPTER_LINK_HOSTS` in `src/lib/content/chapterLinks.ts`. An entry is dropped unless it is `https` on one of those hosts, has no credentials or custom port, is at most 300 characters, and names a chapter from 1 to 200 exactly once.
- With the flag unset, the file missing or invalid, or an entry dropped, the reader shows "No source linked" for that chapter. Nothing is guessed.
- The app asks `/api/chapter-links` only when the reward log or reader is opened.
- The route has **no sign-in check**: anyone who can reach the server gets the list. Never set the flag on a shared or public deployment.
