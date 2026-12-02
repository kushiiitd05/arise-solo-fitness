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


-- Source: migrations/20261202000000_lock_down_client_writes.sql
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


-- Source: migrations/20261202000001_starter_items.sql
-- Starter items used to be seeded and granted from the browser, which could run
-- twice (double grants) and needed client INSERT rights on user_inventory.
-- The catalog is now seeded here and granted once, server-side, at signup.

-- 1. Seed the starter catalog once. Skip names an older client seed already created.
INSERT INTO public.items (id, name, item_type, rarity, description, effects, emoji)
SELECT s.id, s.name, s.item_type::"ItemType", s.rarity::"ItemRarity", s.description, s.effects, s.emoji
FROM (VALUES
  ('b1a2c3d4-0001-4000-8000-000000000001'::uuid, 'Hunter''s Badge',     'EQUIPMENT',       'COMMON',   'Proof of awakening. +5 STR',  '{"strength": 5}'::jsonb,               '🏅'),
  ('b1a2c3d4-0002-4000-8000-000000000002'::uuid, 'Mana Stone (Small)', 'CONSUMABLE',      'COMMON',   'Restores 20 MP on use',       '{"mp": 20}'::jsonb,                    '💎'),
  ('b1a2c3d4-0003-4000-8000-000000000003'::uuid, 'Health Potion',      'CONSUMABLE',      'COMMON',   'Restores 50 HP on use',       '{"hp": 50}'::jsonb,                    '🧪'),
  ('b1a2c3d4-0004-4000-8000-000000000004'::uuid, 'Iron Dagger',        'EQUIPMENT',       'UNCOMMON', 'Starting weapon. +10 STR',    '{"strength": 10, "agility": 5}'::jsonb, '🗡️'),
  ('b1a2c3d4-0005-4000-8000-000000000005'::uuid, 'Shadow Essence',     'SHADOW_FRAGMENT', 'RARE',     'Crystallized shadow energy.', '{"shadow_extract": 1}'::jsonb,         '🌑')
) AS s(id, name, item_type, rarity, description, effects, emoji)
WHERE NOT EXISTS (SELECT 1 FROM public.items i WHERE i.name = s.name)
ON CONFLICT (id) DO NOTHING;

-- 2. Collapse earlier double grants, then make (user, item) unique.
WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY user_id, item_id ORDER BY acquired_at, id) AS position,
    bool_or(COALESCE(equipped, false)) OVER (PARTITION BY user_id, item_id) AS any_equipped
  FROM public.user_inventory
)
UPDATE public.user_inventory ui SET equipped = ranked.any_equipped
FROM ranked WHERE ui.id = ranked.id AND ranked.position = 1;
WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY user_id, item_id ORDER BY acquired_at, id) AS position
  FROM public.user_inventory
)
DELETE FROM public.user_inventory ui USING ranked WHERE ui.id = ranked.id AND ranked.position > 1;
CREATE UNIQUE INDEX IF NOT EXISTS user_inventory_user_id_item_id_key ON public.user_inventory (user_id, item_id);

-- 3. Idempotent grant. A hunter who already owns an item of the same name
--    (including a duplicate catalog row from an old client seed) gets nothing.
CREATE OR REPLACE FUNCTION public.grant_starter_items(p_user_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE granted integer;
BEGIN
  INSERT INTO public.user_inventory (user_id, item_id, equipped, quantity)
  SELECT p_user_id, canonical.id, starter.equipped, starter.quantity
  FROM (VALUES
    ('Hunter''s Badge', true, 1), ('Mana Stone (Small)', false, 3), ('Health Potion', false, 3),
    ('Iron Dagger', false, 1), ('Shadow Essence', false, 3)
  ) AS starter(name, equipped, quantity)
  JOIN LATERAL (
    SELECT i.id FROM public.items i WHERE i.name = starter.name ORDER BY i.created_at, i.id LIMIT 1
  ) canonical ON true
  WHERE NOT EXISTS (
    SELECT 1 FROM public.user_inventory owned JOIN public.items owned_item ON owned_item.id = owned.item_id
    WHERE owned.user_id = p_user_id AND owned_item.name = starter.name
  )
  ON CONFLICT (user_id, item_id) DO NOTHING;
  GET DIAGNOSTICS granted = ROW_COUNT;
  RETURN granted;
END;
$$;
REVOKE ALL ON FUNCTION public.grant_starter_items(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_starter_items(uuid) TO service_role;

-- 4. Grant at signup, inside the existing auth trigger.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.users (id, username, email, avatar_url, hunter_rank, level)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', SPLIT_PART(NEW.email, '@', 1)),
    NEW.email,
    NEW.raw_user_meta_data->>'avatar_url',
    'E',
    1
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_stats (
    user_id,
    strength, vitality, agility, intelligence, perception, sense,
    available_stat_points, total_workouts, current_streak, pvp_rating
  )
  VALUES (NEW.id, 10, 10, 10, 10, 10, 10, 0, 0, 0, 1000)
  ON CONFLICT (user_id) DO NOTHING;

  PERFORM public.grant_starter_items(NEW.id);
  RETURN NEW;
END;
$$;

-- 5. Backfill hunters whose browser grant failed or never ran (idempotent).
SELECT public.grant_starter_items(id) FROM public.users;


-- Source: migrations/20261202000002_daily_quest_settlement.sql
-- Daily quest settlement is server-only:
--  * the all-day reward is clamped per quest from the saved hunter level, never
--    trusted from quest JSON (B);
--  * the streak is written in the same transaction as the first daily clear (F);
--  * the missed-day penalty is decided and recorded here, and is informational
--    only: it never removes XP, levels, stat points or the best streak (F).
-- Lock order everywhere: users -> daily_quests -> user_stats.

CREATE OR REPLACE FUNCTION public.settle_daily_quests(p_user_id uuid, p_daily_id uuid, p_next_quests jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  hunter public.users%ROWTYPE;
  daily public.daily_quests%ROWTYPE;
  stats public.user_stats%ROWTYPE;
  done boolean;
  reward integer := 0;
  -- 24 = the largest xpMult x class modifier x HARD multiplier questEngine can issue.
  per_quest_cap integer;
  chapters integer;
  unlock boolean := false;
  streak integer;
  xp_result jsonb;
BEGIN
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO daily FROM public.daily_quests WHERE id = p_daily_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Daily quest record not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  IF p_next_quests IS NULL OR jsonb_typeof(p_next_quests) <> 'array' THEN
    RAISE EXCEPTION 'Invalid quest list' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) > 0 AND bool_and(COALESCE((value->>'completed')::boolean, false))
    INTO done FROM jsonb_array_elements(p_next_quests);
  chapters := COALESCE(hunter.chapters_unlocked, 1);
  streak := COALESCE(stats.current_streak, 0);

  -- Legacy all_completed rows have already been rewarded by the previous route.
  IF done AND NOT COALESCE(daily.all_completed, false) AND NOT COALESCE(daily.bonus_xp_claimed, false) THEN
    per_quest_cap := 24 * GREATEST(10, hunter.level * 2);
    SELECT COALESCE(sum(LEAST(per_quest_cap, GREATEST(0, floor(
      CASE WHEN jsonb_typeof(value->'xp_reward') = 'number' THEN (value->>'xp_reward')::numeric
           WHEN jsonb_typeof(value->'xp') = 'number' THEN (value->>'xp')::numeric
           ELSE 0 END)))), 0)
      INTO reward FROM jsonb_array_elements(p_next_quests) WITH ORDINALITY WHERE ordinality <= 4;
    reward := LEAST(reward, 100000);
    xp_result := public.apply_hunter_xp(p_user_id, reward);
    unlock := chapters < 4;
    chapters := LEAST(chapters + 1, 4);
    UPDATE public.users SET chapters_unlocked = chapters WHERE id = p_user_id;
    streak := CASE WHEN EXISTS (
      SELECT 1 FROM public.daily_quests WHERE user_id = p_user_id
        AND quest_date = daily.quest_date - 1 AND COALESCE(all_completed, false)
    ) THEN GREATEST(streak, 0) + 1 ELSE 1 END;
    UPDATE public.user_stats SET current_streak = streak,
      longest_streak = GREATEST(COALESCE(longest_streak, 0), streak) WHERE user_id = p_user_id;
  ELSE
    xp_result := public.apply_hunter_xp(p_user_id, 0);
  END IF;

  UPDATE public.daily_quests SET quests = p_next_quests, all_completed = done,
    bonus_xp_claimed = COALESCE(bonus_xp_claimed, false) OR done WHERE id = daily.id;
  RETURN jsonb_build_object(
    'quests', p_next_quests, 'allCompleted', done, 'xpEarned', reward,
    'leveledUp', (xp_result->>'newLevel')::integer > hunter.level, 'newLevel', xp_result->'newLevel',
    'newRank', hunter.hunter_rank, 'newXp', xp_result->'newXp', 'statPointsAwarded', xp_result->'statPointsAwarded',
    'chapters_unlocked', chapters, 'chapter_newly_unlocked', unlock,
    'currentStreak', streak, 'penaltyRisk', NOT done
  );
END;
$$;

-- Completion confirms progress already recorded by a saved workout session.
-- Direct progress writes (p_complete = false) are retired: they let a client
-- claim reps that were never submitted as a workout.
CREATE OR REPLACE FUNCTION public.record_quest_progress(
  p_user_id uuid, p_quest_id text, p_current numeric DEFAULT NULL,
  p_complete boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  daily public.daily_quests%ROWTYPE;
  quest jsonb;
  next_quests jsonb;
BEGIN
  IF p_quest_id IS NULL OR p_quest_id = '' THEN
    RAISE EXCEPTION 'Invalid quest ID' USING ERRCODE = '22023';
  END IF;
  IF NOT COALESCE(p_complete, false) THEN
    RAISE EXCEPTION 'Quest progress is recorded from saved workout sessions' USING ERRCODE = '22023';
  END IF;
  PERFORM 1 FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO daily FROM public.daily_quests
    WHERE user_id = p_user_id AND quest_date = (now() AT TIME ZONE 'UTC')::date FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Daily quest record not found' USING ERRCODE = 'P0002'; END IF;
  SELECT value INTO quest FROM jsonb_array_elements(daily.quests) WHERE value->>'id' = p_quest_id;
  IF quest IS NULL THEN RAISE EXCEPTION 'Quest not found' USING ERRCODE = 'P0002'; END IF;
  IF COALESCE((quest->>'current')::numeric, 0) < (quest->>'target')::numeric THEN
    RAISE EXCEPTION 'Quest target has not been reached' USING ERRCODE = '22023';
  END IF;
  SELECT jsonb_agg(CASE WHEN value->>'id' = p_quest_id THEN
    value || jsonb_build_object('current', (value->>'target')::numeric, 'completed', true)
    ELSE value END ORDER BY ordinality)
    INTO next_quests FROM jsonb_array_elements(daily.quests) WITH ORDINALITY;
  RETURN public.settle_daily_quests(p_user_id, daily.id, next_quests)
    || jsonb_build_object('success', true, 'questId', p_quest_id, 'newCurrent', (quest->>'target')::numeric);
END;
$$;

-- Called once per app load. Flags yesterday's uncleared quest row once and
-- resets the current streak when the chain is broken. No XP or stats change.
CREATE OR REPLACE FUNCTION public.check_daily_penalty(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  today date := (now() AT TIME ZONE 'UTC')::date;
  missed public.daily_quests%ROWTYPE;
  has_missed_row boolean;
  yesterday_cleared boolean;
  today_cleared boolean;
  penalty boolean := false;
  streak integer;
BEGIN
  PERFORM 1 FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO missed FROM public.daily_quests WHERE user_id = p_user_id AND quest_date = today - 1 FOR UPDATE;
  has_missed_row := FOUND;
  yesterday_cleared := has_missed_row AND COALESCE(missed.all_completed, false);
  today_cleared := EXISTS (SELECT 1 FROM public.daily_quests
    WHERE user_id = p_user_id AND quest_date = today AND COALESCE(all_completed, false));
  IF has_missed_row AND NOT yesterday_cleared AND NOT COALESCE(missed.penalty_triggered, false) THEN
    UPDATE public.daily_quests SET penalty_triggered = true WHERE id = missed.id;
    penalty := true;
  END IF;
  IF NOT yesterday_cleared AND NOT today_cleared THEN
    UPDATE public.user_stats SET current_streak = 0 WHERE user_id = p_user_id AND COALESCE(current_streak, 0) <> 0;
  END IF;
  SELECT COALESCE(current_streak, 0) INTO streak FROM public.user_stats WHERE user_id = p_user_id;
  RETURN jsonb_build_object('penalty', penalty, 'missedDate', CASE WHEN penalty THEN today - 1 END,
    'currentStreak', COALESCE(streak, 0));
END;
$$;

REVOKE ALL ON FUNCTION public.settle_daily_quests(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_quest_progress(uuid, text, numeric, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_daily_penalty(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_daily_quests(uuid, uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_quest_progress(uuid, text, numeric, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.check_daily_penalty(uuid) TO service_role;


-- Source: migrations/20261202000003_workout_sessions.sql
-- Workout XP is computed by the server from accepted work on an allowlisted
-- exercise, the saved level and the saved rank. The client only sends
-- {exerciseId, accepted reps or seconds, requestId}. Claims are idempotent per
-- request ID, bounded per session and per UTC day, and the same transaction
-- advances the matching daily quest. Reps remain self-reported input.

-- 1. Allowlist (mirrors src/lib/game/workoutCatalog.ts; a unit test compares them).
CREATE TABLE IF NOT EXISTS public.workout_exercises (
  id text PRIMARY KEY,
  quest_type text NOT NULL,
  unit text NOT NULL CHECK (unit IN ('REPS', 'SECONDS')),
  xp_per_unit integer NOT NULL CHECK (xp_per_unit > 0 AND xp_per_unit <= 100),
  max_units_per_session integer NOT NULL CHECK (max_units_per_session > 0 AND max_units_per_session <= 3600)
);
INSERT INTO public.workout_exercises (id, quest_type, unit, xp_per_unit, max_units_per_session) VALUES
  ('pushup', 'PUSHUP', 'REPS', 10, 200),
  ('diamond_pushup', 'PUSHUP', 'REPS', 15, 200),
  ('wide_pushup', 'PUSHUP', 'REPS', 12, 200),
  ('squat', 'SQUAT', 'REPS', 12, 200),
  ('jump_squat', 'SQUAT', 'REPS', 18, 200),
  ('situp', 'SITUP', 'REPS', 15, 200),
  ('burpee', 'BURPEE', 'REPS', 20, 200),
  ('lunge', 'LUNGE', 'REPS', 18, 200),
  ('plank', 'PLANK', 'SECONDS', 3, 600)
ON CONFLICT (id) DO UPDATE SET quest_type = EXCLUDED.quest_type, unit = EXCLUDED.unit,
  xp_per_unit = EXCLUDED.xp_per_unit, max_units_per_session = EXCLUDED.max_units_per_session;
ALTER TABLE public.workout_exercises ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read workout exercises" ON public.workout_exercises;
CREATE POLICY "Anyone can read workout exercises" ON public.workout_exercises FOR SELECT USING (true);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.workout_exercises FROM anon, authenticated;

-- 2. Claims remember what was accepted and the exact outcome for retries.
ALTER TABLE public.workout_reward_claims DROP CONSTRAINT IF EXISTS workout_reward_claims_amount_check;
ALTER TABLE public.workout_reward_claims ADD CONSTRAINT workout_reward_claims_amount_check CHECK (amount >= 0 AND amount <= 100000);
ALTER TABLE public.workout_reward_claims ADD COLUMN IF NOT EXISTS exercise_id text REFERENCES public.workout_exercises(id);
ALTER TABLE public.workout_reward_claims ADD COLUMN IF NOT EXISTS unit text;
ALTER TABLE public.workout_reward_claims ADD COLUMN IF NOT EXISTS units_requested integer;
ALTER TABLE public.workout_reward_claims ADD COLUMN IF NOT EXISTS units_accepted integer NOT NULL DEFAULT 0;
ALTER TABLE public.workout_reward_claims ADD COLUMN IF NOT EXISTS result jsonb;
CREATE INDEX IF NOT EXISTS workout_reward_claims_user_day_idx ON public.workout_reward_claims (user_id, created_at);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.workout_reward_claims FROM anon, authenticated;

-- 3. The client-decided amount path is removed outright.
DROP FUNCTION IF EXISTS public.award_workout_xp(uuid, integer, uuid);

CREATE OR REPLACE FUNCTION public.record_workout_session(
  p_user_id uuid, p_request_id uuid, p_exercise_id text, p_units integer, p_active_seconds integer DEFAULT 0
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  reps_cap integer := 1000;
  seconds_cap integer := 1800;
  max_sessions integer := 40;
  day_start timestamptz := (((now() AT TIME ZONE 'UTC')::date)::timestamp AT TIME ZONE 'UTC');
  active_seconds integer := COALESCE(p_active_seconds, 0);
  exercise public.workout_exercises%ROWTYPE;
  hunter public.users%ROWTYPE;
  claim public.workout_reward_claims%ROWTYPE;
  daily public.daily_quests%ROWTYPE;
  used integer; sessions integer; accepted integer; xp integer; tenths integer;
  next_quests jsonb; settled jsonb; saved public.users%ROWTYPE; streak integer; result jsonb;
BEGIN
  IF p_request_id IS NULL OR p_exercise_id IS NULL OR p_units IS NULL OR p_units < 1 THEN
    RAISE EXCEPTION 'Invalid workout session' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO exercise FROM public.workout_exercises WHERE id = p_exercise_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown exercise' USING ERRCODE = '22023'; END IF;
  IF p_units > exercise.max_units_per_session OR active_seconds < 0 OR active_seconds > 7200 THEN
    RAISE EXCEPTION 'Workout session is outside the allowed range' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO claim FROM public.workout_reward_claims WHERE user_id = p_user_id AND request_id = p_request_id;
  IF FOUND THEN
    IF claim.exercise_id IS DISTINCT FROM p_exercise_id OR claim.units_requested IS DISTINCT FROM p_units OR claim.result IS NULL THEN
      RAISE EXCEPTION 'Reward request conflicts with an earlier claim' USING ERRCODE = '22023';
    END IF;
    RETURN claim.result || jsonb_build_object('alreadyAwarded', true);
  END IF;

  SELECT COALESCE(sum(units_accepted) FILTER (WHERE unit = exercise.unit), 0), count(*)
    INTO used, sessions FROM public.workout_reward_claims
    WHERE user_id = p_user_id AND created_at >= day_start;
  accepted := CASE WHEN sessions >= max_sessions THEN 0 ELSE GREATEST(0, LEAST(p_units,
    CASE exercise.unit WHEN 'REPS' THEN reps_cap ELSE seconds_cap END - used)) END;
  tenths := CASE hunter.hunter_rank::text WHEN 'D' THEN 11 WHEN 'C' THEN 12 WHEN 'B' THEN 15
    WHEN 'A' THEN 18 WHEN 'S' THEN 25 WHEN 'NATIONAL' THEN 25 ELSE 10 END;
  xp := LEAST(100000, (accepted::bigint * exercise.xp_per_unit * (100 + 5 * GREATEST(hunter.level, 1)) * tenths) / 1000)::integer;

  IF accepted > 0 THEN
    UPDATE public.user_stats SET total_workouts = COALESCE(total_workouts, 0) + 1 WHERE user_id = p_user_id;
    INSERT INTO public.workout_logs (user_id, started_at, completed_at, duration_seconds, total_xp_earned, exercises_completed, ar_verified)
    VALUES (p_user_id, now() - make_interval(secs => active_seconds), now(), active_seconds, xp,
      jsonb_build_array(jsonb_build_object('exerciseId', exercise.id, 'questType', exercise.quest_type,
        'unit', exercise.unit, 'units', accepted, 'verification', 'SELF_REPORTED')), false);
  END IF;
  PERFORM public.apply_hunter_xp(p_user_id, xp);

  SELECT * INTO daily FROM public.daily_quests
    WHERE user_id = p_user_id AND quest_date = (now() AT TIME ZONE 'UTC')::date FOR UPDATE;
  IF FOUND THEN
    SELECT COALESCE(jsonb_agg(CASE
      WHEN accepted > 0 AND value->>'type' = exercise.quest_type AND NOT COALESCE((value->>'completed')::boolean, false) THEN
        value || jsonb_build_object(
          'current', LEAST((value->>'target')::numeric, COALESCE((value->>'current')::numeric, 0) + accepted),
          'completed', COALESCE((value->>'current')::numeric, 0) + accepted >= (value->>'target')::numeric)
      ELSE value END ORDER BY ordinality), '[]'::jsonb)
      INTO next_quests FROM jsonb_array_elements(daily.quests) WITH ORDINALITY;
    settled := public.settle_daily_quests(p_user_id, daily.id, next_quests);
  END IF;

  SELECT * INTO saved FROM public.users WHERE id = p_user_id;
  SELECT COALESCE(current_streak, 0) INTO streak FROM public.user_stats WHERE user_id = p_user_id;
  result := jsonb_build_object(
    'success', true, 'exerciseId', exercise.id, 'unit', exercise.unit,
    'unitsRequested', p_units, 'unitsAccepted', accepted, 'capped', accepted < p_units,
    'xpAwarded', xp, 'questXp', COALESCE((settled->>'xpEarned')::integer, 0),
    'quests', COALESCE(settled->'quests', '[]'::jsonb),
    'allCompleted', COALESCE((settled->>'allCompleted')::boolean, false),
    'chapters_unlocked', COALESCE(saved.chapters_unlocked, 1),
    'chapter_newly_unlocked', COALESCE((settled->>'chapter_newly_unlocked')::boolean, false),
    'currentStreak', streak, 'prevLevel', hunter.level, 'newLevel', saved.level,
    'newXp', saved.current_xp, 'newRank', saved.hunter_rank, 'prevRank', hunter.hunter_rank,
    'leveledUp', saved.level > hunter.level, 'levelsGained', saved.level - hunter.level,
    'statPointsAwarded', 3 * (saved.level - hunter.level));
  INSERT INTO public.workout_reward_claims (user_id, request_id, amount, exercise_id, unit, units_requested, units_accepted, result)
  VALUES (p_user_id, p_request_id, xp, exercise.id, exercise.unit, p_units, accepted, result);
  RETURN result || jsonb_build_object('alreadyAwarded', false);
END;
$$;
REVOKE ALL ON FUNCTION public.record_workout_session(uuid, uuid, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_workout_session(uuid, uuid, text, integer, integer) TO service_role;

-- 4. Distance running is no longer generated (the app cannot measure it).
--    Drop it from today's and future uncleared rows so those days stay clearable.
UPDATE public.daily_quests d SET quests = (
  SELECT COALESCE(jsonb_agg(value ORDER BY ordinality), '[]'::jsonb)
  FROM jsonb_array_elements(d.quests) WITH ORDINALITY WHERE value->>'type' IS DISTINCT FROM 'CARDIO'
)
WHERE d.quest_date >= (now() AT TIME ZONE 'UTC')::date
  AND NOT COALESCE(d.all_completed, false)
  AND d.quests @> '[{"type": "CARDIO"}]'::jsonb;


-- Source: migrations/20261202000004_workout_boss_raids.sql
-- World boss raids are fed by saved workout sessions. A committed
-- record_workout_session claim strikes the active boss in the same
-- transaction, once per (user, request ID). There is no separate damage
-- endpoint or extra exercise: the client never chooses a damage amount.
-- Lock order everywhere: users -> world_bosses -> boss_participation.

-- 1. The client-amount damage path is removed.
DROP FUNCTION IF EXISTS public.damage_world_boss(uuid, uuid, integer);

-- 2. One hit per saved workout session.
CREATE TABLE IF NOT EXISTS public.boss_session_hits (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  boss_id uuid NOT NULL REFERENCES public.world_bosses(id) ON DELETE CASCADE,
  damage integer NOT NULL CHECK (damage > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, request_id),
  FOREIGN KEY (user_id, request_id) REFERENCES public.workout_reward_claims(user_id, request_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS boss_session_hits_boss_idx ON public.boss_session_hits (boss_id);
ALTER TABLE public.boss_session_hits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Hunters can read own boss hits" ON public.boss_session_hits;
CREATE POLICY "Hunters can read own boss hits" ON public.boss_session_hits FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.boss_session_hits FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.world_bosses, public.boss_participation FROM anon, authenticated;

-- 3. Strike: damage = 5 x the session's server-computed XP, at most 2500 per
--    session and never more than the boss's remaining HP. Zero-XP (capped)
--    sessions and hunters below level 10 do not strike.
CREATE OR REPLACE FUNCTION public.strike_world_boss_from_workout()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  min_raid_level constant integer := 10;
  damage_per_xp constant integer := 5;
  max_session_damage constant integer := 2500;
  hunter_level integer; boss public.world_bosses%ROWTYPE; actual integer; newly_joined boolean;
BEGIN
  IF COALESCE(NEW.units_accepted, 0) <= 0 OR COALESCE(NEW.amount, 0) <= 0 THEN RETURN NEW; END IF;
  SELECT level INTO hunter_level FROM public.users WHERE id = NEW.user_id FOR UPDATE;
  IF NOT FOUND OR hunter_level < min_raid_level THEN RETURN NEW; END IF;
  SELECT * INTO boss FROM public.world_bosses
    WHERE current_hp > 0 AND expires_at > now() ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  actual := LEAST(boss.current_hp, max_session_damage, NEW.amount::bigint * damage_per_xp)::integer;
  INSERT INTO public.boss_session_hits (user_id, request_id, boss_id, damage)
    VALUES (NEW.user_id, NEW.request_id, boss.id, actual) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN NEW; END IF;
  newly_joined := NOT EXISTS (SELECT 1 FROM public.boss_participation WHERE boss_id = boss.id AND user_id = NEW.user_id);
  INSERT INTO public.boss_participation (boss_id, user_id, damage_dealt) VALUES (boss.id, NEW.user_id, actual)
    ON CONFLICT (boss_id, user_id) DO UPDATE SET damage_dealt = public.boss_participation.damage_dealt + EXCLUDED.damage_dealt;
  UPDATE public.world_bosses SET current_hp = current_hp - actual,
    participants = participants + CASE WHEN newly_joined THEN 1 ELSE 0 END WHERE id = boss.id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.strike_world_boss_from_workout() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.strike_world_boss_from_workout() TO service_role;
DROP TRIGGER IF EXISTS workout_claim_strikes_world_boss ON public.workout_reward_claims;
CREATE TRIGGER workout_claim_strikes_world_boss AFTER INSERT ON public.workout_reward_claims
  FOR EACH ROW EXECUTE FUNCTION public.strike_world_boss_from_workout();

-- 4. One raid per UTC day: an alive boss is shared; after it falls or
--    expires, the next one spawns the following day. Returns NULL when resting.
CREATE OR REPLACE FUNCTION public.spawn_world_boss(p_name text, p_max_hp integer, p_template_id text, p_xp_reward integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE boss public.world_bosses%ROWTYPE;
  day_start timestamptz := (((now() AT TIME ZONE 'UTC')::date)::timestamp AT TIME ZONE 'UTC');
BEGIN
  IF p_name IS NULL OR length(p_name) NOT BETWEEN 1 AND 120 OR p_max_hp IS NULL OR p_max_hp NOT BETWEEN 1 AND 1000000
     OR p_xp_reward IS NULL OR p_xp_reward NOT BETWEEN 0 AND 10000 THEN
    RAISE EXCEPTION 'Invalid boss template' USING ERRCODE = '22023';
  END IF;
  -- Serialize creation so concurrent visitors share one active raid.
  PERFORM pg_advisory_xact_lock(1199940021);
  SELECT * INTO boss FROM public.world_bosses WHERE current_hp > 0 AND expires_at > now() ORDER BY created_at DESC LIMIT 1;
  IF FOUND THEN RETURN to_jsonb(boss); END IF;
  IF EXISTS (SELECT 1 FROM public.world_bosses WHERE created_at >= day_start) THEN RETURN NULL; END IF;
  INSERT INTO public.world_bosses (name, max_hp, current_hp, xp_reward, template_id, expires_at)
    VALUES (p_name, p_max_hp, p_max_hp, p_xp_reward, p_template_id, now() + interval '24 hours') RETURNING * INTO boss;
  RETURN to_jsonb(boss);
END;
$$;
REVOKE ALL ON FUNCTION public.spawn_world_boss(text, integer, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spawn_world_boss(text, integer, text, integer) TO service_role;

-- 5. Every raider with recorded damage claims once after the kill. XP goes
--    through apply_hunter_xp so the receipt matches every other reward path.
CREATE OR REPLACE FUNCTION public.claim_boss_reward(p_user_id uuid, p_boss_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  boss public.world_bosses%ROWTYPE;
  participation public.boss_participation%ROWTYPE;
  hunter public.users%ROWTYPE;
  chapters integer; reward integer; xp_result jsonb;
BEGIN
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO boss FROM public.world_bosses WHERE id = p_boss_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Boss not found' USING ERRCODE = 'P0002'; END IF;
  IF boss.current_hp > 0 THEN RAISE EXCEPTION 'Boss has not been defeated' USING ERRCODE = '22023'; END IF;
  SELECT * INTO participation FROM public.boss_participation WHERE boss_id = p_boss_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR participation.damage_dealt <= 0 THEN RAISE EXCEPTION 'No recorded contribution to this raid' USING ERRCODE = '22023'; END IF;
  IF participation.claimed_at IS NOT NULL THEN
    RETURN public.apply_hunter_xp(p_user_id, 0) || jsonb_build_object('success', true, 'alreadyClaimed', true,
      'xpEarned', 0, 'damageDealt', participation.damage_dealt, 'extraction_tokens', COALESCE(hunter.extraction_tokens, 0),
      'chapters_unlocked', COALESCE(hunter.chapters_unlocked, 1), 'chapter_newly_unlocked', false);
  END IF;
  reward := GREATEST(0, LEAST(boss.xp_reward, 10000));
  xp_result := public.apply_hunter_xp(p_user_id, reward);
  chapters := LEAST(COALESCE(hunter.chapters_unlocked, 1) + 1, 4);
  UPDATE public.users SET extraction_tokens = COALESCE(extraction_tokens, 0) + 1, chapters_unlocked = chapters WHERE id = p_user_id;
  UPDATE public.boss_participation SET claimed_at = now() WHERE boss_id = p_boss_id AND user_id = p_user_id;
  RETURN xp_result || jsonb_build_object('success', true, 'alreadyClaimed', false, 'xpEarned', reward,
    'damageDealt', participation.damage_dealt, 'extraction_tokens', COALESCE(hunter.extraction_tokens, 0) + 1,
    'chapters_unlocked', chapters, 'chapter_newly_unlocked', chapters > COALESCE(hunter.chapters_unlocked, 1));
END;
$$;
REVOKE ALL ON FUNCTION public.claim_boss_reward(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_boss_reward(uuid, uuid) TO service_role;


-- Source: migrations/20261202000005_atomic_shadow_extraction.sql
-- Shadow extraction runs in one transaction with the hunter row locked:
-- a token is spent only when one exists, the target is drawn from shadows the
-- hunter does not own yet, and each client request ID resolves exactly once.
-- Weights and success rates mirror src/lib/game/shadowSystem.ts.

CREATE TABLE IF NOT EXISTS public.shadow_extraction_claims (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, request_id)
);
ALTER TABLE public.shadow_extraction_claims ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Hunters can read own extraction claims" ON public.shadow_extraction_claims;
CREATE POLICY "Hunters can read own extraction claims" ON public.shadow_extraction_claims FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.shadow_extraction_claims FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.user_shadows FROM anon, authenticated;

-- Relative draw weight of each shadow rank for each hunter rank.
CREATE TABLE IF NOT EXISTS public.shadow_extraction_weights (
  hunter_rank text NOT NULL, shadow_rank text NOT NULL,
  weight integer NOT NULL CHECK (weight > 0 AND weight <= 100),
  PRIMARY KEY (hunter_rank, shadow_rank)
);
INSERT INTO public.shadow_extraction_weights (hunter_rank, shadow_rank, weight) VALUES
  ('E','E',40),('E','D',30),('E','C',15),('E','B',10),('E','A',3),('E','S',2),
  ('D','E',30),('D','D',25),('D','C',20),('D','B',15),('D','A',7),('D','S',3),
  ('C','E',20),('C','D',15),('C','C',25),('C','B',20),('C','A',13),('C','S',7),
  ('B','E',10),('B','D',10),('B','C',23),('B','B',22),('B','A',22),('B','S',13),
  ('A','E',5),('A','D',5),('A','C',15),('A','B',20),('A','A',33),('A','S',22),
  ('S','E',10),('S','D',10),('S','C',17),('S','B',16),('S','A',24),('S','S',23)
ON CONFLICT (hunter_rank, shadow_rank) DO UPDATE SET weight = EXCLUDED.weight;
ALTER TABLE public.shadow_extraction_weights ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read extraction weights" ON public.shadow_extraction_weights;
CREATE POLICY "Anyone can read extraction weights" ON public.shadow_extraction_weights FOR SELECT USING (true);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.shadow_extraction_weights FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.extract_shadow(p_user_id uuid, p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  hunter public.users%ROWTYPE; previous jsonb; target public.shadows%ROWTYPE;
  total_weight integer; roll integer; pool_rank text; succeeded boolean; tokens integer; result jsonb;
BEGIN
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'Invalid extraction request' USING ERRCODE = '22023'; END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT c.result INTO previous FROM public.shadow_extraction_claims c WHERE c.user_id = p_user_id AND c.request_id = p_request_id;
  IF FOUND THEN RETURN previous || jsonb_build_object('alreadyProcessed', true); END IF;
  tokens := COALESCE(hunter.extraction_tokens, 0);
  pool_rank := CASE WHEN hunter.hunter_rank::text IN ('E','D','C','B','A','S') THEN hunter.hunter_rank::text ELSE 'S' END;

  SELECT COALESCE(sum(w.weight), 0) INTO total_weight FROM public.shadows s
    JOIN public.shadow_extraction_weights w ON w.hunter_rank = pool_rank AND w.shadow_rank = s.rank::text
    WHERE COALESCE(s.is_active, true)
      AND NOT EXISTS (SELECT 1 FROM public.user_shadows us WHERE us.user_id = p_user_id AND us.shadow_id = s.id);

  IF total_weight = 0 THEN
    -- Nothing left to extract: the attempt is refused and the token is kept.
    result := jsonb_build_object('success', false, 'complete', true, 'shadow', NULL, 'extraction_tokens', tokens);
  ELSIF tokens < 1 THEN
    RAISE EXCEPTION 'No extraction tokens' USING ERRCODE = '22023';
  ELSE
    roll := floor(random() * total_weight)::integer;
    SELECT s.* INTO target FROM (
      SELECT s2.id, sum(w.weight) OVER (ORDER BY s2.id) AS upper_bound FROM public.shadows s2
        JOIN public.shadow_extraction_weights w ON w.hunter_rank = pool_rank AND w.shadow_rank = s2.rank::text
        WHERE COALESCE(s2.is_active, true)
          AND NOT EXISTS (SELECT 1 FROM public.user_shadows us WHERE us.user_id = p_user_id AND us.shadow_id = s2.id)
    ) ranked JOIN public.shadows s ON s.id = ranked.id
    WHERE ranked.upper_bound > roll ORDER BY ranked.upper_bound LIMIT 1;
    succeeded := random() < CASE target.rank::text WHEN 'E' THEN 0.9 WHEN 'D' THEN 0.8 WHEN 'C' THEN 0.7
      WHEN 'B' THEN 0.5 WHEN 'A' THEN 0.3 WHEN 'S' THEN 0.15 ELSE 0.5 END;
    tokens := tokens - 1;
    UPDATE public.users SET extraction_tokens = tokens WHERE id = p_user_id;
    IF succeeded THEN
      INSERT INTO public.user_shadows (user_id, shadow_id, level, extracted_from) VALUES (p_user_id, target.id, 1, 'ARISE');
    END IF;
    result := jsonb_build_object('success', succeeded, 'complete', false, 'extraction_tokens', tokens,
      'shadow', CASE WHEN succeeded THEN jsonb_build_object('id', target.id, 'name', target.name, 'rank', target.rank, 'image', target.emoji) END);
  END IF;
  INSERT INTO public.shadow_extraction_claims (user_id, request_id, result) VALUES (p_user_id, p_request_id, result);
  RETURN result || jsonb_build_object('alreadyProcessed', false);
END;
$$;
REVOKE ALL ON FUNCTION public.extract_shadow(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.extract_shadow(uuid, uuid) TO service_role;


-- Source: migrations/20261202000006_atomic_arena_battles.sql
-- An arena battle is saved, rated and rewarded in one transaction. The route
-- rolls the outcome server-side; this function enforces the rank-D gate on the
-- locked hunter row, replays a request ID to its saved result, limits battles
-- per UTC day, computes ELO from the locked rating and commits XP through
-- apply_hunter_xp. XP per opponent rank mirrors src/lib/game/battleEngine.ts.

ALTER TABLE public.arena_battles ADD COLUMN IF NOT EXISTS request_id uuid;
ALTER TABLE public.arena_battles ADD COLUMN IF NOT EXISTS rating_after integer;
CREATE UNIQUE INDEX IF NOT EXISTS arena_battles_user_request_key ON public.arena_battles (user_id, request_id);
CREATE INDEX IF NOT EXISTS arena_battles_user_created_idx ON public.arena_battles (user_id, created_at);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.arena_battles FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_arena_battle(
  p_user_id uuid, p_request_id uuid, p_exercise text, p_reps integer,
  p_opponent_name text, p_opponent_rank text, p_opponent_rating integer, p_outcome text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  daily_battle_limit constant integer := 10;
  elo_k constant integer := 32;
  day_start timestamp := (now() AT TIME ZONE 'UTC')::date;
  hunter public.users%ROWTYPE; stats public.user_stats%ROWTYPE; saved public.arena_battles%ROWTYPE;
  my_rating integer; expected numeric; actual numeric; rating_change integer; new_rating integer;
  xp integer; xp_result jsonb;
BEGIN
  IF p_request_id IS NULL OR p_exercise IS NULL OR p_exercise NOT IN ('PUSH-UPS', 'SQUATS', 'SIT-UPS', 'PLANKS')
     OR p_reps IS NULL OR p_reps < 0 OR p_reps > 1000
     OR p_opponent_rank IS NULL OR p_opponent_rank NOT IN ('D', 'C', 'B', 'A', 'S')
     OR p_opponent_rating IS NULL OR p_opponent_rating NOT BETWEEN 0 AND 5000
     OR p_outcome IS NULL OR p_outcome NOT IN ('WIN', 'LOSS', 'DRAW')
     OR p_opponent_name IS NULL OR length(p_opponent_name) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Invalid arena battle' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO saved FROM public.arena_battles WHERE user_id = p_user_id AND request_id = p_request_id;
  IF FOUND THEN
    IF saved.exercise IS DISTINCT FROM p_exercise OR saved.reps_submitted IS DISTINCT FROM p_reps THEN
      RAISE EXCEPTION 'Battle request conflicts with an earlier battle' USING ERRCODE = '22023';
    END IF;
    RETURN public.apply_hunter_xp(p_user_id, 0) || jsonb_build_object('alreadyRecorded', true,
      'outcome', saved.outcome, 'xpChange', saved.xp_change, 'ratingChange', saved.rating_change,
      'newRating', saved.rating_after, 'opponentName', saved.opponent_name, 'opponentRank', saved.opponent_rank);
  END IF;

  IF hunter.hunter_rank::text = 'E' THEN
    RAISE EXCEPTION 'Arena requires Rank D' USING ERRCODE = '42501';
  END IF;
  IF (SELECT count(*) FROM public.arena_battles WHERE user_id = p_user_id AND created_at >= day_start) >= daily_battle_limit THEN
    RAISE EXCEPTION 'Daily arena limit reached' USING ERRCODE = '54000';
  END IF;

  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  my_rating := COALESCE(stats.pvp_rating, 1000);
  expected := 1 / (1 + power(10::numeric, (p_opponent_rating - my_rating) / 400.0));
  actual := CASE p_outcome WHEN 'WIN' THEN 1 WHEN 'LOSS' THEN 0 ELSE 0.5 END;
  rating_change := round(elo_k * (actual - expected))::integer;
  new_rating := GREATEST(0, my_rating + rating_change);
  xp := CASE p_outcome WHEN 'LOSS' THEN 0
    WHEN 'WIN' THEN CASE p_opponent_rank WHEN 'D' THEN 150 WHEN 'C' THEN 250 WHEN 'B' THEN 400 WHEN 'A' THEN 600 ELSE 1000 END
    ELSE CASE p_opponent_rank WHEN 'D' THEN 38 WHEN 'C' THEN 63 WHEN 'B' THEN 100 WHEN 'A' THEN 150 ELSE 250 END END;

  UPDATE public.user_stats SET pvp_rating = new_rating,
    pvp_wins = COALESCE(pvp_wins, 0) + CASE WHEN p_outcome = 'WIN' THEN 1 ELSE 0 END,
    pvp_losses = COALESCE(pvp_losses, 0) + CASE WHEN p_outcome = 'LOSS' THEN 1 ELSE 0 END
    WHERE user_id = p_user_id;
  xp_result := public.apply_hunter_xp(p_user_id, xp);
  INSERT INTO public.arena_battles (user_id, request_id, opponent_name, opponent_rank, exercise, outcome,
    xp_change, rating_change, reps_submitted, rating_after)
  VALUES (p_user_id, p_request_id, p_opponent_name, p_opponent_rank, p_exercise, p_outcome,
    xp, rating_change, p_reps, new_rating);
  RETURN xp_result || jsonb_build_object('alreadyRecorded', false,
    'outcome', p_outcome, 'xpChange', xp, 'ratingChange', rating_change, 'newRating', new_rating,
    'opponentName', p_opponent_name, 'opponentRank', p_opponent_rank,
    'pvpWins', COALESCE(stats.pvp_wins, 0) + CASE WHEN p_outcome = 'WIN' THEN 1 ELSE 0 END,
    'pvpLosses', COALESCE(stats.pvp_losses, 0) + CASE WHEN p_outcome = 'LOSS' THEN 1 ELSE 0 END);
END;
$$;
REVOKE ALL ON FUNCTION public.record_arena_battle(uuid, uuid, text, integer, text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_arena_battle(uuid, uuid, text, integer, text, text, integer, text) TO service_role;


-- Source: migrations/20261202000007_exercise_visual_unlock.sql
-- Exercise guides and visuals accept only allowlisted workout exercises.
-- Mana for a visual unlock is checked and spent with the hunter row locked,
-- so two concurrent unlocks cannot both spend the last point.

-- 1. Drop shared guide cache rows written for IDs outside the allowlist.
DELETE FROM public.exercise_guides g WHERE NOT EXISTS (SELECT 1 FROM public.workout_exercises e WHERE e.id = g.exercise_id);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.exercise_guides, public.user_exercise_images FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.unlock_exercise_visual(p_user_id uuid, p_exercise_id text, p_image_url text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  mana_cost constant integer := 1;
  hunter public.users%ROWTYPE; stats public.user_stats%ROWTYPE; existing text; available integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.workout_exercises WHERE id = p_exercise_id) THEN
    RAISE EXCEPTION 'Unknown exercise' USING ERRCODE = '22023';
  END IF;
  IF p_image_url IS NULL OR p_image_url !~ '^https://' OR length(p_image_url) > 2048 THEN
    RAISE EXCEPTION 'Invalid image URL' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  available := stats.intelligence * hunter.level - COALESCE(stats.mana_spent, 0);

  SELECT image_url INTO existing FROM public.user_exercise_images WHERE user_id = p_user_id AND exercise_id = p_exercise_id;
  IF FOUND THEN
    RETURN jsonb_build_object('success', true, 'alreadyUnlocked', true, 'imageUrl', existing, 'manaRemaining', GREATEST(0, available));
  END IF;
  IF available < mana_cost THEN
    RETURN jsonb_build_object('success', false, 'reason', 'INSUFFICIENT_MANA', 'available', GREATEST(0, available));
  END IF;
  UPDATE public.user_stats SET mana_spent = COALESCE(mana_spent, 0) + mana_cost WHERE user_id = p_user_id;
  INSERT INTO public.user_exercise_images (user_id, exercise_id, image_url) VALUES (p_user_id, p_exercise_id, p_image_url);
  RETURN jsonb_build_object('success', true, 'alreadyUnlocked', false, 'imageUrl', p_image_url, 'manaRemaining', available - mana_cost);
END;
$$;
REVOKE ALL ON FUNCTION public.unlock_exercise_visual(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_exercise_visual(uuid, text, text) TO service_role;


-- Source: migrations/20261202000008_neutralize_legacy_writes.sql
-- Rows written while browser clients could still edit the database survive the
-- lockdown. This neutralizes the ones the server would otherwise trust.
-- On an existing project run supabase/audit/pre_deploy_audit.sql first: this
-- migration overwrites tampered canonical rows and deletes quest rows.
-- Apply once, inside the same maintenance window as 20261202000000..000007.

-- 1. Daily quests. Quest JSON was client-writable, so future-dated rows and any
--    uncleared row for today are removed (the server regenerates today's).
--    Every surviving row is marked as already rewarded: neither a past row nor
--    a planted "all cleared" flag can ever be settled again.
DELETE FROM public.daily_quests
WHERE quest_date > (now() AT TIME ZONE 'UTC')::date
   OR (quest_date = (now() AT TIME ZONE 'UTC')::date AND NOT COALESCE(all_completed, false));
UPDATE public.daily_quests SET bonus_xp_claimed = true WHERE NOT COALESCE(bonus_xp_claimed, false);

-- 2. Starter catalog: re-assert the canonical rows by fixed UUID. The item and
--    shadow tables were client-writable, so a matching name proves nothing.
--    Unknown rows are never deleted here; the audit lists them for review.
INSERT INTO public.items (id, name, item_type, rarity, description, effects, image_url, emoji, is_tradeable, is_active)
VALUES
  ('b1a2c3d4-0001-4000-8000-000000000001', 'Hunter''s Badge',     'EQUIPMENT',       'COMMON',   'Proof of awakening. +5 STR',  '{"strength": 5}',                NULL, '🏅', false, true),
  ('b1a2c3d4-0002-4000-8000-000000000002', 'Mana Stone (Small)', 'CONSUMABLE',      'COMMON',   'Restores 20 MP on use',       '{"mp": 20}',                     NULL, '💎', false, true),
  ('b1a2c3d4-0003-4000-8000-000000000003', 'Health Potion',      'CONSUMABLE',      'COMMON',   'Restores 50 HP on use',       '{"hp": 50}',                     NULL, '🧪', false, true),
  ('b1a2c3d4-0004-4000-8000-000000000004', 'Iron Dagger',        'EQUIPMENT',       'UNCOMMON', 'Starting weapon. +10 STR',    '{"strength": 10, "agility": 5}', NULL, '🗡️', false, true),
  ('b1a2c3d4-0005-4000-8000-000000000005', 'Shadow Essence',     'SHADOW_FRAGMENT', 'RARE',     'Crystallized shadow energy.', '{"shadow_extract": 1}',          NULL, '🌑', false, true)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, item_type = EXCLUDED.item_type, rarity = EXCLUDED.rarity,
  description = EXCLUDED.description, effects = EXCLUDED.effects, image_url = EXCLUDED.image_url,
  emoji = EXCLUDED.emoji, is_tradeable = EXCLUDED.is_tradeable, is_active = EXCLUDED.is_active;

-- 3. Move holdings of same-named catalog rows (old browser seeds or planted
--    lookalikes) onto the canonical UUID. One holding per starter item survives:
--    the canonical one if present, otherwise the oldest. It keeps its own
--    quantity and stays equipped if any of the merged rows was.
WITH ranked AS (
  SELECT ui.id, canonical.id AS canonical_id,
    row_number() OVER (PARTITION BY ui.user_id, canonical.id ORDER BY (ui.item_id = canonical.id) DESC, ui.acquired_at, ui.id) AS position,
    bool_or(COALESCE(ui.equipped, false)) OVER (PARTITION BY ui.user_id, canonical.id) AS any_equipped
  FROM public.user_inventory ui
  JOIN public.items held ON held.id = ui.item_id
  JOIN public.items canonical ON canonical.name = held.name AND canonical.id IN (
    'b1a2c3d4-0001-4000-8000-000000000001', 'b1a2c3d4-0002-4000-8000-000000000002', 'b1a2c3d4-0003-4000-8000-000000000003',
    'b1a2c3d4-0004-4000-8000-000000000004', 'b1a2c3d4-0005-4000-8000-000000000005')
)
UPDATE public.user_inventory ui SET item_id = ranked.canonical_id, equipped = ranked.any_equipped
FROM ranked WHERE ui.id = ranked.id AND ranked.position = 1;
DELETE FROM public.user_inventory ui
USING public.items held, public.items canonical
WHERE held.id = ui.item_id AND canonical.name = held.name AND held.id <> canonical.id
  AND canonical.id IN (
    'b1a2c3d4-0001-4000-8000-000000000001', 'b1a2c3d4-0002-4000-8000-000000000002', 'b1a2c3d4-0003-4000-8000-000000000003',
    'b1a2c3d4-0004-4000-8000-000000000004', 'b1a2c3d4-0005-4000-8000-000000000005')
  AND EXISTS (SELECT 1 FROM public.user_inventory kept WHERE kept.user_id = ui.user_id AND kept.item_id = canonical.id);

-- 4. Starter grants are by fixed UUID from now on.
CREATE OR REPLACE FUNCTION public.grant_starter_items(p_user_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE granted integer;
BEGIN
  INSERT INTO public.user_inventory (user_id, item_id, equipped, quantity)
  SELECT p_user_id, item.id, starter.equipped, starter.quantity
  FROM (VALUES
    ('b1a2c3d4-0001-4000-8000-000000000001'::uuid, true, 1),
    ('b1a2c3d4-0002-4000-8000-000000000002'::uuid, false, 3),
    ('b1a2c3d4-0003-4000-8000-000000000003'::uuid, false, 3),
    ('b1a2c3d4-0004-4000-8000-000000000004'::uuid, false, 1),
    ('b1a2c3d4-0005-4000-8000-000000000005'::uuid, false, 3)
  ) AS starter(item_id, equipped, quantity)
  JOIN public.items item ON item.id = starter.item_id
  ON CONFLICT (user_id, item_id) DO NOTHING;
  GET DIAGNOSTICS granted = ROW_COUNT;
  RETURN granted;
END;
$$;
REVOKE ALL ON FUNCTION public.grant_starter_items(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_starter_items(uuid) TO service_role;
SELECT public.grant_starter_items(id) FROM public.users;

-- 5. Restore the canonical shadows (values of 20260318000000_extraction_tokens).
INSERT INTO public.shadows (id, name, description, rank, shadow_type, base_power, ability, rarity, image_url, animation_url, emoji, is_active)
VALUES
  ('a1b2c3d4-0001-0000-0000-000000000001', 'Igris',          NULL, 'S', 'COMMANDER', 1500, '{"name": "Commander Presence"}', 'LEGENDARY', NULL, NULL, '⚔️', true),
  ('a1b2c3d4-0002-0000-0000-000000000002', 'Beru',           NULL, 'S', 'COMMANDER', 1500, '{"name": "Ant Swarm"}',          'LEGENDARY', NULL, NULL, '🐜', true),
  ('a1b2c3d4-0003-0000-0000-000000000003', 'Tank',           NULL, 'S', 'COMMANDER', 1500, '{"name": "Iron Body"}',          'LEGENDARY', NULL, NULL, '🛡️', true),
  ('a1b2c3d4-0004-0000-0000-000000000004', 'Tusk',           NULL, 'A', 'ELITE',      800, '{"name": "Orc Berserker"}',      'EPIC',      NULL, NULL, '🦷', true),
  ('a1b2c3d4-0005-0000-0000-000000000005', 'Iron',           NULL, 'B', 'KNIGHT',     400, '{"name": "High Defense"}',       'RARE',      NULL, NULL, '⚙️', true),
  ('a1b2c3d4-0006-0000-0000-000000000006', 'Greed',          NULL, 'B', 'KNIGHT',     400, '{"name": "Arcane Drain"}',       'RARE',      NULL, NULL, '💀', true),
  ('a1b2c3d4-0007-0000-0000-000000000007', 'Kaisel',         NULL, 'A', 'ELITE',      800, '{"name": "Dragon Charge"}',      'EPIC',      NULL, NULL, '🐉', true),
  ('a1b2c3d4-0008-0000-0000-000000000008', 'Bellion',        NULL, 'S', 'MONARCH',   1500, '{"name": "Grand Marshal"}',      'LEGENDARY', NULL, NULL, '👁️', true),
  ('a1b2c3d4-0009-0000-0000-000000000009', 'High Orc',       NULL, 'C', 'SOLDIER',    200, '{"name": "Warchief Strike"}',    'UNCOMMON',  NULL, NULL, '🪓', true),
  ('a1b2c3d4-0010-0000-0000-000000000010', 'Fangs',          NULL, 'D', 'SOLDIER',    100, '{"name": "Wolf Instinct"}',      'COMMON',    NULL, NULL, '🐺', true),
  ('a1b2c3d4-0011-0000-0000-000000000011', 'Hobgoblin',      NULL, 'D', 'SOLDIER',    100, '{"name": "Mob Surge"}',          'COMMON',    NULL, NULL, '👺', true),
  ('a1b2c3d4-0012-0000-0000-000000000012', 'Knight Captain', NULL, 'B', 'KNIGHT',     400, '{"name": "Vanguard Rush"}',      'RARE',      NULL, NULL, '🗡️', true),
  ('a1b2c3d4-0013-0000-0000-000000000013', 'Shadow Mage',    NULL, 'B', 'KNIGHT',     400, '{"name": "Arcane Barrage"}',     'RARE',      NULL, NULL, '🔮', true),
  ('a1b2c3d4-0014-0000-0000-000000000014', 'Cerberus',       NULL, 'A', 'ELITE',      800, '{"name": "Triad Guard"}',        'EPIC',      NULL, NULL, '🐾', true),
  ('a1b2c3d4-0015-0000-0000-000000000015', 'Architect',      NULL, 'S', 'MONARCH',   1500, '{"name": "System Override"}',    'LEGENDARY', NULL, NULL, '🏛️', true),
  ('a1b2c3d4-0016-0000-0000-000000000016', 'Shadow Soldier', NULL, 'E', 'SOLDIER',     50, '{"name": "Basic Combat"}',       'COMMON',    NULL, NULL, '👤', true),
  ('a1b2c3d4-0017-0000-0000-000000000017', 'Shadow Knight',  NULL, 'C', 'SOLDIER',    200, '{"name": "Knight Guard"}',       'UNCOMMON',  NULL, NULL, '🛡️', true)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, rank = EXCLUDED.rank,
  shadow_type = EXCLUDED.shadow_type, base_power = EXCLUDED.base_power, ability = EXCLUDED.ability,
  rarity = EXCLUDED.rarity, image_url = EXCLUDED.image_url, animation_url = EXCLUDED.animation_url,
  emoji = EXCLUDED.emoji, is_active = EXCLUDED.is_active;

-- 6. Guild social tables keep client writes, narrowed. A message must carry its
--    author's own ID, and a leader may edit only presentation fields.
DROP POLICY IF EXISTS "Members can post to guild chat" ON public.guild_chat_messages;
CREATE POLICY "Members can post to guild chat" ON public.guild_chat_messages
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid() AND EXISTS (
      SELECT 1 FROM public.guild_members m WHERE m.guild_id = guild_chat_messages.guild_id AND m.user_id = auth.uid())
  );
REVOKE UPDATE ON public.guilds FROM anon, authenticated;
GRANT UPDATE (description, emblem_url, is_recruiting) ON public.guilds TO authenticated;
REVOKE TRUNCATE ON public.guilds, public.guild_members, public.guild_chat_messages FROM anon, authenticated;

-- 7. record_arena_battle counts battles from the start of the UTC day, so the
--    timestamp it relies on must be UTC whatever the session time zone is.
ALTER TABLE public.arena_battles ALTER COLUMN created_at SET DEFAULT (now() AT TIME ZONE 'UTC');


-- Source: migrations/20261202000009_story_chapter_limit.sql
-- Reward N unlocks story chapter N, for N from 1 to 200. This raises the old
-- limit of four in the two reward transactions. Earning rules are unchanged:
-- the first clear of a full daily plan, or one claim per defeated raid.
-- Only function bodies change; no saved row is modified, so rerunning is safe.

CREATE OR REPLACE FUNCTION public.settle_daily_quests(p_user_id uuid, p_daily_id uuid, p_next_quests jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  chapter_limit constant integer := 200;
  hunter public.users%ROWTYPE;
  daily public.daily_quests%ROWTYPE;
  stats public.user_stats%ROWTYPE;
  done boolean;
  reward integer := 0;
  -- 24 = the largest xpMult x class modifier x HARD multiplier questEngine can issue.
  per_quest_cap integer;
  chapters integer;
  unlock boolean := false;
  streak integer;
  xp_result jsonb;
BEGIN
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO daily FROM public.daily_quests WHERE id = p_daily_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Daily quest record not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO stats FROM public.user_stats WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User stats not found' USING ERRCODE = 'P0002'; END IF;
  IF p_next_quests IS NULL OR jsonb_typeof(p_next_quests) <> 'array' THEN
    RAISE EXCEPTION 'Invalid quest list' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) > 0 AND bool_and(COALESCE((value->>'completed')::boolean, false))
    INTO done FROM jsonb_array_elements(p_next_quests);
  chapters := COALESCE(hunter.chapters_unlocked, 1);
  streak := COALESCE(stats.current_streak, 0);

  -- Legacy all_completed rows have already been rewarded by the previous route.
  IF done AND NOT COALESCE(daily.all_completed, false) AND NOT COALESCE(daily.bonus_xp_claimed, false) THEN
    per_quest_cap := 24 * GREATEST(10, hunter.level * 2);
    SELECT COALESCE(sum(LEAST(per_quest_cap, GREATEST(0, floor(
      CASE WHEN jsonb_typeof(value->'xp_reward') = 'number' THEN (value->>'xp_reward')::numeric
           WHEN jsonb_typeof(value->'xp') = 'number' THEN (value->>'xp')::numeric
           ELSE 0 END)))), 0)
      INTO reward FROM jsonb_array_elements(p_next_quests) WITH ORDINALITY WHERE ordinality <= 4;
    reward := LEAST(reward, 100000);
    xp_result := public.apply_hunter_xp(p_user_id, reward);
    unlock := chapters < chapter_limit;
    chapters := LEAST(chapters + 1, chapter_limit);
    UPDATE public.users SET chapters_unlocked = chapters WHERE id = p_user_id;
    streak := CASE WHEN EXISTS (
      SELECT 1 FROM public.daily_quests WHERE user_id = p_user_id
        AND quest_date = daily.quest_date - 1 AND COALESCE(all_completed, false)
    ) THEN GREATEST(streak, 0) + 1 ELSE 1 END;
    UPDATE public.user_stats SET current_streak = streak,
      longest_streak = GREATEST(COALESCE(longest_streak, 0), streak) WHERE user_id = p_user_id;
  ELSE
    xp_result := public.apply_hunter_xp(p_user_id, 0);
  END IF;

  UPDATE public.daily_quests SET quests = p_next_quests, all_completed = done,
    bonus_xp_claimed = COALESCE(bonus_xp_claimed, false) OR done WHERE id = daily.id;
  RETURN jsonb_build_object(
    'quests', p_next_quests, 'allCompleted', done, 'xpEarned', reward,
    'leveledUp', (xp_result->>'newLevel')::integer > hunter.level, 'newLevel', xp_result->'newLevel',
    'newRank', hunter.hunter_rank, 'newXp', xp_result->'newXp', 'statPointsAwarded', xp_result->'statPointsAwarded',
    'chapters_unlocked', chapters, 'chapter_newly_unlocked', unlock,
    'currentStreak', streak, 'penaltyRisk', NOT done
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_boss_reward(p_user_id uuid, p_boss_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  chapter_limit constant integer := 200;
  boss public.world_bosses%ROWTYPE;
  participation public.boss_participation%ROWTYPE;
  hunter public.users%ROWTYPE;
  chapters integer; reward integer; xp_result jsonb;
BEGIN
  SELECT * INTO hunter FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO boss FROM public.world_bosses WHERE id = p_boss_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Boss not found' USING ERRCODE = 'P0002'; END IF;
  IF boss.current_hp > 0 THEN RAISE EXCEPTION 'Boss has not been defeated' USING ERRCODE = '22023'; END IF;
  SELECT * INTO participation FROM public.boss_participation WHERE boss_id = p_boss_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR participation.damage_dealt <= 0 THEN RAISE EXCEPTION 'No recorded contribution to this raid' USING ERRCODE = '22023'; END IF;
  IF participation.claimed_at IS NOT NULL THEN
    RETURN public.apply_hunter_xp(p_user_id, 0) || jsonb_build_object('success', true, 'alreadyClaimed', true,
      'xpEarned', 0, 'damageDealt', participation.damage_dealt, 'extraction_tokens', COALESCE(hunter.extraction_tokens, 0),
      'chapters_unlocked', COALESCE(hunter.chapters_unlocked, 1), 'chapter_newly_unlocked', false);
  END IF;
  reward := GREATEST(0, LEAST(boss.xp_reward, 10000));
  xp_result := public.apply_hunter_xp(p_user_id, reward);
  chapters := LEAST(COALESCE(hunter.chapters_unlocked, 1) + 1, chapter_limit);
  UPDATE public.users SET extraction_tokens = COALESCE(extraction_tokens, 0) + 1, chapters_unlocked = chapters WHERE id = p_user_id;
  UPDATE public.boss_participation SET claimed_at = now() WHERE boss_id = p_boss_id AND user_id = p_user_id;
  RETURN xp_result || jsonb_build_object('success', true, 'alreadyClaimed', false, 'xpEarned', reward,
    'damageDealt', participation.damage_dealt, 'extraction_tokens', COALESCE(hunter.extraction_tokens, 0) + 1,
    'chapters_unlocked', chapters, 'chapter_newly_unlocked', chapters > COALESCE(hunter.chapters_unlocked, 1));
END;
$$;

REVOKE ALL ON FUNCTION public.settle_daily_quests(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_boss_reward(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_daily_quests(uuid, uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_boss_reward(uuid, uuid) TO service_role;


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
