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
