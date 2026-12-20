-- The two partners share Monday-based calendar weeks. Keep the selected local
-- date intact. Use UTC for the shared clock, allowing tomorrow in UTC+ zones.
create index if not exists gymbuddy_logs_match_day_actor
  on public.gymbuddy_session_logs (match_id, session_date desc, logged_by);

create function public.gymbuddy_streak(p_match_id uuid)
returns table (current_streak int, logged_this_week boolean)
language sql stable security invoker set search_path = '' as $$
  with weeks as (
    select distinct date_trunc('week', l.session_date::timestamp)::date as monday
    from public.gymbuddy_session_logs l
    join public.gymbuddy_matches m on m.id = l.match_id
    where l.match_id = p_match_id and auth.uid() in (m.user1_id, m.user2_id)
  ), ranked as (
    select monday, max(monday) over () as latest,
      row_number() over (order by monday desc) - 1 as position
    from weeks
  ), clock as (
    select date_trunc('week', now() at time zone 'UTC')::date as monday
  )
  select count(*) filter (where r.latest - r.monday = 7 * r.position)::int,
    coalesce(bool_or(r.latest >= c.monday), false)
  from ranked r cross join clock c where r.latest >= c.monday - 7;
$$;

create function public.log_gymbuddy_session(p_match_id uuid, p_session_date date, p_notes text)
returns table (session_id uuid, current_streak int, logged_this_week boolean)
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  existing uuid;
  streak int;
  logged boolean;
begin
  -- Serialize both partners and retries, including matches with historical duplicate logs.
  perform 1 from public.gymbuddy_matches m
    where m.id = p_match_id and actor in (m.user1_id, m.user2_id)
    for update;
  if not found then
    raise exception 'Match unavailable' using errcode = '42501';
  end if;
  if p_session_date is null or p_session_date > (now() at time zone 'UTC')::date + 1 then
    raise exception 'Invalid session date' using errcode = '22023';
  end if;

  select l.id into existing from public.gymbuddy_session_logs l
    where l.match_id = p_match_id and l.logged_by = actor and l.session_date = p_session_date
    order by l.created_at, l.id limit 1;
  if existing is null then
    insert into public.gymbuddy_session_logs(match_id, logged_by, session_date, notes)
      values(p_match_id, actor, p_session_date, p_notes) returning id into existing;
  end if;

  select s.current_streak, s.logged_this_week into streak, logged
    from public.gymbuddy_streak(p_match_id) s;
  update public.gymbuddy_matches set shared_streak = streak,
    last_session_logged = (select max(l.created_at) from public.gymbuddy_session_logs l where l.match_id = p_match_id)
    where id = p_match_id;
  return query select existing, streak, logged;
end;
$$;

revoke all on function public.log_gymbuddy_session(uuid,date,text), public.gymbuddy_streak(uuid) from public, anon;
grant execute on function public.log_gymbuddy_session(uuid,date,text), public.gymbuddy_streak(uuid) to authenticated;
-- Only the validated transaction writes session logs and cached streaks.
revoke insert, update, delete on public.gymbuddy_session_logs from public, anon, authenticated;
revoke update on public.gymbuddy_matches from public, anon, authenticated;
