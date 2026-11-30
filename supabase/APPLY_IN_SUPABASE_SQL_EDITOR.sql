-- ARISE fresh Supabase database bootstrap. Generated from migrations + seed.
-- Do not rerun on an existing schema; apply only pending migrations instead.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Source: migrations/20260311000000_init_schema.sql
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "HunterRank" AS ENUM ('E', 'D', 'C', 'B', 'A', 'S', 'NATIONAL');

-- CreateEnum
CREATE TYPE "JobClass" AS ENUM ('NONE', 'FIGHTER', 'MAGE', 'ASSASSIN', 'TANK', 'HEALER');

-- CreateEnum
CREATE TYPE "ExerciseDifficulty" AS ENUM ('E', 'D', 'C', 'B', 'A', 'S');

-- CreateEnum
CREATE TYPE "QuestType" AS ENUM ('DAILY', 'WEEKLY', 'STORY', 'EMERGENCY', 'HIDDEN', 'PENALTY');

-- CreateEnum
CREATE TYPE "QuestStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "DungeonType" AS ENUM ('SOLO', 'GROUP', 'RAID', 'PENALTY', 'GATE');

-- CreateEnum
CREATE TYPE "ItemType" AS ENUM ('EQUIPMENT', 'CONSUMABLE', 'COSMETIC', 'CHAPTER', 'SHADOW_FRAGMENT');

-- CreateEnum
CREATE TYPE "ItemRarity" AS ENUM ('COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC');

-- CreateEnum
CREATE TYPE "ShadowType" AS ENUM ('SOLDIER', 'KNIGHT', 'ELITE', 'COMMANDER', 'MONARCH');

-- CreateEnum
CREATE TYPE "PvpType" AS ENUM ('RANKED', 'CASUAL', 'GUILD_WAR');

-- CreateEnum
CREATE TYPE "BattleStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "GuildRole" AS ENUM ('MASTER', 'VICE_MASTER', 'OFFICER', 'MEMBER');

-- CreateEnum
CREATE TYPE "NotifType" AS ENUM ('SYSTEM', 'QUEST', 'GUILD', 'PVP', 'ACHIEVEMENT', 'CHAPTER', 'LEVELUP');

-- CreateEnum
CREATE TYPE "UnlockMethod" AS ENUM ('WORKOUT', 'QUEST', 'DUNGEON', 'PURCHASE', 'GIFT', 'ACHIEVEMENT');

-- CreateEnum
CREATE TYPE "LeaderboardType" AS ENUM ('GLOBAL', 'GUILD', 'FRIENDS', 'WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "WorkoutType" AS ENUM ('STRENGTH', 'CARDIO', 'FLEXIBILITY', 'MIXED', 'DUNGEON');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT auth.uid(),
    "username" VARCHAR(30) NOT NULL,
    "email" TEXT,
    "avatar_url" TEXT,
    "hunter_rank" "HunterRank" NOT NULL DEFAULT 'E',
    "job_class" "JobClass" NOT NULL DEFAULT 'NONE',
    "level" INTEGER NOT NULL DEFAULT 1,
    "current_xp" BIGINT NOT NULL DEFAULT 0,
    "title" VARCHAR(100) DEFAULT 'E-Rank Hunter',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_stats" (
    "user_id" UUID NOT NULL,
    "strength" INTEGER NOT NULL DEFAULT 10,
    "vitality" INTEGER NOT NULL DEFAULT 10,
    "agility" INTEGER NOT NULL DEFAULT 10,
    "intelligence" INTEGER NOT NULL DEFAULT 10,
    "perception" INTEGER NOT NULL DEFAULT 10,
    "sense" INTEGER NOT NULL DEFAULT 10,
    "available_stat_points" INTEGER NOT NULL DEFAULT 0,
    "total_workouts" INTEGER DEFAULT 0,
    "total_xp_earned" BIGINT DEFAULT 0,
    "current_streak" INTEGER DEFAULT 0,
    "longest_streak" INTEGER DEFAULT 0,
    "total_calories_burned" INTEGER DEFAULT 0,
    "pvp_rating" INTEGER DEFAULT 1000,
    "pvp_wins" INTEGER DEFAULT 0,
    "pvp_losses" INTEGER DEFAULT 0,
    "updated_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_stats_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "exercises" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "muscle_group" VARCHAR(100),
    "category" VARCHAR(50),
    "difficulty" "ExerciseDifficulty" DEFAULT 'E',
    "xp_per_rep" INTEGER DEFAULT 5,
    "xp_per_second" INTEGER DEFAULT 1,
    "stat_primary" VARCHAR(20) NOT NULL,
    "stat_bonus" JSONB DEFAULT '{}',
    "ar_detection_supported" BOOLEAN DEFAULT false,
    "demo_video_url" TEXT,
    "demo_image_url" TEXT,
    "emoji" VARCHAR(10) DEFAULT '💪',
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exercises_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workouts" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "name" VARCHAR(200),
    "workout_type" "WorkoutType" DEFAULT 'MIXED',
    "difficulty" "ExerciseDifficulty" DEFAULT 'E',
    "estimated_duration" INTEGER,
    "total_xp_reward" INTEGER DEFAULT 0,
    "exercises" JSONB NOT NULL DEFAULT '[]',
    "is_ai_generated" BOOLEAN DEFAULT false,
    "is_template" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workout_logs" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "workout_id" UUID,
    "started_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),
    "duration_seconds" INTEGER NOT NULL,
    "total_xp_earned" INTEGER DEFAULT 0,
    "calories_burned" INTEGER DEFAULT 0,
    "exercises_completed" JSONB NOT NULL DEFAULT '[]',
    "stat_gains" JSONB DEFAULT '{}',
    "ar_verified" BOOLEAN DEFAULT false,
    "form_score" DOUBLE PRECISION,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workout_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quest_templates" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "quest_type" "QuestType" NOT NULL,
    "icon" VARCHAR(10) DEFAULT '📋',
    "requirements" JSONB NOT NULL DEFAULT '{}',
    "xp_reward" INTEGER NOT NULL DEFAULT 0,
    "stat_rewards" JSONB DEFAULT '{}',
    "item_rewards" JSONB DEFAULT '[]',
    "rank_requirement" "HunterRank" DEFAULT 'E',
    "is_repeatable" BOOLEAN DEFAULT true,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quest_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_quests" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "quest_date" DATE NOT NULL,
    "quests" JSONB NOT NULL DEFAULT '[]',
    "all_completed" BOOLEAN DEFAULT false,
    "penalty_triggered" BOOLEAN DEFAULT false,
    "bonus_xp_claimed" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_quests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quest_progress" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "quest_template_id" UUID NOT NULL,
    "status" "QuestStatus" DEFAULT 'ACTIVE',
    "progress" JSONB DEFAULT '{}',
    "started_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "quest_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dungeons" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "dungeon_type" "DungeonType" DEFAULT 'SOLO',
    "difficulty_rank" "HunterRank" NOT NULL DEFAULT 'E',
    "time_limit_sec" INTEGER NOT NULL DEFAULT 1800,
    "exercise_sequence" JSONB NOT NULL DEFAULT '[]',
    "xp_reward" INTEGER NOT NULL DEFAULT 0,
    "stat_rewards" JSONB DEFAULT '{}',
    "item_drops" JSONB DEFAULT '[]',
    "shadow_drop_rate" DOUBLE PRECISION DEFAULT 0.1,
    "chapter_drop_rate" DOUBLE PRECISION DEFAULT 0.0,
    "min_level" INTEGER DEFAULT 1,
    "max_players" INTEGER DEFAULT 1,
    "boss_exercise" JSONB,
    "is_penalty" BOOLEAN DEFAULT false,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dungeons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dungeon_runs" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "dungeon_id" UUID NOT NULL,
    "user_id" UUID,
    "guild_id" UUID,
    "participants" UUID[] DEFAULT ARRAY[]::UUID[],
    "status" "BattleStatus" DEFAULT 'PENDING',
    "started_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "duration_seconds" INTEGER,
    "results" JSONB DEFAULT '{}',
    "xp_awarded" INTEGER DEFAULT 0,
    "rewards_distributed" BOOLEAN DEFAULT false,
    "shadow_extracted" UUID,
    "chapter_unlocked" UUID,

    CONSTRAINT "dungeon_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guilds" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "emblem_url" TEXT,
    "leader_id" UUID NOT NULL,
    "rank" "HunterRank" DEFAULT 'E',
    "level" INTEGER DEFAULT 1,
    "current_xp" BIGINT DEFAULT 0,
    "member_count" INTEGER DEFAULT 1,
    "max_members" INTEGER DEFAULT 30,
    "is_recruiting" BOOLEAN DEFAULT true,
    "total_power" BIGINT DEFAULT 0,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guilds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guild_members" (
    "guild_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "GuildRole" DEFAULT 'MEMBER',
    "joined_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "contribution_xp" BIGINT DEFAULT 0,

    CONSTRAINT "guild_members_pkey" PRIMARY KEY ("guild_id","user_id")
);

-- CreateTable
CREATE TABLE "guild_chat_messages" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "guild_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "msg_type" VARCHAR(20) DEFAULT 'TEXT',
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guild_chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shadows" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "rank" "HunterRank" NOT NULL DEFAULT 'E',
    "shadow_type" "ShadowType" DEFAULT 'SOLDIER',
    "base_power" INTEGER DEFAULT 100,
    "ability" JSONB DEFAULT '{}',
    "rarity" "ItemRarity" DEFAULT 'COMMON',
    "image_url" TEXT,
    "animation_url" TEXT,
    "emoji" VARCHAR(10) DEFAULT '👤',
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shadows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_shadows" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "shadow_id" UUID NOT NULL,
    "level" INTEGER DEFAULT 1,
    "current_xp" INTEGER DEFAULT 0,
    "nickname" VARCHAR(50),
    "extracted_from" TEXT,
    "acquired_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_shadows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manhwa_chapters" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "title" VARCHAR(200) NOT NULL,
    "chapter_number" INTEGER NOT NULL,
    "arc_name" VARCHAR(100),
    "description" TEXT,
    "panel_count" INTEGER DEFAULT 0,
    "difficulty_tier_required" "HunterRank" DEFAULT 'E',
    "rarity" "ItemRarity" DEFAULT 'COMMON',
    "file_url" TEXT,
    "thumbnail_url" TEXT,
    "preview_panels" INTEGER DEFAULT 3,
    "total_unlocks" INTEGER DEFAULT 0,
    "emoji" VARCHAR(10) DEFAULT '📖',
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "manhwa_chapters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_chapters" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "chapter_id" UUID NOT NULL,
    "unlocked_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "unlock_method" "UnlockMethod" DEFAULT 'WORKOUT',
    "read_progress" DOUBLE PRECISION DEFAULT 0,
    "is_downloaded" BOOLEAN DEFAULT false,
    "is_favorite" BOOLEAN DEFAULT false,

    CONSTRAINT "user_chapters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "item_type" "ItemType" NOT NULL,
    "rarity" "ItemRarity" DEFAULT 'COMMON',
    "effects" JSONB DEFAULT '{}',
    "image_url" TEXT,
    "emoji" VARCHAR(10) DEFAULT '🎁',
    "is_tradeable" BOOLEAN DEFAULT false,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_inventory" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "equipped" BOOLEAN DEFAULT false,
    "acquired_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pvp_battles" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "challenger_id" UUID NOT NULL,
    "opponent_id" UUID NOT NULL,
    "pvp_type" "PvpType" DEFAULT 'CASUAL',
    "exercise_id" UUID,
    "challenger_score" INTEGER DEFAULT 0,
    "opponent_score" INTEGER DEFAULT 0,
    "winner_id" UUID,
    "xp_reward" INTEGER DEFAULT 0,
    "rating_change" INTEGER DEFAULT 0,
    "status" "BattleStatus" DEFAULT 'PENDING',
    "started_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "pvp_battles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leaderboards" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "board_type" "LeaderboardType" NOT NULL,
    "user_id" UUID NOT NULL,
    "score" BIGINT NOT NULL DEFAULT 0,
    "rank_position" INTEGER,
    "period_start" DATE,
    "period_end" DATE,
    "updated_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leaderboards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "friends" (
    "user_id" UUID NOT NULL,
    "friend_id" UUID NOT NULL,
    "status" VARCHAR(20) DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "friends_pkey" PRIMARY KEY ("user_id","friend_id")
);

-- CreateTable
CREATE TABLE "achievements" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "icon" VARCHAR(10) DEFAULT '🏆',
    "category" VARCHAR(50),
    "requirement" JSONB NOT NULL DEFAULT '{}',
    "reward_xp" INTEGER DEFAULT 0,
    "reward_items" JSONB DEFAULT '[]',
    "reward_title" VARCHAR(100),
    "is_hidden" BOOLEAN DEFAULT false,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "achievements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_achievements" (
    "user_id" UUID NOT NULL,
    "achievement_id" UUID NOT NULL,
    "progress" JSONB DEFAULT '{}',
    "completed" BOOLEAN DEFAULT false,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "user_achievements_pkey" PRIMARY KEY ("user_id","achievement_id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "notif_type" "NotifType" DEFAULT 'SYSTEM',
    "title" VARCHAR(200) NOT NULL,
    "body" TEXT,
    "icon" VARCHAR(10) DEFAULT '🔔',
    "data" JSONB DEFAULT '{}',
    "read" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "xp_curves" (
    "level" INTEGER NOT NULL,
    "xp_required" BIGINT NOT NULL,
    "rank_at_level" "HunterRank" NOT NULL,
    "stat_points_awarded" INTEGER DEFAULT 3,

    CONSTRAINT "xp_curves_pkey" PRIMARY KEY ("level")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "daily_quests_user_id_quest_date_key" ON "daily_quests"("user_id", "quest_date");

-- CreateIndex
CREATE UNIQUE INDEX "guilds_name_key" ON "guilds"("name");

-- CreateIndex
CREATE UNIQUE INDEX "guild_members_user_id_key" ON "guild_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_shadows_user_id_shadow_id_key" ON "user_shadows"("user_id", "shadow_id");

-- CreateIndex
CREATE UNIQUE INDEX "manhwa_chapters_chapter_number_key" ON "manhwa_chapters"("chapter_number");

-- CreateIndex
CREATE UNIQUE INDEX "user_chapters_user_id_chapter_id_key" ON "user_chapters"("user_id", "chapter_id");

-- CreateIndex
CREATE UNIQUE INDEX "leaderboards_board_type_user_id_period_start_key" ON "leaderboards"("board_type", "user_id", "period_start");

-- AddForeignKey
ALTER TABLE "user_stats" ADD CONSTRAINT "user_stats_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workout_logs" ADD CONSTRAINT "workout_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workout_logs" ADD CONSTRAINT "workout_logs_workout_id_fkey" FOREIGN KEY ("workout_id") REFERENCES "workouts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_quests" ADD CONSTRAINT "daily_quests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quest_progress" ADD CONSTRAINT "quest_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quest_progress" ADD CONSTRAINT "quest_progress_quest_template_id_fkey" FOREIGN KEY ("quest_template_id") REFERENCES "quest_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dungeon_runs" ADD CONSTRAINT "dungeon_runs_dungeon_id_fkey" FOREIGN KEY ("dungeon_id") REFERENCES "dungeons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dungeon_runs" ADD CONSTRAINT "dungeon_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dungeon_runs" ADD CONSTRAINT "dungeon_runs_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guilds" ADD CONSTRAINT "guilds_leader_id_fkey" FOREIGN KEY ("leader_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_members" ADD CONSTRAINT "guild_members_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_members" ADD CONSTRAINT "guild_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_chat_messages" ADD CONSTRAINT "guild_chat_messages_guild_id_fkey" FOREIGN KEY ("guild_id") REFERENCES "guilds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guild_chat_messages" ADD CONSTRAINT "guild_chat_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_shadows" ADD CONSTRAINT "user_shadows_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_shadows" ADD CONSTRAINT "user_shadows_shadow_id_fkey" FOREIGN KEY ("shadow_id") REFERENCES "shadows"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_chapters" ADD CONSTRAINT "user_chapters_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_chapters" ADD CONSTRAINT "user_chapters_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "manhwa_chapters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_inventory" ADD CONSTRAINT "user_inventory_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_inventory" ADD CONSTRAINT "user_inventory_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pvp_battles" ADD CONSTRAINT "pvp_battles_challenger_id_fkey" FOREIGN KEY ("challenger_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pvp_battles" ADD CONSTRAINT "pvp_battles_opponent_id_fkey" FOREIGN KEY ("opponent_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pvp_battles" ADD CONSTRAINT "pvp_battles_exercise_id_fkey" FOREIGN KEY ("exercise_id") REFERENCES "exercises"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pvp_battles" ADD CONSTRAINT "pvp_battles_winner_id_fkey" FOREIGN KEY ("winner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaderboards" ADD CONSTRAINT "leaderboards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friends" ADD CONSTRAINT "friends_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friends" ADD CONSTRAINT "friends_friend_id_fkey" FOREIGN KEY ("friend_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_achievement_id_fkey" FOREIGN KEY ("achievement_id") REFERENCES "achievements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Source: migrations/20260312000000_rls_policies.sql
-- ARISE: Supabase RLS Security Policies (Stage 8)

-- 1. Users Table
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read their own profile" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update their own profile" ON public.users FOR UPDATE USING (auth.uid() = id);

-- 2. User Stats
ALTER TABLE public.user_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read their own stats" ON public.user_stats FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update their own stats" ON public.user_stats FOR UPDATE USING (auth.uid() = user_id);

-- 3. Daily Quests
ALTER TABLE public.daily_quests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own daily quests" ON public.daily_quests FOR ALL USING (auth.uid() = user_id);

-- 4. Guilds
ALTER TABLE public.guilds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone can see guilds" ON public.guilds FOR SELECT USING (true);
CREATE POLICY "Leaders can edit their guild" ON public.guilds FOR UPDATE USING (auth.uid() = leader_id);

-- 5. Guild Members
ALTER TABLE public.guild_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone can see guild members" ON public.guild_members FOR SELECT USING (true);
CREATE POLICY "Members can leave guilds" ON public.guild_members FOR DELETE USING (auth.uid() = user_id);

-- 6. Chat Messages
ALTER TABLE public.guild_chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can see guild chat" ON public.guild_chat_messages FOR SELECT USING (
  EXISTS (SELECT 1 FROM guild_members WHERE guild_id = guild_chat_messages.guild_id AND user_id = auth.uid())
);
CREATE POLICY "Members can post to guild chat" ON public.guild_chat_messages FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM guild_members WHERE guild_id = guild_chat_messages.guild_id AND user_id = auth.uid())
);

-- 7. Inventory
ALTER TABLE public.user_inventory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can see their items" ON public.user_inventory FOR SELECT USING (auth.uid() = user_id);

-- 8. Shadows
ALTER TABLE public.user_shadows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can see their extracted shadows" ON public.user_shadows FOR SELECT USING (auth.uid() = user_id);

-- 9. Manhwa Chapters
ALTER TABLE public.manhwa_chapters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can see chapter metadata" ON public.manhwa_chapters FOR SELECT USING (true);

ALTER TABLE public.user_chapters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read their unlocked chapters" ON public.user_chapters FOR SELECT USING (auth.uid() = user_id);

-- 10. PvP Battles
ALTER TABLE public.pvp_battles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants can see battles" ON public.pvp_battles FOR SELECT USING (auth.uid() = challenger_id OR auth.uid() = opponent_id);


-- Source: migrations/20260313000000_performance_indexes.sql
-- Optimized Performance Indexes for ARISE Solo Leveling System

-- 1. Faster workout history lookups
CREATE INDEX IF NOT EXISTS idx_workout_logs_user_date ON workout_logs(user_id, started_at DESC);

-- 2. Daily quest lookup optimization
CREATE INDEX IF NOT EXISTS idx_daily_quests_user_date ON daily_quests(user_id, quest_date DESC);

-- 3. Leaderboard query optimization (Board Type + Score ranking)
CREATE INDEX IF NOT EXISTS idx_leaderboards_board_type_score ON leaderboards(board_type, score DESC);

-- 4. Guild member lookups
CREATE INDEX IF NOT EXISTS idx_guild_members_guild_id ON guild_members(guild_id);

-- 5. Notification delivery and read-status filtering
CREATE INDEX IF NOT EXISTS idx_notifications_user_read_created ON notifications(user_id, read, created_at DESC);

-- 6. User Inventory & Shadows access
CREATE INDEX IF NOT EXISTS idx_user_inventory_user_id ON user_inventory(user_id);
CREATE INDEX IF NOT EXISTS idx_user_shadows_user_id ON user_shadows(user_id);

-- 7. Chapter unlock tracking
CREATE INDEX IF NOT EXISTS idx_user_chapters_user_id ON user_chapters(user_id, unlocked_at DESC);

-- 8. Battle history for Arena
CREATE INDEX IF NOT EXISTS idx_pvp_battles_users ON pvp_battles(challenger_id, opponent_id, status);

COMMENT ON INDEX idx_workout_logs_user_date IS 'Speeds up dashboard workout history and stat calculation';
COMMENT ON INDEX idx_leaderboards_board_type_score IS 'Ensures S-Rank performance for global rankings';


-- Source: migrations/20260314000000_auth_trigger.sql
-- Trigger function to create a profile and initial stats after signup
-- This automates the process so users don't need to be manually added to the public schema
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- 1. Create a public user profile
  -- We use the email/username parts from auth.users or metadata
  -- If username is not provided, we derive it from the email
  INSERT INTO public.users (id, username, email, avatar_url, hunter_rank, level)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'username',
      SPLIT_PART(NEW.email, '@', 1)
    ),
    NEW.email,
    NEW.raw_user_meta_data->>'avatar_url',
    'E',
    1
  )
  ON CONFLICT (id) DO NOTHING;

  -- 2. Initialize user stats
  INSERT INTO public.user_stats (
    user_id,
    strength, vitality, agility, intelligence, perception, sense,
    available_stat_points, total_workouts, current_streak, pvp_rating
  )
  VALUES (NEW.id, 10, 10, 10, 10, 10, 10, 0, 0, 0, 1000)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger the function every time a user is created in auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- Source: migrations/20260318000000_extraction_tokens.sql
-- Phase 10: Shadow Army Mechanics
-- Section 1: Add extraction_tokens column to users table
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "extraction_tokens" INTEGER NOT NULL DEFAULT 0;

-- Section 2: Seed 17 shadow rows with matching UUIDs from SHADOWS_DB
-- Uses INSERT ... ON CONFLICT DO NOTHING for idempotency
-- base_power per rank: E=50, D=100, C=200, B=400, A=800, S=1500
INSERT INTO "shadows" ("id", "name", "rank", "shadow_type", "base_power", "ability", "rarity", "emoji", "is_active")
VALUES
  ('a1b2c3d4-0001-0000-0000-000000000001', 'Igris',          'S'::"HunterRank", 'COMMANDER'::"ShadowType", 1500, '{"name": "Commander Presence"}', 'LEGENDARY'::"ItemRarity", '⚔️',  true),
  ('a1b2c3d4-0002-0000-0000-000000000002', 'Beru',           'S'::"HunterRank", 'COMMANDER'::"ShadowType", 1500, '{"name": "Ant Swarm"}',           'LEGENDARY'::"ItemRarity", '🐜',  true),
  ('a1b2c3d4-0003-0000-0000-000000000003', 'Tank',           'S'::"HunterRank", 'COMMANDER'::"ShadowType", 1500, '{"name": "Iron Body"}',           'LEGENDARY'::"ItemRarity", '🛡️', true),
  ('a1b2c3d4-0004-0000-0000-000000000004', 'Tusk',           'A'::"HunterRank", 'ELITE'::"ShadowType",      800, '{"name": "Orc Berserker"}',       'EPIC'::"ItemRarity",      '🦷',  true),
  ('a1b2c3d4-0005-0000-0000-000000000005', 'Iron',           'B'::"HunterRank", 'KNIGHT'::"ShadowType",     400, '{"name": "High Defense"}',        'RARE'::"ItemRarity",      '⚙️',  true),
  ('a1b2c3d4-0006-0000-0000-000000000006', 'Greed',          'B'::"HunterRank", 'KNIGHT'::"ShadowType",     400, '{"name": "Arcane Drain"}',        'RARE'::"ItemRarity",      '💀',  true),
  ('a1b2c3d4-0007-0000-0000-000000000007', 'Kaisel',         'A'::"HunterRank", 'ELITE'::"ShadowType",      800, '{"name": "Dragon Charge"}',       'EPIC'::"ItemRarity",      '🐉',  true),
  ('a1b2c3d4-0008-0000-0000-000000000008', 'Bellion',        'S'::"HunterRank", 'MONARCH'::"ShadowType",   1500, '{"name": "Grand Marshal"}',       'LEGENDARY'::"ItemRarity", '👁️', true),
  ('a1b2c3d4-0009-0000-0000-000000000009', 'High Orc',       'C'::"HunterRank", 'SOLDIER'::"ShadowType",    200, '{"name": "Warchief Strike"}',     'UNCOMMON'::"ItemRarity",  '🪓',  true),
  ('a1b2c3d4-0010-0000-0000-000000000010', 'Fangs',          'D'::"HunterRank", 'SOLDIER'::"ShadowType",    100, '{"name": "Wolf Instinct"}',       'COMMON'::"ItemRarity",    '🐺',  true),
  ('a1b2c3d4-0011-0000-0000-000000000011', 'Hobgoblin',      'D'::"HunterRank", 'SOLDIER'::"ShadowType",    100, '{"name": "Mob Surge"}',           'COMMON'::"ItemRarity",    '👺',  true),
  ('a1b2c3d4-0012-0000-0000-000000000012', 'Knight Captain', 'B'::"HunterRank", 'KNIGHT'::"ShadowType",     400, '{"name": "Vanguard Rush"}',       'RARE'::"ItemRarity",      '🗡️', true),
  ('a1b2c3d4-0013-0000-0000-000000000013', 'Shadow Mage',    'B'::"HunterRank", 'KNIGHT'::"ShadowType",     400, '{"name": "Arcane Barrage"}',      'RARE'::"ItemRarity",      '🔮',  true),
  ('a1b2c3d4-0014-0000-0000-000000000014', 'Cerberus',       'A'::"HunterRank", 'ELITE'::"ShadowType",      800, '{"name": "Triad Guard"}',         'EPIC'::"ItemRarity",      '🐾',  true),
  ('a1b2c3d4-0015-0000-0000-000000000015', 'Architect',      'S'::"HunterRank", 'MONARCH'::"ShadowType",   1500, '{"name": "System Override"}',     'LEGENDARY'::"ItemRarity", '🏛️', true),
  ('a1b2c3d4-0016-0000-0000-000000000016', 'Shadow Soldier', 'E'::"HunterRank", 'SOLDIER'::"ShadowType",     50, '{"name": "Basic Combat"}',        'COMMON'::"ItemRarity",    '👤',  true),
  ('a1b2c3d4-0017-0000-0000-000000000017', 'Shadow Knight',  'C'::"HunterRank", 'SOLDIER'::"ShadowType",    200, '{"name": "Knight Guard"}',        'UNCOMMON'::"ItemRarity",  '🛡️', true)
ON CONFLICT ("id") DO NOTHING;


-- Source: migrations/20260318000000_trial_cooldown.sql
-- Phase 7: Add trial cooldown tracking to user_stats
-- trial_last_failed_at: null = no failed trial; timestamp = last failure time for 24h cooldown
ALTER TABLE "user_stats"
  ADD COLUMN IF NOT EXISTS "trial_last_failed_at" TIMESTAMPTZ DEFAULT NULL;


-- Source: migrations/20260319000000_arena_battles.sql
-- Phase 11: Battle System Backend
-- Creates arena_battles table for persistent PvP battle history

CREATE TABLE IF NOT EXISTS "arena_battles" (
  "id"             UUID    NOT NULL DEFAULT uuid_generate_v4(),
  "user_id"        UUID    NOT NULL,
  "opponent_name"  TEXT    NOT NULL,
  "opponent_rank"  TEXT    NOT NULL,
  "exercise"       TEXT    NOT NULL,
  "outcome"        TEXT    NOT NULL CHECK ("outcome" IN ('WIN', 'LOSS', 'DRAW')),
  "xp_change"      INTEGER NOT NULL DEFAULT 0,
  "rating_change"  INTEGER NOT NULL DEFAULT 0,
  "reps_submitted" INTEGER,
  "created_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "arena_battles_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "arena_battles_user_id_idx" ON "arena_battles"("user_id");

ALTER TABLE "arena_battles"
  ADD CONSTRAINT "arena_battles_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;


-- Source: migrations/20260319_chapters_unlocked.sql
-- Phase 12: Manhwa Chapter Reward System
-- Add chapters_unlocked counter to users table.
-- DEFAULT 1 ensures all existing users have Chapter 1 accessible (matching initialState.chapters[0].unlocked = true).
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "chapters_unlocked" INTEGER NOT NULL DEFAULT 1;


-- Source: migrations/20260320000000_exercise_guides.sql
-- Phase 15: Exercise Guidance System
-- Table 1: Shared text guide cache (globally shared across all users)
CREATE TABLE IF NOT EXISTS "exercise_guides" (
    "exercise_id" TEXT NOT NULL,
    "guide_json"  JSONB NOT NULL,
    "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "exercise_guides_pkey" PRIMARY KEY ("exercise_id")
);

ALTER TABLE public.exercise_guides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read exercise guides"
  ON public.exercise_guides FOR SELECT
  USING (auth.role() = 'authenticated');

-- Table 2: Per-user visual unlock records
CREATE TABLE IF NOT EXISTS "user_exercise_images" (
    "id"          UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id"     UUID NOT NULL,
    "exercise_id" TEXT NOT NULL,
    "image_url"   TEXT NOT NULL,
    "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_exercise_images_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_exercise_images_unique" UNIQUE ("user_id", "exercise_id")
);

ALTER TABLE public.user_exercise_images ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own exercise images"
  ON public.user_exercise_images FOR SELECT
  USING (auth.uid() = user_id);

-- user_stats: add mana_spent column for server-side mana deduction tracking
ALTER TABLE "user_stats" ADD COLUMN IF NOT EXISTS "mana_spent" INTEGER NOT NULL DEFAULT 0;


-- Source: migrations/20260320000001_arena_battles_rls.sql
-- Phase 14: QA & Hardening — arena_battles RLS
-- Closes gap identified in Phase 11: arena_battles was created without row-level security.
-- Server routes use service-role key (bypasses RLS). This policy protects the anon client path.

ALTER TABLE public.arena_battles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own battle history"
  ON public.arena_battles
  FOR SELECT
  USING (auth.uid() = user_id);


-- Source: migrations/20260320000002_missing_rls_inserts.sql
-- Fix missing INSERT/UPDATE RLS policies that blocked gameplay

-- user_inventory: allow users to insert their own items (starter grants, loot)
CREATE POLICY "Users can insert their own items" ON public.user_inventory
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own items" ON public.user_inventory
  FOR UPDATE USING (auth.uid() = user_id);

-- workout_logs: RLS was never enabled
ALTER TABLE public.workout_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert their own workout logs" ON public.workout_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can read their own workout logs" ON public.workout_logs
  FOR SELECT USING (auth.uid() = user_id);


-- Source: migrations/20261130000000_atomic_quest_progress.sql
-- Apply after the existing schema migrations. This function is server-only.
-- Quest progress, the completion claim, XP, level-ups and chapter unlock commit together.
CREATE OR REPLACE FUNCTION public.record_quest_progress(
  p_user_id uuid, p_quest_id text, p_current numeric DEFAULT NULL,
  p_complete boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  daily public.daily_quests%ROWTYPE;
  hunter public.users%ROWTYPE;
  stats public.user_stats%ROWTYPE;
  quest jsonb;
  next_quests jsonb;
  next_current numeric;
  done boolean;
  reward integer := 0;
  next_xp bigint;
  next_level integer;
  level_cost bigint;
  points integer := 0;
  chapters integer;
  unlock boolean := false;
BEGIN
  IF p_quest_id IS NULL OR p_quest_id = '' THEN
    RAISE EXCEPTION 'Invalid quest ID' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO daily FROM public.daily_quests
    WHERE user_id = p_user_id AND quest_date = (now() AT TIME ZONE 'UTC')::date
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Daily quest record not found' USING ERRCODE = 'P0002'; END IF;
  SELECT value INTO quest FROM jsonb_array_elements(daily.quests) WHERE value->>'id' = p_quest_id;
  IF quest IS NULL THEN RAISE EXCEPTION 'Quest not found' USING ERRCODE = 'P0002'; END IF;
  IF p_complete THEN
    -- Completion confirms recorded progress; it must never manufacture missing reps.
    IF (quest->>'current')::numeric < (quest->>'target')::numeric THEN
      RAISE EXCEPTION 'Quest target has not been reached' USING ERRCODE = '22023';
    END IF;
    next_current := (quest->>'target')::numeric;
  ELSE
    IF p_current IS NULL OR p_current < 0 OR p_current > 1000000 OR p_current::text IN ('NaN', 'Infinity', '-Infinity') THEN
      RAISE EXCEPTION 'Invalid quest progress' USING ERRCODE = '22023';
    END IF;
    -- Keep progress monotone and bounded. Replayed/older requests cannot reopen a reward.
    next_current := LEAST((quest->>'target')::numeric, GREATEST((quest->>'current')::numeric, p_current));
  END IF;
  SELECT jsonb_agg(CASE WHEN value->>'id' = p_quest_id THEN
    value || jsonb_build_object('current', next_current, 'completed', next_current >= (value->>'target')::numeric)
    ELSE value END ORDER BY ordinality)
    INTO next_quests FROM jsonb_array_elements(daily.quests) WITH ORDINALITY;
  SELECT count(*) > 0 AND bool_and(COALESCE((value->>'completed')::boolean, false))
    INTO done FROM jsonb_array_elements(next_quests);

  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  next_xp := hunter.current_xp;
  next_level := hunter.level;
  chapters := COALESCE(hunter.chapters_unlocked, 1);
  -- Legacy all_completed rows have already been rewarded by the previous route.
  IF done AND NOT COALESCE(daily.all_completed, false) AND NOT COALESCE(daily.bonus_xp_claimed, false) THEN
    SELECT COALESCE(sum(COALESCE((value->>'xp_reward')::integer, (value->>'xp')::integer, 0)), 0)
      INTO reward FROM jsonb_array_elements(next_quests);
    next_xp := next_xp + reward;
    LOOP
      level_cost := floor(1000 * power(next_level::numeric, 1.35));
      EXIT WHEN next_xp < level_cost;
      next_xp := next_xp - level_cost;
      next_level := next_level + 1;
      points := points + 3;
    END LOOP;
    unlock := chapters < 4;
    chapters := LEAST(chapters + 1, 4);
    UPDATE public.users SET current_xp = next_xp, level = next_level, chapters_unlocked = chapters WHERE id = p_user_id;
    UPDATE public.user_stats SET total_xp_earned = COALESCE(total_xp_earned, 0) + reward,
      available_stat_points = COALESCE(available_stat_points, 0) + points WHERE user_id = p_user_id;
  END IF;
  UPDATE public.daily_quests SET quests = next_quests, all_completed = done,
    bonus_xp_claimed = COALESCE(bonus_xp_claimed, false) OR done WHERE id = daily.id;
  RETURN jsonb_build_object(
    'success', true, 'questId', p_quest_id, 'newCurrent', next_current,
    'allCompleted', done, 'quests', next_quests, 'xpEarned', reward,
    'leveledUp', next_level > hunter.level, 'newLevel', next_level,
    'newRank', hunter.hunter_rank, 'newXp', next_xp, 'statPointsAwarded', points,
    'chapters_unlocked', chapters, 'chapter_newly_unlocked', unlock,
    'penaltyRisk', NOT done
  );
END;
$$;
REVOKE ALL ON FUNCTION public.record_quest_progress(uuid, text, numeric, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_quest_progress(uuid, text, numeric, boolean) TO service_role;


-- Source: migrations/20261130000001_atomic_boss_rewards.sql
-- The original client referenced world_bosses without a checked-in table definition.
CREATE TABLE IF NOT EXISTS public.world_bosses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  max_hp integer NOT NULL CHECK (max_hp > 0),
  current_hp integer NOT NULL CHECK (current_hp >= 0),
  participants integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.world_bosses ADD COLUMN IF NOT EXISTS xp_reward integer NOT NULL DEFAULT 200;
ALTER TABLE public.world_bosses ADD COLUMN IF NOT EXISTS template_id text;
CREATE TABLE IF NOT EXISTS public.boss_participation (
  boss_id uuid NOT NULL REFERENCES public.world_bosses(id),
  user_id uuid NOT NULL REFERENCES public.users(id),
  damage_dealt bigint NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  PRIMARY KEY (boss_id, user_id)
);
ALTER TABLE public.world_bosses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.boss_participation ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Hunters can read bosses" ON public.world_bosses;
CREATE POLICY "Hunters can read bosses" ON public.world_bosses FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Hunters can read own participation" ON public.boss_participation;
CREATE POLICY "Hunters can read own participation" ON public.boss_participation FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.damage_world_boss(p_user_id uuid, p_boss_id uuid, p_damage integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE boss public.world_bosses%ROWTYPE; actual integer; newly_joined boolean;
BEGIN
  IF p_damage IS NULL OR p_damage < 1 OR p_damage > 1000 THEN
    RAISE EXCEPTION 'Damage must be between 1 and 1000' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO boss FROM public.world_bosses WHERE id = p_boss_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Boss not found' USING ERRCODE = 'P0002'; END IF;
  IF boss.current_hp <= 0 OR boss.expires_at <= now() THEN
    RETURN jsonb_build_object('newHp', boss.current_hp, 'damageDealt', 0, 'bossDefeated', false);
  END IF;
  actual := LEAST(p_damage, boss.current_hp);
  newly_joined := NOT EXISTS (SELECT 1 FROM public.boss_participation WHERE boss_id = p_boss_id AND user_id = p_user_id);
  INSERT INTO public.boss_participation (boss_id, user_id, damage_dealt) VALUES (p_boss_id, p_user_id, actual)
    ON CONFLICT (boss_id, user_id) DO UPDATE SET damage_dealt = public.boss_participation.damage_dealt + EXCLUDED.damage_dealt;
  UPDATE public.world_bosses SET current_hp = current_hp - actual,
    participants = participants + CASE WHEN newly_joined THEN 1 ELSE 0 END WHERE id = p_boss_id;
  RETURN jsonb_build_object('newHp', boss.current_hp - actual, 'damageDealt', actual, 'bossDefeated', actual = boss.current_hp);
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_boss_reward(p_user_id uuid, p_boss_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  boss public.world_bosses%ROWTYPE;
  participation public.boss_participation%ROWTYPE;
  hunter public.users%ROWTYPE;
  stats public.user_stats%ROWTYPE;
  next_xp bigint; next_level integer; level_cost bigint; points integer := 0;
  chapters integer; reward integer;
BEGIN
  SELECT * INTO boss FROM public.world_bosses WHERE id = p_boss_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Boss not found' USING ERRCODE = 'P0002'; END IF;
  IF boss.current_hp > 0 THEN RAISE EXCEPTION 'Boss has not been defeated' USING ERRCODE = '22023'; END IF;
  SELECT * INTO participation FROM public.boss_participation WHERE boss_id = p_boss_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR participation.damage_dealt <= 0 THEN RAISE EXCEPTION 'No recorded contribution to this raid' USING ERRCODE = '22023'; END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  IF participation.claimed_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'alreadyClaimed', true, 'xpEarned', 0,
      'extraction_tokens', hunter.extraction_tokens, 'chapters_unlocked', hunter.chapters_unlocked,
      'chapter_newly_unlocked', false);
  END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  reward := GREATEST(0, LEAST(boss.xp_reward, 10000));
  next_xp := hunter.current_xp + reward; next_level := hunter.level;
  LOOP
    level_cost := floor(1000 * power(next_level::numeric, 1.35));
    EXIT WHEN next_xp < level_cost;
    next_xp := next_xp - level_cost; next_level := next_level + 1; points := points + 3;
  END LOOP;
  chapters := LEAST(COALESCE(hunter.chapters_unlocked, 1) + 1, 4);
  UPDATE public.users SET extraction_tokens = COALESCE(extraction_tokens, 0) + 1,
    chapters_unlocked = chapters, current_xp = next_xp, level = next_level WHERE id = p_user_id;
  UPDATE public.user_stats SET total_xp_earned = COALESCE(total_xp_earned, 0) + reward,
    available_stat_points = COALESCE(available_stat_points, 0) + points WHERE user_id = p_user_id;
  UPDATE public.boss_participation SET claimed_at = now() WHERE boss_id = p_boss_id AND user_id = p_user_id;
  RETURN jsonb_build_object('success', true, 'alreadyClaimed', false, 'xpEarned', reward,
    'extraction_tokens', COALESCE(hunter.extraction_tokens, 0) + 1, 'chapters_unlocked', chapters,
    'chapter_newly_unlocked', chapters > COALESCE(hunter.chapters_unlocked, 1));
END;
$$;
REVOKE ALL ON FUNCTION public.damage_world_boss(uuid, uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_boss_reward(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.damage_world_boss(uuid, uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_boss_reward(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.spawn_world_boss(p_name text, p_max_hp integer, p_template_id text, p_xp_reward integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE boss public.world_bosses%ROWTYPE;
BEGIN
  -- Serialize creation so concurrent visitors share one active raid.
  PERFORM pg_advisory_xact_lock(1199940021);
  SELECT * INTO boss FROM public.world_bosses WHERE current_hp > 0 AND expires_at > now() ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN
    INSERT INTO public.world_bosses (name, max_hp, current_hp, xp_reward, template_id, expires_at)
      VALUES (p_name, p_max_hp, p_max_hp, p_xp_reward, p_template_id, now() + interval '24 hours') RETURNING * INTO boss;
  END IF;
  RETURN to_jsonb(boss);
END;
$$;
REVOKE ALL ON FUNCTION public.spawn_world_boss(text, integer, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spawn_world_boss(text, integer, text, integer) TO service_role;


-- Source: migrations/20261130000002_atomic_xp_and_rank.sql
-- Server-authoritative transactions prevent lost XP updates and repeated rank rewards.
-- The workout amount/trial outcome remain self-reported; these are integrity guards,
-- not proof that exercise occurred.
CREATE TABLE IF NOT EXISTS public.workout_reward_claims (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  amount integer NOT NULL CHECK (amount > 0 AND amount <= 100000),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, request_id)
);
ALTER TABLE public.workout_reward_claims ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.apply_hunter_xp(p_user_id uuid, p_amount integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE hunter public.users%ROWTYPE; stats public.user_stats%ROWTYPE;
  next_xp bigint; next_level integer; cost bigint; points integer := 0;
BEGIN
  IF p_amount IS NULL OR p_amount < 0 OR p_amount > 100000 THEN
    RAISE EXCEPTION 'Invalid XP amount' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  next_xp := hunter.current_xp + p_amount; next_level := hunter.level;
  LOOP
    cost := floor(1000 * power(next_level::numeric, 1.35));
    EXIT WHEN next_xp < cost;
    next_xp := next_xp - cost; next_level := next_level + 1; points := points + 3;
  END LOOP;
  UPDATE public.users SET current_xp = next_xp, level = next_level WHERE id = p_user_id;
  UPDATE public.user_stats SET total_xp_earned = COALESCE(total_xp_earned, 0) + p_amount,
    available_stat_points = COALESCE(available_stat_points, 0) + points WHERE user_id = p_user_id;
  RETURN jsonb_build_object('success', true, 'amountAwarded', p_amount,
    'prevLevel', hunter.level, 'newLevel', next_level, 'newXp', next_xp,
    'newRank', hunter.hunter_rank, 'prevRank', hunter.hunter_rank,
    'leveledUp', next_level > hunter.level, 'levelsGained', next_level - hunter.level,
    'statPointsAwarded', points, 'xpToNextLevel', floor(1000 * power(next_level::numeric, 1.35)),
    'totalXpEarned', COALESCE(stats.total_xp_earned, 0) + p_amount,
    'availableStatPoints', COALESCE(stats.available_stat_points, 0) + points);
END;
$$;

CREATE OR REPLACE FUNCTION public.award_workout_xp(p_user_id uuid, p_amount integer, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE existing integer; result jsonb;
BEGIN
  IF p_request_id IS NULL OR p_amount IS NULL OR p_amount < 1 OR p_amount > 100000 THEN
    RAISE EXCEPTION 'Invalid workout reward' USING ERRCODE = '22023';
  END IF;
  -- Same user lock order as quest, boss and rank transactions.
  PERFORM 1 FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT amount INTO existing FROM public.workout_reward_claims WHERE user_id = p_user_id AND request_id = p_request_id;
  IF FOUND THEN
    IF existing <> p_amount THEN RAISE EXCEPTION 'Reward request conflicts with an earlier claim' USING ERRCODE = '22023'; END IF;
    RETURN public.apply_hunter_xp(p_user_id, 0) || jsonb_build_object('alreadyAwarded', true);
  END IF;
  INSERT INTO public.workout_reward_claims (user_id, request_id, amount) VALUES (p_user_id, p_request_id, p_amount);
  UPDATE public.user_stats SET total_workouts = COALESCE(total_workouts, 0) + 1 WHERE user_id = p_user_id;
  result := public.apply_hunter_xp(p_user_id, p_amount);
  RETURN result || jsonb_build_object('alreadyAwarded', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_hunter_rank(p_user_id uuid, p_expected_rank text, p_trial_passed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE hunter public.users%ROWTYPE; stats public.user_stats%ROWTYPE;
  rank_order text[] := ARRAY['E','D','C','B','A','S','NATIONAL'];
  level_gates integer[] := ARRAY[10,20,35,50,70,90];
  xp_gates bigint[] := ARRAY[5000,20000,60000,150000,400000,1000000];
  rewards integer[] := ARRAY[1000,2000,5000,10000,25000,50000];
  rank_index integer; result jsonb;
BEGIN
  rank_index := array_position(rank_order, p_expected_rank);
  IF rank_index IS NULL OR p_trial_passed IS NULL THEN RAISE EXCEPTION 'Invalid trial request' USING ERRCODE = '22023'; END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  IF hunter.hunter_rank::text <> p_expected_rank THEN
    IF array_position(rank_order, hunter.hunter_rank::text) > rank_index THEN
      RETURN jsonb_build_object('success', true, 'alreadyAdvanced', true, 'newRank', hunter.hunter_rank, 'xpBonus', 0, 'statPoints', 0);
    END IF;
    RAISE EXCEPTION 'Hunter rank has changed; reload your profile' USING ERRCODE = '22023';
  END IF;
  IF NOT p_trial_passed THEN
    UPDATE public.user_stats SET trial_last_failed_at = now() WHERE user_id = p_user_id;
    RETURN jsonb_build_object('success', true, 'failureRecorded', true);
  END IF;
  IF rank_index = array_length(rank_order, 1) THEN RAISE EXCEPTION 'Already at maximum rank' USING ERRCODE = '22023'; END IF;
  IF stats.trial_last_failed_at IS NOT NULL AND stats.trial_last_failed_at > now() - interval '24 hours' THEN
    RAISE EXCEPTION 'Rank trial is on cooldown' USING ERRCODE = '42501';
  END IF;
  IF hunter.level < level_gates[rank_index] OR COALESCE(stats.total_xp_earned, 0) < xp_gates[rank_index] THEN
    RAISE EXCEPTION 'Gate conditions not met' USING ERRCODE = '42501';
  END IF;
  UPDATE public.users SET hunter_rank = rank_order[rank_index + 1]::public."HunterRank",
    title = CASE WHEN rank_order[rank_index + 1] = 'S' THEN 'Shadow Monarch' ELSE rank_order[rank_index + 1] || '-Rank Hunter' END
    WHERE id = p_user_id;
  UPDATE public.user_stats SET available_stat_points = COALESCE(available_stat_points, 0) + 5 WHERE user_id = p_user_id;
  result := public.apply_hunter_xp(p_user_id, rewards[rank_index]);
  RETURN result || jsonb_build_object('alreadyAdvanced', false, 'newRank', rank_order[rank_index + 1],
    'xpBonus', rewards[rank_index], 'statPoints', 5);
END;
$$;
REVOKE ALL ON FUNCTION public.apply_hunter_xp(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.award_workout_xp(uuid, integer, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.advance_hunter_rank(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_hunter_xp(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.award_workout_xp(uuid, integer, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.advance_hunter_rank(uuid, text, boolean) TO service_role;


-- Source: seed-shadows.sql
-- Shadow catalog seed for ARISE. Run once: supabase db push or paste into Supabase SQL editor.
-- UUIDs are stable constants. Re-running is safe: ON CONFLICT (id) DO NOTHING.

INSERT INTO shadows (id, name, rank, shadow_type, base_power, rarity, emoji, ability, is_active) VALUES
  ('a1b2c3d4-0001-0000-0000-000000000001', 'Igris',          'S', 'COMMANDER', 110, 'LEGENDARY', '⚔️', '{"name":"Commander Presence","buff":"strength","multiplier":1.1}',  true),
  ('a1b2c3d4-0002-0000-0000-000000000002', 'Beru',           'S', 'COMMANDER', 112, 'LEGENDARY', '🐜', '{"name":"Ant Swarm","buff":"agility","multiplier":1.12}',            true),
  ('a1b2c3d4-0003-0000-0000-000000000003', 'Tank',           'S', 'ELITE',     108, 'LEGENDARY', '🛡️', '{"name":"Iron Body","buff":"vitality","multiplier":1.08}',           true),
  ('a1b2c3d4-0004-0000-0000-000000000004', 'Tusk',           'A', 'ELITE',     106, 'EPIC',      '🦷', '{"name":"Orc Berserker","buff":"strength","multiplier":1.06}',       true),
  ('a1b2c3d4-0005-0000-0000-000000000005', 'Iron',           'B', 'KNIGHT',    105, 'RARE',      '⚙️', '{"name":"High Defense","buff":"vitality","multiplier":1.05}',        true),
  ('a1b2c3d4-0006-0000-0000-000000000006', 'Greed',          'B', 'KNIGHT',    107, 'RARE',      '💀', '{"name":"Arcane Drain","buff":"intelligence","multiplier":1.07}',    true),
  ('a1b2c3d4-0007-0000-0000-000000000007', 'Kaisel',         'A', 'ELITE',     109, 'EPIC',      '🐉', '{"name":"Dragon Charge","buff":"agility","multiplier":1.09}',        true),
  ('a1b2c3d4-0008-0000-0000-000000000008', 'Bellion',        'S', 'COMMANDER', 111, 'LEGENDARY', '👁️', '{"name":"Grand Marshal","buff":"intelligence","multiplier":1.11}',  true),
  ('a1b2c3d4-0009-0000-0000-000000000009', 'High Orc',       'C', 'SOLDIER',   103, 'UNCOMMON',  '🪓', '{"name":"Warchief Strike","buff":"strength","multiplier":1.03}',     true),
  ('a1b2c3d4-0010-0000-0000-000000000010', 'Fangs',          'D', 'SOLDIER',   102, 'COMMON',    '🐺', '{"name":"Wolf Instinct","buff":"agility","multiplier":1.02}',        true),
  ('a1b2c3d4-0011-0000-0000-000000000011', 'Hobgoblin',      'D', 'SOLDIER',   102, 'COMMON',    '👺', '{"name":"Mob Surge","buff":"strength","multiplier":1.02}',           true),
  ('a1b2c3d4-0012-0000-0000-000000000012', 'Knight Captain', 'B', 'KNIGHT',    106, 'RARE',      '🗡️', '{"name":"Vanguard Rush","buff":"agility","multiplier":1.06}',        true),
  ('a1b2c3d4-0013-0000-0000-000000000013', 'Shadow Mage',    'B', 'KNIGHT',    108, 'RARE',      '🔮', '{"name":"Arcane Barrage","buff":"intelligence","multiplier":1.08}',  true),
  ('a1b2c3d4-0014-0000-0000-000000000014', 'Cerberus',       'A', 'ELITE',     107, 'EPIC',      '🐾', '{"name":"Triad Guard","buff":"vitality","multiplier":1.07}',         true),
  ('a1b2c3d4-0015-0000-0000-000000000015', 'Architect',      'S', 'MONARCH',   115, 'MYTHIC',    '🏛️', '{"name":"System Override","buff":"intelligence","multiplier":1.15}', true),
  ('a1b2c3d4-0016-0000-0000-000000000016', 'Shadow Soldier', 'E', 'SOLDIER',   101, 'COMMON',    '👤', '{"name":"Basic Combat","buff":"strength","multiplier":1.01}',        true),
  ('a1b2c3d4-0017-0000-0000-000000000017', 'Shadow Knight',  'C', 'SOLDIER',   104, 'UNCOMMON',  '🛡️', '{"name":"Knight Guard","buff":"vitality","multiplier":1.04}',        true)
ON CONFLICT (id) DO NOTHING;
