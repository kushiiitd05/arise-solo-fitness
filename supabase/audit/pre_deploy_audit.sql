-- ARISE pre-deploy audit. READ ONLY: a single SELECT that changes nothing.
--
-- Run it on the existing project BEFORE applying 20261202000000..000008 (it
-- needs the 20261130* tables) and save the full result: 20261202000008
-- overwrites tampered canonical rows and deletes quest rows.
--
-- Each row is a lead for manual review, not proof of cheating. Older app
-- versions saved some values without a transaction, so small mismatches can be
-- honest. user_id is set for hunter findings; subject is the item, shadow or
-- quest row concerned.
WITH
today AS (SELECT (now() AT TIME ZONE 'UTC')::date AS day),
canonical_items (id, name, item_type, rarity, effects) AS (VALUES
  ('b1a2c3d4-0001-4000-8000-000000000001'::uuid, 'Hunter''s Badge',     'EQUIPMENT',       'COMMON',   '{"strength": 5}'::jsonb),
  ('b1a2c3d4-0002-4000-8000-000000000002'::uuid, 'Mana Stone (Small)', 'CONSUMABLE',      'COMMON',   '{"mp": 20}'::jsonb),
  ('b1a2c3d4-0003-4000-8000-000000000003'::uuid, 'Health Potion',      'CONSUMABLE',      'COMMON',   '{"hp": 50}'::jsonb),
  ('b1a2c3d4-0004-4000-8000-000000000004'::uuid, 'Iron Dagger',        'EQUIPMENT',       'UNCOMMON', '{"strength": 10, "agility": 5}'::jsonb),
  ('b1a2c3d4-0005-4000-8000-000000000005'::uuid, 'Shadow Essence',     'SHADOW_FRAGMENT', 'RARE',     '{"shadow_extract": 1}'::jsonb)
),
-- base_power differs between the two seeds in this repository; either is accepted.
canonical_shadows (id, name, rank, migration_power, seed_power) AS (VALUES
  ('a1b2c3d4-0001-0000-0000-000000000001'::uuid, 'Igris',          'S', 1500, 110),
  ('a1b2c3d4-0002-0000-0000-000000000002'::uuid, 'Beru',           'S', 1500, 112),
  ('a1b2c3d4-0003-0000-0000-000000000003'::uuid, 'Tank',           'S', 1500, 108),
  ('a1b2c3d4-0004-0000-0000-000000000004'::uuid, 'Tusk',           'A',  800, 106),
  ('a1b2c3d4-0005-0000-0000-000000000005'::uuid, 'Iron',           'B',  400, 105),
  ('a1b2c3d4-0006-0000-0000-000000000006'::uuid, 'Greed',          'B',  400, 107),
  ('a1b2c3d4-0007-0000-0000-000000000007'::uuid, 'Kaisel',         'A',  800, 109),
  ('a1b2c3d4-0008-0000-0000-000000000008'::uuid, 'Bellion',        'S', 1500, 111),
  ('a1b2c3d4-0009-0000-0000-000000000009'::uuid, 'High Orc',       'C',  200, 103),
  ('a1b2c3d4-0010-0000-0000-000000000010'::uuid, 'Fangs',          'D',  100, 102),
  ('a1b2c3d4-0011-0000-0000-000000000011'::uuid, 'Hobgoblin',      'D',  100, 102),
  ('a1b2c3d4-0012-0000-0000-000000000012'::uuid, 'Knight Captain', 'B',  400, 106),
  ('a1b2c3d4-0013-0000-0000-000000000013'::uuid, 'Shadow Mage',    'B',  400, 108),
  ('a1b2c3d4-0014-0000-0000-000000000014'::uuid, 'Cerberus',       'A',  800, 107),
  ('a1b2c3d4-0015-0000-0000-000000000015'::uuid, 'Architect',      'S', 1500, 115),
  ('a1b2c3d4-0016-0000-0000-000000000016'::uuid, 'Shadow Soldier', 'E',   50, 101),
  ('a1b2c3d4-0017-0000-0000-000000000017'::uuid, 'Shadow Knight',  'C',  200, 104)
),
-- Mirrors the gates in public.advance_hunter_rank.
rank_gates (rank, min_level, min_xp) AS (VALUES
  ('D', 10, 5000), ('C', 20, 20000), ('B', 35, 60000), ('A', 50, 150000), ('S', 70, 400000), ('NATIONAL', 90, 1000000)
),
battles AS (
  SELECT user_id, count(*) FILTER (WHERE outcome = 'WIN') AS wins, count(*) FILTER (WHERE outcome = 'LOSS') AS losses,
    GREATEST(0, 1000 + sum(rating_change)) AS rating
  FROM public.arena_battles GROUP BY user_id
),
quest_rows AS (
  SELECT d.id, d.user_id, d.quest_date, d.all_completed, d.bonus_xp_claimed, d.created_at, d.quests, u.level,
    CASE WHEN jsonb_typeof(d.quests) = 'array' THEN d.quests ELSE '[]'::jsonb END AS list
  FROM public.daily_quests d JOIN public.users u ON u.id = d.user_id
),
quest_reasons AS (
  SELECT q.*, array_remove(ARRAY[
    CASE WHEN q.quest_date > t.day THEN 'future_dated' END,
    CASE WHEN q.quest_date <> q.created_at::date THEN 'date_differs_from_creation' END,
    CASE WHEN jsonb_typeof(q.quests) <> 'array' THEN 'quests_not_a_list' END,
    CASE WHEN jsonb_array_length(q.list) > 4 THEN 'more_than_four_quests' END,
    -- 24 x max(10, level x 2) is the largest reward the quest generator can issue.
    CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(q.list) e
      WHERE CASE WHEN jsonb_typeof(e->'xp_reward') = 'number' THEN (e->>'xp_reward')::numeric
                 WHEN jsonb_typeof(e->'xp') = 'number' THEN (e->>'xp')::numeric END
        > 24 * GREATEST(10, q.level::bigint * 2)) THEN 'reward_above_server_maximum' END,
    CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(q.list) e
      WHERE CASE WHEN jsonb_typeof(e->'target') = 'number' THEN (e->>'target')::numeric < 3 ELSE true END) THEN 'trivial_or_missing_target' END,
    CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(q.list) e
      WHERE e->'completed' = 'true'::jsonb
        AND CASE WHEN jsonb_typeof(e->'current') = 'number' AND jsonb_typeof(e->'target') = 'number'
                 THEN (e->>'current')::numeric < (e->>'target')::numeric ELSE true END) THEN 'completed_below_target' END,
    CASE WHEN q.all_completed AND (jsonb_array_length(q.list) = 0
      OR EXISTS (SELECT 1 FROM jsonb_array_elements(q.list) e WHERE e->'completed' IS DISTINCT FROM 'true'::jsonb))
      THEN 'marked_cleared_with_unfinished_quests' END
  ], NULL) AS reasons
  FROM quest_rows q CROSS JOIN today t
),
findings (check_name, user_id, subject, detail) AS (
  SELECT 'stat_attributes_modified', s.user_id, NULL::uuid, jsonb_build_object(
      'strength', s.strength, 'vitality', s.vitality, 'agility', s.agility, 'intelligence', s.intelligence,
      'perception', s.perception, 'sense', s.sense, 'available_stat_points', s.available_stat_points)
    FROM public.user_stats s
    WHERE (s.strength, s.vitality, s.agility, s.intelligence, s.perception, s.sense) IS DISTINCT FROM (10, 10, 10, 10, 10, 10)
  UNION ALL
  SELECT 'negative_mana_spent', s.user_id, NULL, jsonb_build_object('mana_spent', s.mana_spent)
    FROM public.user_stats s WHERE s.mana_spent < 0
  UNION ALL
  -- Every owned shadow cost at least one token, and tokens come only from claimed raids.
  SELECT 'extraction_tokens_exceed_claims', u.id, NULL, jsonb_build_object(
      'extraction_tokens', u.extraction_tokens, 'owned_shadows', owned.total, 'claimed_raids', claimed.total)
    FROM public.users u
    CROSS JOIN LATERAL (SELECT count(*) AS total FROM public.user_shadows us WHERE us.user_id = u.id) owned
    CROSS JOIN LATERAL (SELECT count(*) AS total FROM public.boss_participation p WHERE p.user_id = u.id AND p.claimed_at IS NOT NULL) claimed
    WHERE u.extraction_tokens + owned.total > claimed.total
  UNION ALL
  SELECT 'pvp_record_mismatch', s.user_id, NULL, jsonb_build_object(
      'saved', jsonb_build_object('wins', s.pvp_wins, 'losses', s.pvp_losses, 'rating', s.pvp_rating),
      'from_battles', jsonb_build_object('wins', COALESCE(b.wins, 0), 'losses', COALESCE(b.losses, 0), 'rating', COALESCE(b.rating, 1000)))
    FROM public.user_stats s LEFT JOIN battles b ON b.user_id = s.user_id
    WHERE (COALESCE(s.pvp_wins, 0), COALESCE(s.pvp_losses, 0), COALESCE(s.pvp_rating, 1000))
      IS DISTINCT FROM (COALESCE(b.wins, 0), COALESCE(b.losses, 0), COALESCE(b.rating, 1000))
  UNION ALL
  SELECT 'rank_gate_not_met', u.id, NULL, jsonb_build_object('hunter_rank', u.hunter_rank, 'level', u.level,
      'total_xp_earned', s.total_xp_earned, 'required_level', g.min_level, 'required_xp', g.min_xp)
    FROM public.users u JOIN rank_gates g ON g.rank = u.hunter_rank::text
    LEFT JOIN public.user_stats s ON s.user_id = u.id
    WHERE u.level < g.min_level OR COALESCE(s.total_xp_earned, 0) < g.min_xp
  UNION ALL
  SELECT 'level_not_supported_by_xp', u.id, NULL, jsonb_build_object(
      'level', u.level, 'total_xp_earned', s.total_xp_earned, 'xp_needed_for_level', needed.xp)
    FROM public.users u LEFT JOIN public.user_stats s ON s.user_id = u.id
    CROSS JOIN LATERAL (
      SELECT COALESCE(sum(floor(1000 * power(step::numeric, 1.35))), 0) AS xp
      FROM generate_series(1, LEAST(u.level, 1000) - 1) AS step
    ) needed
    WHERE COALESCE(s.total_xp_earned, 0) < needed.xp
  UNION ALL
  SELECT 'suspicious_quest_row', q.user_id, q.id, jsonb_build_object('quest_date', q.quest_date,
      'all_completed', q.all_completed, 'bonus_xp_claimed', q.bonus_xp_claimed, 'reasons', to_jsonb(q.reasons), 'quests', q.quests)
    FROM quest_reasons q WHERE cardinality(q.reasons) > 0
  UNION ALL
  SELECT 'unknown_item', NULL, i.id, jsonb_build_object('name', i.name, 'item_type', i.item_type, 'effects', i.effects,
      'uses_starter_name', EXISTS (SELECT 1 FROM canonical_items c WHERE c.name = i.name),
      'owners', (SELECT jsonb_agg(jsonb_build_object('user_id', ui.user_id, 'quantity', ui.quantity, 'equipped', ui.equipped))
                 FROM public.user_inventory ui WHERE ui.item_id = i.id))
    FROM public.items i WHERE NOT EXISTS (SELECT 1 FROM canonical_items c WHERE c.id = i.id)
  UNION ALL
  SELECT 'unknown_shadow', NULL, s.id, jsonb_build_object('name', s.name, 'rank', s.rank, 'base_power', s.base_power,
      'is_active', s.is_active, 'owners', (SELECT jsonb_agg(us.user_id) FROM public.user_shadows us WHERE us.shadow_id = s.id))
    FROM public.shadows s WHERE NOT EXISTS (SELECT 1 FROM canonical_shadows c WHERE c.id = s.id)
  UNION ALL
  SELECT 'canonical_item_altered', NULL, i.id, to_jsonb(i)
    FROM public.items i JOIN canonical_items c ON c.id = i.id
    WHERE (i.name::text, i.item_type::text, i.rarity::text, i.effects) IS DISTINCT FROM (c.name, c.item_type, c.rarity, c.effects)
      OR i.is_active IS FALSE
  UNION ALL
  SELECT 'canonical_shadow_altered', NULL, s.id, to_jsonb(s)
    FROM public.shadows s JOIN canonical_shadows c ON c.id = s.id
    WHERE s.name <> c.name OR s.rank::text <> c.rank OR s.is_active IS FALSE
      OR (s.base_power IS DISTINCT FROM c.migration_power AND s.base_power IS DISTINCT FROM c.seed_power)
  UNION ALL
  SELECT 'canonical_shadow_missing', NULL, c.id, jsonb_build_object('name', c.name)
    FROM canonical_shadows c WHERE NOT EXISTS (SELECT 1 FROM public.shadows s WHERE s.id = c.id)
  UNION ALL
  -- Starter quantities are the most any server path has ever granted.
  SELECT 'starter_quantity_above_grant', ui.user_id, i.id, jsonb_build_object('name', i.name, 'quantity', ui.quantity)
    FROM public.user_inventory ui JOIN public.items i ON i.id = ui.item_id
    JOIN canonical_items c ON c.name = i.name
    WHERE ui.quantity > CASE WHEN c.name IN ('Hunter''s Badge', 'Iron Dagger') THEN 1 ELSE 3 END
)
SELECT check_name, user_id, subject, detail FROM findings ORDER BY check_name, user_id, subject;
