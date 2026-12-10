create table if not exists public.extract_rate_limits (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

alter table public.extract_rate_limits enable row level security;
revoke all on public.extract_rate_limits from anon, authenticated;

create or replace function public.consume_extract_rate_limit()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  current_count integer;
begin
  if current_user_id is null then
    return false;
  end if;

  insert into public.extract_rate_limits (user_id, window_started_at, request_count)
  values (current_user_id, statement_timestamp(), 1)
  on conflict (user_id) do update
  set
    window_started_at = case
      when public.extract_rate_limits.window_started_at <= statement_timestamp() - interval '1 minute'
        then statement_timestamp()
      else public.extract_rate_limits.window_started_at
    end,
    request_count = case
      when public.extract_rate_limits.window_started_at <= statement_timestamp() - interval '1 minute'
        then 1
      else public.extract_rate_limits.request_count + 1
    end
  returning request_count into current_count;

  return current_count <= 5;
end;
$$;

revoke all on function public.consume_extract_rate_limit() from public, anon;
grant execute on function public.consume_extract_rate_limit() to authenticated;
