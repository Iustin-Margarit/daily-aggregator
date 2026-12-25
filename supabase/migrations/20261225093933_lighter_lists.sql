-- =============================================================================
-- Lighter lists (2026-12-25).
--
-- get_feed, get_front_page and get_related_articles carried every story of the
-- last 30 days, headline and summary included, through their sorts to print a
-- handful. With a month of news on file (about 30,000 stories) that no longer
-- fits in the free plan's memory: one front page moved about 160 MB of
-- temporary files and one list about 40 MB, until the Disk IO budget ran out.
--
-- They now look only at the newest stories they need, through the indexes, and
-- read headlines and summaries for the printed ones alone. A list's total is
-- counted from an index. Results are the same as before.
--
-- Same arguments, result columns and privileges (create or replace keeps the
-- grants to anon and authenticated), so the code that is live keeps working
-- before and after the next deploy. p_sort is still accepted; 'for_you', which
-- nothing has used since V2, now prints the newest first like 'latest'.
--
-- force_custom_plan: each call is planned with its own values, so parts that do
-- not apply (no muted words, no search) drop out and the indexes are used.
-- =============================================================================

-- One paper's newest stories, and a list's total without opening the stories.
create index articles_source_newest_idx on public.articles (source_id, published_at desc) include (created_at, id);
drop index public.articles_source_published_idx;

create or replace function public.get_feed(
  p_category_ids uuid[] default null,
  p_source_ids uuid[] default null,
  p_search text default null,
  p_since timestamptz default null,
  p_sort text default 'latest',
  p_limit integer default 24,
  p_offset integer default 0,
  p_as_of timestamptz default null,
  p_muted_source_ids uuid[] default null,
  p_muted_words text[] default null,
  p_hidden_ids uuid[] default null
)
returns table (
  id uuid,
  title text,
  summary text,
  url text,
  slug text,
  image_url text,
  author text,
  published_at timestamptz,
  reading_minutes smallint,
  source_id uuid,
  source_name text,
  category_id uuid,
  category_name text,
  is_saved boolean,
  total_count bigint
)
language plpgsql
stable
set search_path = ''
set plan_cache_mode = force_custom_plan
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_as_of timestamptz := coalesce(p_as_of, now());
  v_from timestamptz := coalesce(p_since, coalesce(p_as_of, now()) - interval '30 days');
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 60);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_words text[];
  v_muted_words text[];
  v_sources uuid[];
  v_hidden uuid[];
  v_total bigint;
  v_ids uuid[];
begin
  -- At most 100 characters and 8 words, so a search cannot be made arbitrarily expensive.
  v_words := array(
    select w from regexp_split_to_table(lower(left(btrim(coalesce(p_search, '')), 100)), '\s+') as w
     where w <> ''
     limit 8);

  -- The reader's muted words as whole-word patterns ('.' is the only character the table allows that
  -- means something in a regular expression). A visitor's words must pass the same check as the table.
  v_muted_words := array(
    select '\m' || replace(k.keyword, '.', '\.') || '\M'
      from public.muted_keywords k
     where k.user_id = v_uid
    union
    select '\m' || replace(g.w, '.', '\.') || '\M'
      from (select lower(btrim(w)) as w from unnest(p_muted_words[1:50]) as w) g
     where char_length(g.w) between 2 and 40
       and g.w ~ '^[[:alnum:]]([[:alnum:] ''’&.-]*[[:alnum:]])?$');

  -- The papers this list prints.
  v_sources := array(
    select s.id
      from public.sources s
     where s.is_enabled
       and (coalesce(cardinality(p_category_ids), 0) = 0 or s.category_id = any (p_category_ids))
       and (coalesce(cardinality(p_source_ids), 0) = 0 or s.id = any (p_source_ids))
       and not (s.id = any (coalesce(p_muted_source_ids[1:200], '{}'::uuid[])))
       and not exists (select 1 from public.muted_sources m where m.user_id = v_uid and m.source_id = s.id));

  -- Hidden stories (the account's, or a visitor's sent from the browser) stay out of every result, a search included.
  v_hidden := coalesce(p_hidden_ids[1:100], '{}'::uuid[])
    || array(select h.article_id from public.hidden_articles h where h.user_id = v_uid);

  select count(*) into v_total
    from public.articles a
   where a.source_id = any (v_sources)
     and a.published_at >= v_from
     and a.created_at <= v_as_of
     and (cardinality(v_hidden) = 0 or a.id <> all (v_hidden))
     and (cardinality(v_muted_words) = 0
          or not (lower(a.title || ' ' || coalesce(a.summary, '')) ~ any (v_muted_words)))
     and (cardinality(v_words) = 0 or not exists (
           select 1 from unnest(v_words) as w
            where strpos(lower(a.title || ' ' || coalesce(a.summary, '')), w) = 0));

  if v_total <= v_offset then
    return;
  end if;

  v_ids := array(
    select a.id
      from public.articles a
     where a.source_id = any (v_sources)
       and a.published_at >= v_from
       and a.created_at <= v_as_of
       and (cardinality(v_hidden) = 0 or a.id <> all (v_hidden))
       and (cardinality(v_muted_words) = 0
            or not (lower(a.title || ' ' || coalesce(a.summary, '')) ~ any (v_muted_words)))
       and (cardinality(v_words) = 0 or not exists (
             select 1 from unnest(v_words) as w
              where strpos(lower(a.title || ' ' || coalesce(a.summary, '')), w) = 0))
     order by a.published_at desc, a.id
     limit v_limit
    offset v_offset);

  return query
    select a.id, a.title, a.summary, a.url, a.slug, a.image_url, a.author, a.published_at, a.reading_minutes,
           a.source_id, s.name, s.category_id, c.name,
           exists (select 1 from public.saved_articles sv where sv.user_id = v_uid and sv.article_id = a.id),
           v_total
      from public.articles a
      join public.sources s on s.id = a.source_id
      join public.categories c on c.id = s.category_id
     where a.id = any (v_ids)
     order by a.published_at desc, a.id;
end;
$$;

create or replace function public.get_front_page(
  p_category_ids uuid[] default null,
  p_per_section integer default 8,
  p_latest integer default 14,
  p_as_of timestamptz default null,
  p_muted_source_ids uuid[] default null,
  p_muted_words text[] default null,
  p_hidden_ids uuid[] default null
)
returns table (
  id uuid,
  title text,
  summary text,
  url text,
  slug text,
  image_url text,
  author text,
  published_at timestamptz,
  reading_minutes smallint,
  source_id uuid,
  source_name text,
  category_id uuid,
  category_name text,
  is_saved boolean,
  section_rank integer,
  latest_rank integer,
  lead_rank integer
)
language plpgsql
stable
set search_path = ''
set plan_cache_mode = force_custom_plan
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_as_of timestamptz := coalesce(p_as_of, now());
  v_per_section integer := least(greatest(coalesce(p_per_section, 8), 1), 12);
  v_latest integer := least(greatest(coalesce(p_latest, 14), 1), 30);
  v_every_section boolean := coalesce(cardinality(p_category_ids), 0) = 0;
  v_muted_words text[];
  v_sources uuid[];
  v_hidden uuid[];
begin
  -- The same whole-word patterns as in get_feed (the account's words and a visitor's checked words).
  v_muted_words := array(
    select '\m' || replace(k.keyword, '.', '\.') || '\M'
      from public.muted_keywords k
     where k.user_id = v_uid
    union
    select '\m' || replace(g.w, '.', '\.') || '\M'
      from (select lower(btrim(w)) as w from unnest(p_muted_words[1:50]) as w) g
     where char_length(g.w) between 2 and 40
       and g.w ~ '^[[:alnum:]]([[:alnum:] ''’&.-]*[[:alnum:]])?$');

  v_sources := array(
    select s.id
      from public.sources s
     where s.is_enabled
       and not (s.id = any (coalesce(p_muted_source_ids[1:200], '{}'::uuid[])))
       and not exists (select 1 from public.muted_sources m where m.user_id = v_uid and m.source_id = s.id));

  v_hidden := coalesce(p_hidden_ids[1:100], '{}'::uuid[])
    || array(select h.article_id from public.hidden_articles h where h.user_id = v_uid);

  return query
  -- Every paper's newest stories: the newest of a section, and of the whole paper, are among them.
  with newest as (
    select a.id, a.published_at, s.category_id,
           (v_every_section or s.category_id = any (p_category_ids)) as in_latest
      from public.sources s
      cross join lateral (
        select x.id, x.published_at
          from public.articles x
         where x.source_id = s.id
           and x.created_at <= v_as_of
           and x.published_at >= v_as_of - interval '30 days'
           and (cardinality(v_hidden) = 0 or x.id <> all (v_hidden))
           and (cardinality(v_muted_words) = 0
                or not (lower(x.title || ' ' || coalesce(x.summary, '')) ~ any (v_muted_words)))
         order by x.published_at desc, x.id
         limit greatest(v_per_section, v_latest)
      ) a
     where s.id = any (v_sources)
  ),
  ranked as (
    select n.id, n.in_latest,
           row_number() over (partition by n.category_id order by n.published_at desc, n.id)::integer as s_rank,
           row_number() over (partition by n.in_latest order by n.published_at desc, n.id)::integer as l_rank
      from newest n
  ),
  -- The last day's stories that other papers reported too.
  grouped as (
    select a.id, a.title, a.published_at, a.source_id, a.story_group, a.image_url is not null as has_photo,
           s.category_id, c.name as category_name
      from public.articles a
      join public.sources s on s.id = a.source_id
      join public.categories c on c.id = s.category_id
     where a.story_group is not null
       and a.published_at >= v_as_of - interval '24 hours'
       and a.published_at <= v_as_of
       and a.created_at <= v_as_of
       and a.source_id = any (v_sources)
       and (cardinality(v_hidden) = 0 or a.id <> all (v_hidden))
       and (cardinality(v_muted_words) = 0
            or not (lower(a.title || ' ' || coalesce(a.summary, '')) ~ any (v_muted_words)))
  ),
  -- The news several papers carry: groups that 3+ papers reported in the last 24 hours.
  coverage as (
    select x.story_group,
           count(distinct x.source_id)::integer as papers,
           count(distinct x.category_id)::integer as sections,
           to_timestamp(avg(extract(epoch from x.published_at))) as broke
      from grouped x
     group by x.story_group
    having count(distinct x.source_id) >= 3
  ),
  -- Each group stands with a World or Technology story with a photograph from the last 12 hours, the one whose headline is
  -- closest to the group's first story (the news itself rather than a follow-up), then the newest.
  -- The score: the papers, plus one for every other section that carried it, less one for every
  -- 6 hours since the news broke (the group's average time). The best three.
  leads as (
    select picked.id,
           row_number() over (order by picked.score desc, picked.published_at desc, picked.id)::integer as rank
      from (
        select distinct on (cv.story_group)
               x.id, x.published_at,
               cv.papers + cv.sections - 1
                 - greatest(extract(epoch from (v_as_of - cv.broke)), 0) / 21600.0 as score
          from coverage cv
          join grouped x on x.story_group = cv.story_group
          left join public.articles f on f.id = cv.story_group
         where x.has_photo
           and (v_every_section or x.category_id = any (p_category_ids))
           and x.category_name in ('World', 'Technology')
           and x.published_at >= v_as_of - interval '12 hours'
         order by cv.story_group,
                  coalesce(extensions.similarity(x.title, f.title), 0) desc,
                  x.published_at desc, x.id
      ) picked
  ),
  -- The stories to print, each once, with its places on the page.
  printed as (
    select coalesce(r.id, l.id) as id,
           case when r.s_rank <= v_per_section then r.s_rank end as section_rank,
           case when r.in_latest and r.l_rank <= v_latest then r.l_rank end as latest_rank,
           l.rank as lead_rank
      from (select * from ranked k where k.s_rank <= v_per_section or (k.in_latest and k.l_rank <= v_latest)) r
      full join (select * from leads b where b.rank <= 3) l on l.id = r.id
  )
  select a.id, a.title, a.summary, a.url, a.slug, a.image_url, a.author, a.published_at, a.reading_minutes,
         a.source_id, s.name, s.category_id, c.name,
         exists (select 1 from public.saved_articles sv where sv.user_id = v_uid and sv.article_id = a.id),
         p.section_rank, p.latest_rank, p.lead_rank
    from printed p
    join public.articles a on a.id = p.id
    join public.sources s on s.id = a.source_id
    join public.categories c on c.id = s.category_id
   order by a.published_at desc, a.id;
end;
$$;

-- "More from the desk": the same section first, stories with a photograph first, then the newest. Each step
-- is asked only when the ones before it did not fill the list.
create or replace function public.get_related_articles(
  p_article_id uuid,
  p_limit integer default 6,
  p_muted_source_ids uuid[] default null,
  p_muted_words text[] default null
)
returns table (
  id uuid,
  title text,
  summary text,
  slug text,
  image_url text,
  published_at timestamptz,
  source_name text,
  category_name text
)
language plpgsql
stable
set search_path = ''
set plan_cache_mode = force_custom_plan
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_limit integer := least(greatest(coalesce(p_limit, 6), 1), 12);
  v_category uuid;
  v_muted_words text[];
  v_same uuid[];
  v_other uuid[];
  v_desk uuid[];
  v_hidden uuid[];
  v_ids uuid[] := '{}';
  v_photo boolean;
  v_same_desk boolean;
begin
  select s.category_id into v_category
    from public.articles a join public.sources s on s.id = a.source_id
   where a.id = p_article_id;

  v_muted_words := array(
    select '\m' || replace(k.keyword, '.', '\.') || '\M'
      from public.muted_keywords k
     where k.user_id = v_uid
    union
    select '\m' || replace(g.w, '.', '\.') || '\M'
      from (select lower(btrim(w)) as w from unnest(p_muted_words[1:50]) as w) g
     where char_length(g.w) between 2 and 40
       and g.w ~ '^[[:alnum:]]([[:alnum:] ''’&.-]*[[:alnum:]])?$');

  select coalesce(array_agg(s.id) filter (where s.category_id = v_category), '{}'),
         coalesce(array_agg(s.id) filter (where s.category_id is distinct from v_category), '{}')
    into v_same, v_other
    from public.sources s
   where s.is_enabled
     and not (s.id = any (coalesce(p_muted_source_ids[1:200], '{}'::uuid[])))
     and not exists (select 1 from public.muted_sources m where m.user_id = v_uid and m.source_id = s.id);

  v_hidden := array(select h.article_id from public.hidden_articles h where h.user_id = v_uid) || p_article_id;

  foreach v_same_desk in array array[true, false] loop
    v_desk := case when v_same_desk then v_same else v_other end;
    foreach v_photo in array array[true, false] loop
      exit when cardinality(v_ids) >= v_limit or cardinality(v_desk) = 0;
      v_ids := v_ids || array(
        select a.id
          from public.articles a
         where a.source_id = any (v_desk)
           and a.published_at >= now() - interval '30 days'
           and (a.image_url is not null) = v_photo
           and a.id <> all (v_hidden)
           and (cardinality(v_muted_words) = 0
                or not (lower(a.title || ' ' || coalesce(a.summary, '')) ~ any (v_muted_words)))
         order by a.published_at desc, a.id
         limit v_limit - cardinality(v_ids));
    end loop;
  end loop;

  return query
    select a.id, a.title, a.summary, a.slug, a.image_url, a.published_at, s.name, c.name
      from unnest(v_ids) with ordinality as o(story_id, place)
      join public.articles a on a.id = o.story_id
      join public.sources s on s.id = a.source_id
      join public.categories c on c.id = s.category_id
     order by o.place;
end;
$$;
