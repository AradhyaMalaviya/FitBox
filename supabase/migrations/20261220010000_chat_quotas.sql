-- Edge instances share one counter per caller and assistant. No conversation data.
create table public.chat_request_windows (
  assistant text not null,
  subject text not null,
  started_at timestamptz not null,
  requests int not null,
  primary key (assistant, subject)
);
alter table public.chat_request_windows enable row level security;
revoke all on public.chat_request_windows from public, anon, authenticated;
create index chat_window_expiry on public.chat_request_windows(started_at);

create function public.consume_chat_request(p_assistant text, p_subject text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  stamp timestamptz := clock_timestamp();
  accepted boolean;
begin
  if p_assistant not in ('fitness-chat', 'project-assistant') or
     p_subject !~ '^(member|guest):[0-9a-f]{64}$' then
    raise exception 'Invalid chat quota';
  end if;
  insert into public.chat_request_windows as w (assistant, subject, started_at, requests)
    values (p_assistant, p_subject, stamp, 1)
  on conflict (assistant, subject) do update set
    requests = case when w.started_at <= stamp - interval '1 minute' then 1 else w.requests + 1 end,
    started_at = case when w.started_at <= stamp - interval '1 minute' then stamp else w.started_at end
  where w.requests < 15 or w.started_at <= stamp - interval '1 minute'
  returning true into accepted;

  if random() < 0.02 then
    delete from public.chat_request_windows where started_at < stamp - interval '1 day';
  end if;
  return coalesce(accepted, false);
end;
$$;
revoke all on function public.consume_chat_request(text,text) from public, anon, authenticated;
grant execute on function public.consume_chat_request(text,text) to service_role;
