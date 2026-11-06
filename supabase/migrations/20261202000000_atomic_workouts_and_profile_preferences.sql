-- One transaction for a completed workout, including retries after a lost response.
CREATE FUNCTION public.save_completed_workout(
  p_session_id uuid,
  p_profile_id uuid,
  p_name text,
  p_started_at timestamptz,
  p_exercises jsonb
)
RETURNS TABLE (session_id uuid, exercise_count integer, set_count integer)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  exercise record;
  new_log_id uuid;
BEGIN
  IF jsonb_typeof(p_exercises) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Workout exercises must be an array.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_profile_id AND auth_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Your workout profile is unavailable.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.workout_sessions (id, user_id, name, started_at, ended_at, status)
  VALUES (p_session_id, p_profile_id, p_name, p_started_at, now(), 'completed')
  ON CONFLICT (id) DO NOTHING;

  IF FOUND THEN
    FOR exercise IN
      SELECT value, ordinality FROM jsonb_array_elements(p_exercises) WITH ORDINALITY
    LOOP
      INSERT INTO public.workout_logs (session_id, exercise_name, exercise_id, order_index)
      VALUES (p_session_id, exercise.value->>'exercise_name', exercise.value->>'exercise_id', exercise.ordinality - 1)
      RETURNING id INTO new_log_id;

      INSERT INTO public.workout_sets (log_id, set_number, weight, reps, completed)
      SELECT new_log_id, s.set_number, s.weight, s.reps, true
      FROM jsonb_to_recordset(exercise.value->'sets') AS s(set_number integer, weight real, reps integer);
    END LOOP;
  END IF;

  -- Always return the persisted result, including when replaying a successful request.
  RETURN QUERY
  SELECT ws.id, count(DISTINCT wl.id)::integer, count(wset.id)::integer
  FROM public.workout_sessions ws
  LEFT JOIN public.workout_logs wl ON wl.session_id = ws.id
  LEFT JOIN public.workout_sets wset ON wset.log_id = wl.id
  WHERE ws.id = p_session_id AND ws.user_id = p_profile_id
  GROUP BY ws.id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_completed_workout(uuid, uuid, text, timestamptz, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_completed_workout(uuid, uuid, text, timestamptz, jsonb) TO authenticated;

-- Merge independent preference edits in the database so they cannot overwrite one another.
CREATE FUNCTION public.merge_my_profile_preferences(p_auth_user_id uuid, p_patch jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF jsonb_typeof(p_patch) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Profile preferences must be an object.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles
  SET preferences = coalesce(preferences, '{}'::jsonb) || p_patch
  WHERE auth_user_id = auth.uid() AND auth_user_id = p_auth_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Your profile preferences are unavailable.' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.merge_my_profile_preferences(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_my_profile_preferences(uuid, jsonb) TO authenticated;
