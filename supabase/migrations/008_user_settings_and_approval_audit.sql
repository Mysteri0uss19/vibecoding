-- Let each account edit only its display name; reviewer/admin capabilities stay protected.
alter table public.profiles add column if not exists display_name text;
alter table public.profiles drop constraint if exists profiles_display_name_length;
alter table public.profiles add constraint profiles_display_name_length
  check (display_name is null or (char_length(btrim(display_name)) between 1 and 80));

revoke update on table public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

create policy "Users can update their own display name; admins can update profiles"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

create or replace function public.set_reviewer_access(target_user_id uuid, enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'admin access required';
  end if;
  update public.profiles
    set role = case when enabled then 'staff' else 'user' end,
        can_review_jobs = enabled,
        updated_at = now()
    where id = target_user_id and role <> 'admin';
  return found;
end;
$$;
revoke all on function public.set_reviewer_access(uuid, boolean) from public, anon;
grant execute on function public.set_reviewer_access(uuid, boolean) to authenticated;

alter table public.job_postings
  add column if not exists approved_by uuid references public.profiles(id) on delete set null,
  add column if not exists approved_by_name text;

create or replace function public.approve_job_posting(target_job_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_name text;
begin
  if not (select public.is_job_reviewer()) then
    raise exception 'reviewer access required';
  end if;
  select coalesce(nullif(btrim(display_name), ''), nullif(split_part(email, '@', 1), ''), 'เจ้าหน้าที่')
    into current_name
    from public.profiles
    where id = (select auth.uid());
  update public.job_postings
    set status = 'approved',
        approved_at = now(),
        approved_by = (select auth.uid()),
        approved_by_name = current_name,
        reject_reason = null,
        updated_at = now()
    where id = target_job_id and status = 'pending';
  return found;
end;
$$;
revoke all on function public.approve_job_posting(uuid) from public, anon;
grant execute on function public.approve_job_posting(uuid) to authenticated;
