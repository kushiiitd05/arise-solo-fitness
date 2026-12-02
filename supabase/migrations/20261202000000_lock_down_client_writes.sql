-- Browser clients hold the public anon key, so RLS is the only guard on direct
-- table access. Progression, quests, inventory and history are written only by
-- server routes (service role) and SECURITY DEFINER transactions.

-- 1. Drop client write policies that let a hunter edit their own progression.
DROP POLICY IF EXISTS "Users can update their own profile" ON public.users;
DROP POLICY IF EXISTS "Users can update their own stats" ON public.user_stats;
DROP POLICY IF EXISTS "Users can manage their own daily quests" ON public.daily_quests;
DROP POLICY IF EXISTS "Users can read their own daily quests" ON public.daily_quests;
CREATE POLICY "Users can read their own daily quests" ON public.daily_quests
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert their own items" ON public.user_inventory;
DROP POLICY IF EXISTS "Users can update their own items" ON public.user_inventory;
DROP POLICY IF EXISTS "Users can insert their own workout logs" ON public.workout_logs;

-- 2. Enable RLS on every table that shipped without it.
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shadows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friends ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_curves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quest_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quest_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dungeons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dungeon_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;

-- 3. Read-only access: shared catalogs for everyone, personal rows for their owner.
DROP POLICY IF EXISTS "Anyone can read items" ON public.items;
CREATE POLICY "Anyone can read items" ON public.items FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can read shadows" ON public.shadows;
CREATE POLICY "Anyone can read shadows" ON public.shadows FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can read XP curves" ON public.xp_curves;
CREATE POLICY "Anyone can read XP curves" ON public.xp_curves FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can read achievements" ON public.achievements;
CREATE POLICY "Anyone can read achievements" ON public.achievements FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can read quest templates" ON public.quest_templates;
CREATE POLICY "Anyone can read quest templates" ON public.quest_templates FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can read dungeons" ON public.dungeons;
CREATE POLICY "Anyone can read dungeons" ON public.dungeons FOR SELECT USING (true);
DROP POLICY IF EXISTS "Anyone can read exercises" ON public.exercises;
CREATE POLICY "Anyone can read exercises" ON public.exercises FOR SELECT USING (true);
DROP POLICY IF EXISTS "Hunters can read leaderboards" ON public.leaderboards;
CREATE POLICY "Hunters can read leaderboards" ON public.leaderboards FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Users can read their notifications" ON public.notifications;
CREATE POLICY "Users can read their notifications" ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can read their friendships" ON public.friends;
CREATE POLICY "Users can read their friendships" ON public.friends FOR SELECT TO authenticated USING (auth.uid() = user_id OR auth.uid() = friend_id);
DROP POLICY IF EXISTS "Users can read their achievements" ON public.user_achievements;
CREATE POLICY "Users can read their achievements" ON public.user_achievements FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can read their quest progress" ON public.quest_progress;
CREATE POLICY "Users can read their quest progress" ON public.quest_progress FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can read their dungeon runs" ON public.dungeon_runs;
CREATE POLICY "Users can read their dungeon runs" ON public.dungeon_runs FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR auth.uid() = ANY(participants));
DROP POLICY IF EXISTS "Users can read their workouts" ON public.workouts;
CREATE POLICY "Users can read their workouts" ON public.workouts FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- 4. Defence in depth: remove the default Supabase write grants from the API
--    roles on every non-social table. Guild chat/membership keep their policies.
DO $$
DECLARE target record;
BEGIN
  FOR target IN
    SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
      AND c.relname NOT IN ('guild_chat_messages', 'guild_members', 'guilds')
  LOOP
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.%I FROM anon, authenticated', target.relname);
  END LOOP;
END;
$$;
