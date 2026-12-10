create extension if not exists pg_trgm with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.job_postings (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'hidden')),
  uploaded_by uuid not null references auth.users (id) on delete restrict,
  position text not null,
  employer text,
  description text,
  locations text[] not null default '{}',
  salary_type text not null default 'undisclosed'
    check (salary_type in ('range', 'negotiable', 'undisclosed')),
  salary_min numeric(12, 2),
  salary_max numeric(12, 2),
  education text,
  min_age integer,
  max_age integer,
  work_type text,
  phone text,
  line_id text,
  application_deadline date,
  source_type text check (source_type in ('government', 'facebook_page', 'line_group', 'company_website', 'notice', 'other')),
  source_name text,
  source_url text,
  image_path text not null,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  constraint job_postings_salary_range check (
    (salary_type = 'range' and salary_min is not null and salary_max is not null and salary_min <= salary_max)
    or (salary_type <> 'range' and salary_min is null and salary_max is null)
  ),
  constraint job_postings_age_range check (
    (min_age is null or min_age >= 0) and (max_age is null or max_age >= 0)
    and (min_age is null or max_age is null or min_age <= max_age)
  )
);

create or replace function public.locations_to_text(input_locations text[])
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select pg_catalog.array_to_string(input_locations, ' ');
$$;

create index job_postings_position_trgm_idx on public.job_postings using gin (position gin_trgm_ops);
create index job_postings_locations_trgm_idx on public.job_postings using gin (public.locations_to_text(locations) gin_trgm_ops);
create index job_postings_employer_trgm_idx on public.job_postings using gin (employer gin_trgm_ops);
create index job_postings_status_created_idx on public.job_postings (status, created_at desc);
create index job_postings_uploaded_by_idx on public.job_postings (uploaded_by);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.job_postings enable row level security;

create policy "Users can read their own profile; admins can read all"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "Admins can update profiles"
  on public.profiles for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Anyone can read approved jobs"
  on public.job_postings for select to anon, authenticated
  using (status = 'approved');

create policy "Users can read their own jobs"
  on public.job_postings for select to authenticated
  using (uploaded_by = (select auth.uid()));

create policy "Admins can read all jobs"
  on public.job_postings for select to authenticated
  using ((select public.is_admin()));

create policy "Authenticated users can add pending jobs for themselves"
  on public.job_postings for insert to authenticated
  with check (status = 'pending' and uploaded_by = (select auth.uid()));

create policy "Admins can update all jobs"
  on public.job_postings for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins can delete jobs"
  on public.job_postings for delete to authenticated
  using ((select public.is_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-images', 'job-images', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Authenticated users can upload job images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'job-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can read their own job images; admins can read all"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'job-images'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin()))
  );

create policy "Users can update their own job images"
  on storage.objects for update to authenticated
  using (bucket_id = 'job-images' and owner_id = (select auth.uid())::text)
  with check (bucket_id = 'job-images' and owner_id = (select auth.uid())::text);

create policy "Users can delete their own job images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'job-images' and owner_id = (select auth.uid())::text);
