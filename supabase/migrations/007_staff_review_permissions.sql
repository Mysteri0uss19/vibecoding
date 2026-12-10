-- Add a review staff role and a single explicit capability for reviewing jobs.
alter table public.profiles
  add column email text,
  add column can_review_jobs boolean not null default false;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('user', 'staff', 'admin'));

insert into public.profiles (id, role, email)
select id, 'user', email from auth.users
on conflict (id) do update set email = excluded.email;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, email)
  values (new.id, 'user', new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_updated_profile_email on auth.users;
create trigger on_auth_user_updated_profile_email
  after update of email on auth.users
  for each row execute function public.create_profile_for_new_user();

create or replace function public.is_job_reviewer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid())
      and (role = 'admin' or (role = 'staff' and can_review_jobs))
  );
$$;

revoke all on function public.is_job_reviewer() from public, anon;
grant execute on function public.is_job_reviewer() to authenticated;

create policy "Review staff can read pending jobs"
  on public.job_postings for select to authenticated
  using (status = 'pending' and (select public.is_job_reviewer()));

create policy "Review staff can update pending jobs"
  on public.job_postings for update to authenticated
  using (status = 'pending' and (select public.is_job_reviewer()))
  with check ((select public.is_job_reviewer()));

-- Do not let reviewers change ownership or replace the original image through
-- direct PostgREST calls. All other editable job fields remain policy checked.
revoke update on table public.job_postings from authenticated;
grant update (
  source_type, source_detail, source_url, position, employer, description,
  locations, salary_type, salary_min, salary_max, salary_unit, education,
  min_age, max_age, work_type, contact, deadline, needs_review, status,
  reject_reason, approved_at, updated_at
) on table public.job_postings to authenticated;
