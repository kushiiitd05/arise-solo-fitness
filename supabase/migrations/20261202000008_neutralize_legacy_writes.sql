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
