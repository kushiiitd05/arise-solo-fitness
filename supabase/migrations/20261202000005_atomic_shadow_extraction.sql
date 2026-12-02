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
