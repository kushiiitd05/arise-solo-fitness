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
