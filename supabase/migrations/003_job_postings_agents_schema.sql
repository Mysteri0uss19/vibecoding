alter table public.job_postings
  add column if not exists salary_unit text,
  add column if not exists contact jsonb not null default '{"phone": null, "line_id": null}'::jsonb,
  add column if not exists needs_review text[] not null default '{}';

alter table public.job_postings
  rename column source_name to source_detail;

alter table public.job_postings
  rename column application_deadline to deadline;

alter table public.job_postings
  rename column rejection_reason to reject_reason;

update public.job_postings
set contact = jsonb_build_object('phone', phone, 'line_id', line_id);

alter table public.job_postings
  drop column phone,
  drop column line_id;

alter table public.job_postings
  alter column salary_min type integer using salary_min::integer,
  alter column salary_max type integer using salary_max::integer;

alter table public.job_postings
  drop constraint if exists job_postings_salary_type_check;

update public.job_postings
set salary_type = 'unspecified'
where salary_type = 'undisclosed';

alter table public.job_postings
  alter column salary_type set default 'unspecified',
  add constraint job_postings_salary_type_check
    check (salary_type in ('range', 'negotiable', 'unspecified')),
  add constraint job_postings_salary_unit_check
    check (salary_unit is null or salary_unit in ('monthly', 'daily', 'hourly', 'other'));

alter table public.job_postings
  drop constraint if exists job_postings_salary_range,
  add constraint job_postings_salary_range check (
    (salary_type = 'range' and salary_min is not null and salary_max is not null
      and salary_min <= salary_max and salary_unit is not null)
    or (salary_type <> 'range' and salary_min is null and salary_max is null and salary_unit is null)
  );
