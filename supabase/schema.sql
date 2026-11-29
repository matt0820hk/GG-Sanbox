-- GGEdu 作品平台 (D-032). Run once in Supabase → SQL Editor → New query → Run.
--
-- What is stored: class code, anonymous IDs (e.g. S01), designs (config + map + rule cards), playtest sessions
-- (events, route, summary) and an optional one-sentence feedback. No names, no e-mail, no student accounts.
--
-- Access from the browser (public "anon" key):
--   * can only READ and ADD rows of its own class: every request sends the class code in the header x-ggedu-class,
--     and the policies below compare it with the row's class_code (so the class code works like a class password —
--     pick one that is hard to guess, e.g. 4A-k7p2);
--   * can never UPDATE or DELETE. The teacher corrects or deletes data in the Supabase dashboard (Table Editor).

create table if not exists public.designs (
  id uuid primary key default gen_random_uuid(),
  class_code text not null check (class_code ~ '^[A-Za-z0-9-]{1,20}$'),
  designer_id text not null check (char_length(designer_id) between 1 and 12),
  version int not null check (version between 1 and 9999),
  title text not null default '' check (char_length(title) <= 12),
  design jsonb not null check (pg_column_size(design) < 100000),
  created_at timestamptz not null default now()
);
create index if not exists designs_class_idx on public.designs (class_code, created_at desc);

create table if not exists public.sessions (
  id text primary key check (char_length(id) <= 40),
  class_code text not null check (class_code ~ '^[A-Za-z0-9-]{1,20}$'),
  design_row uuid references public.designs (id) on delete cascade,
  designer_id text not null check (char_length(designer_id) between 1 and 12),
  tester_id text not null check (char_length(tester_id) between 1 and 12),
  design_version int not null,
  outcome text check (outcome in ('clear', 'gameover', 'restart', 'quit')),
  feedback text check (feedback is null or char_length(feedback) <= 40),
  data jsonb not null check (pg_column_size(data) < 400000),
  created_at timestamptz not null default now()
);
create index if not exists sessions_class_designer_idx on public.sessions (class_code, designer_id);
create index if not exists sessions_design_row_idx on public.sessions (design_row);

alter table public.designs enable row level security;
alter table public.sessions enable row level security;

-- The class code sent by the app (src/platform/store.js) in the request header x-ggedu-class.
create or replace function public.ggedu_class() returns text
language sql stable
as $$ select coalesce(current_setting('request.headers', true)::json ->> 'x-ggedu-class', '') $$;

drop policy if exists "read own class designs" on public.designs;
drop policy if exists "publish to own class" on public.designs;
drop policy if exists "read own class sessions" on public.sessions;
drop policy if exists "add sessions to own class" on public.sessions;

create policy "read own class designs" on public.designs for select to anon using (class_code = public.ggedu_class());
create policy "publish to own class" on public.designs for insert to anon with check (class_code = public.ggedu_class());
create policy "read own class sessions" on public.sessions for select to anon using (class_code = public.ggedu_class());
create policy "add sessions to own class" on public.sessions for insert to anon with check (class_code = public.ggedu_class());
-- No update / delete policies: the browser cannot change or remove anything.

grant select, insert on public.designs to anon;
grant select, insert on public.sessions to anon;
grant execute on function public.ggedu_class() to anon;
