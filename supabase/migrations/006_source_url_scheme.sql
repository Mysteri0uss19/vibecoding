-- Source URLs are rendered as links on public job details. Keep new and changed
-- values on safe web schemes; existing rows remain untouched until inspected.
alter table public.job_postings
  add constraint job_postings_source_url_web_scheme
  check (source_url is null or source_url ~* '^https?://[^[:space:]]+$')
  not valid;

-- The helper is used by authenticated RLS policies; it does not need to be
-- callable by anonymous visitors.
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
