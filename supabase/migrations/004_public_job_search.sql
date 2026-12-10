create index if not exists job_postings_locations_gin_idx
  on public.job_postings using gin (locations);

create index if not exists job_postings_education_trgm_idx
  on public.job_postings using gin (education gin_trgm_ops);

create index if not exists job_postings_work_type_trgm_idx
  on public.job_postings using gin (work_type gin_trgm_ops);

create index if not exists job_postings_description_trgm_idx
  on public.job_postings using gin (description gin_trgm_ops);

create index if not exists job_postings_salary_filter_idx
  on public.job_postings (salary_type, salary_min, salary_max);

create index if not exists job_postings_age_filter_idx
  on public.job_postings (min_age, max_age);

create or replace function public.search_approved_jobs(
  p_query text default null,
  p_salary_min integer default null,
  p_include_unspecified boolean default true,
  p_location text default null,
  p_education text default null,
  p_age integer default null,
  p_work_type text default null,
  p_only_salary boolean default false,
  p_new_days integer default null,
  p_sort text default 'newest',
  p_page_size integer default 9,
  p_page_offset integer default 0
)
returns setof public.job_postings
language sql
stable
security invoker
set search_path = ''
as $$
  select j.*
  from public.job_postings as j
  where j.status = 'approved'
    and j.locations @> array['สงขลา']
    and (
      nullif(btrim(p_query), '') is null
      or j.position ilike ('%' || replace(replace(replace(btrim(p_query), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%') escape E'\\'
      or j.employer ilike ('%' || replace(replace(replace(btrim(p_query), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%') escape E'\\'
      or j.description ilike ('%' || replace(replace(replace(btrim(p_query), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%') escape E'\\'
    )
    and (
      p_salary_min is null
      or j.salary_type = 'negotiable'
      or (j.salary_type = 'range' and j.salary_min >= p_salary_min)
      or (p_include_unspecified and j.salary_type = 'unspecified')
    )
    and (not p_only_salary or j.salary_type in ('range', 'negotiable'))
    and (nullif(btrim(p_location), '') is null or j.locations @> array[btrim(p_location)])
    and (
      nullif(btrim(p_education), '') is null
      or j.education ilike ('%' || replace(replace(replace(btrim(p_education), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%') escape E'\\'
    )
    and (p_age is null or (coalesce(j.min_age, 0) <= p_age and coalesce(j.max_age, 150) >= p_age))
    and (
      nullif(btrim(p_work_type), '') is null
      or j.work_type ilike ('%' || replace(replace(replace(btrim(p_work_type), E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%') escape E'\\'
    )
    and (p_new_days is null or j.created_at >= now() - make_interval(days => greatest(1, least(p_new_days, 365))))
  order by
    case when p_sort = 'salary' and j.salary_type = 'range' then j.salary_max end desc nulls last,
    case when p_sort = 'oldest' then j.created_at end asc nulls last,
    j.created_at desc,
    j.id desc
  limit greatest(1, least(p_page_size, 24))
  offset greatest(0, least(p_page_offset, 5000));
$$;

revoke all on function public.search_approved_jobs(text, integer, boolean, text, text, integer, text, boolean, integer, text, integer, integer) from public;
grant execute on function public.search_approved_jobs(text, integer, boolean, text, text, integer, text, boolean, integer, text, integer, integer) to anon, authenticated;
