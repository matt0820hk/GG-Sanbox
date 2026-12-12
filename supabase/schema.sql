-- GGEdu 作品平台, v0.11 (D-032, D-033, D-034); G-Bot v0.14 (D-038). Run once in Supabase → SQL Editor → New query → Run.
-- Safe to run again after changes (tables are kept; functions, policies and grants are replaced).
--
-- One open platform, no classes (D-034): everyone who has signed in with Google and chosen a nickname sees every
-- published work, like and comment. Not signed in = nothing at all (the anon key alone can read nothing).
--
-- Sign-in: Supabase Auth with Google (D-033). Supabase keeps the Google account (e-mail) in auth.users;
-- the app's own tables only hold the user id and the nickname the student chose, and other users only ever see the nickname.
--
-- What is stored:
--   profiles  each account's nickname (unique, case-insensitive) and role ('student' or 'teacher')
--   drafts    each student's current design, so it follows them to another computer
--   designs   published versions on the 作品平台
--   sessions  finished playthroughs (own tests, seat-swap playtests and 作品平台 playtests)
--   likes     one like per account per designer's work
--   comments  guided comments「我玩到… / 我建議…」; a teacher can hide them
--   ai_log    G-Bot research log: every conversation turn (mode, the student's text, the reply, tool calls, changes)
--             and every undo of an AI turn (D-038). The messages also go to the AI provider (supabase/functions/ggzai).
--   ai_usage  G-Bot requests per account per day (the Edge Function refuses past AI_DAILY_LIMIT)
--   app_settings  teacher switches for everyone, e.g. ai_build = false turns 「幫我改」 off; ai_scaffold = "demo" / "fade" (D-039)
--
-- Access from the browser (signed-in users with a nickname only):
--   * everyone reads all designs, playtests, likes and comments (hidden comments: teacher and author only);
--   * rows are added in your own name only (user_id = auth.uid(), nickname = your own);
--   * likes and comments only on someone else's work you have played on the platform;
--   * you can delete your own like / comment; only a teacher can hide a comment or rename a nickname;
--   * nothing else can be changed or deleted from the browser (the teacher uses the Supabase dashboard).
--
-- Teacher setup after running this file (SQL Editor):
--   update public.profiles set role = 'teacher' where lower(nickname) = lower('老師');
--     (after the teacher has signed in once and chosen the nickname 老師, or any other)
--   select p.nickname, p.role, u.email from public.profiles p join auth.users u on u.id = p.user_id order by p.created_at;
--     (which Google account is which nickname — only in the dashboard, never in the app)
--   select public.rename_nickname('old name', 'new name');   -- also in the app's teacher panel (Ctrl+Shift+T)

-- ---------- tables ----------

-- Nickname: 1–12 letters (any language), digits, _ or -. No spaces or symbols. Same rule in src/platform/store.js.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (nickname ~ '^[[:alnum:]_\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af-]{1,12}$'),
  role text not null default 'student' check (role in ('student', 'teacher')),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_nickname_key on public.profiles (lower(nickname));

create table if not exists public.drafts (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  design jsonb not null check (pg_column_size(design) < 100000),
  updated_at timestamptz not null default now()
);

create table if not exists public.designs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  designer_id text not null check (char_length(designer_id) between 1 and 12), -- the designer's nickname
  version int not null check (version between 1 and 9999),
  title text not null default '' check (char_length(title) <= 12),
  design jsonb not null check (pg_column_size(design) < 100000),
  created_at timestamptz not null default now()
);
create index if not exists designs_created_idx on public.designs (created_at desc);
create index if not exists designs_designer_idx on public.designs (designer_id);

create table if not exists public.sessions (
  id text primary key check (char_length(id) <= 40),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade, -- who uploaded it
  design_row uuid references public.designs (id) on delete cascade, -- null = played on the designer's own computer
  designer_id text not null check (char_length(designer_id) between 1 and 12),
  tester_id text not null check (char_length(tester_id) between 1 and 12),
  mode text not null check (mode in ('self', 'peer')),
  design_version int not null,
  outcome text check (outcome in ('clear', 'gameover', 'restart', 'quit')),
  data jsonb not null check (pg_column_size(data) < 400000),
  created_at timestamptz not null default now()
);
create index if not exists sessions_designer_idx on public.sessions (designer_id);
create index if not exists sessions_design_row_idx on public.sessions (design_row);
create index if not exists sessions_user_idx on public.sessions (user_id);

create table if not exists public.likes (
  designer_id text not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  student_id text not null, -- the liker's nickname
  design_row uuid references public.designs (id) on delete set null, -- the version on show when it was liked
  created_at timestamptz not null default now(),
  primary key (designer_id, user_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  design_row uuid not null references public.designs (id) on delete cascade, -- the version the comment is about
  designer_id text not null,
  design_version int not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_id text not null, -- the author's nickname
  saw text not null default '' check (char_length(saw) <= 60), -- 我玩到…
  suggest text not null default '' check (char_length(suggest) <= 60), -- 我建議…
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  check (saw <> '' or suggest <> '')
);
create index if not exists comments_designer_idx on public.comments (designer_id);

-- G-Bot (D-038)
create table if not exists public.ai_log (
  id text primary key check (char_length(id) <= 40),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  designer_id text not null check (char_length(designer_id) between 1 and 12),
  kind text not null check (kind in ('turn', 'undo')),
  data jsonb not null check (pg_column_size(data) < 200000),
  created_at timestamptz not null default now()
);
create index if not exists ai_log_designer_idx on public.ai_log (designer_id);

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  nickname text not null,
  day date not null default current_date,
  requests int not null default 0,
  primary key (user_id, day)
);

create table if not exists public.app_settings (
  key text primary key check (char_length(key) <= 40),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values ('ai_build', 'true') on conflict (key) do nothing;

-- ---------- helpers (run with the definer's rights so policies can look up the caller's profile) ----------

create or replace function public.my_nickname() returns text
language sql stable security definer set search_path = ''
as $$ select nickname from public.profiles where user_id = auth.uid() $$;

create or replace function public.is_teacher() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select role = 'teacher' from public.profiles where user_id = auth.uid()), false) $$;

-- Has the caller played (and uploaded) any published version of this designer's work?
create or replace function public.has_played(p_designer text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.sessions s join public.designs d on d.id = s.design_row
    where s.user_id = auth.uid() and d.designer_id = p_designer
  )
$$;

-- First sign-in: choose a nickname. Errors: not_signed_in, bad_name, name_taken.
-- Already has one → returns it unchanged (only a teacher can rename, see rename_nickname).
create or replace function public.set_nickname(p_name text) returns public.profiles
language plpgsql security definer set search_path = ''
as $$
declare
  p public.profiles;
  n text := trim(p_name);
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into p from public.profiles where user_id = auth.uid();
  if found then return p; end if;
  if n !~ '^[[:alnum:]_\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af-]{1,12}$' then raise exception 'bad_name'; end if;
  if exists (select 1 from public.profiles where lower(nickname) = lower(n)) then raise exception 'name_taken'; end if;
  insert into public.profiles (user_id, nickname) values (auth.uid(), n) returning * into p;
  return p;
exception when unique_violation then
  raise exception 'name_taken';
end
$$;

-- Teacher: rename a nickname (e.g. a real name or an unsuitable one). Every published work, playtest, like and
-- comment under the old name moves to the new one. Errors: not_teacher, no_such_name, bad_name, name_taken.
create or replace function public.rename_nickname(p_old text, p_new text) returns public.profiles
language plpgsql security definer set search_path = ''
as $$
declare
  p public.profiles;
  old_name text;
  n text := trim(p_new);
begin
  if not public.is_teacher() then raise exception 'not_teacher'; end if;
  select * into p from public.profiles where lower(nickname) = lower(trim(p_old));
  if not found then raise exception 'no_such_name'; end if;
  if n !~ '^[[:alnum:]_\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af-]{1,12}$' then raise exception 'bad_name'; end if;
  if exists (select 1 from public.profiles where lower(nickname) = lower(n) and user_id <> p.user_id) then raise exception 'name_taken'; end if;
  old_name := p.nickname;
  update public.profiles set nickname = n where user_id = p.user_id returning * into p;
  update public.designs set designer_id = n where designer_id = old_name;
  update public.sessions set designer_id = n where designer_id = old_name;
  update public.sessions set tester_id = n where tester_id = old_name;
  update public.likes set designer_id = n where designer_id = old_name;
  update public.likes set student_id = n where student_id = old_name;
  update public.comments set designer_id = n where designer_id = old_name;
  update public.comments set author_id = n where author_id = old_name;
  return p;
end
$$;

revoke all on function public.my_nickname(), public.is_teacher(), public.has_played(text), public.set_nickname(text), public.rename_nickname(text, text) from public, anon;
grant execute on function public.my_nickname(), public.is_teacher(), public.has_played(text), public.set_nickname(text), public.rename_nickname(text, text) to authenticated;

-- G-Bot (D-038): called by the Edge Function with the student's own sign-in before every AI request. Counts the
-- request for today and refuses past p_limit (error ai_quota) or without a nickname (error not_signed_in).
-- Returns { "build": whether 「幫我改」 is on }.
create or replace function public.ai_take(p_limit int) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  nick text := public.my_nickname();
  n int;
begin
  if auth.uid() is null or nick is null then raise exception 'not_signed_in'; end if;
  insert into public.ai_usage as u (user_id, nickname, day, requests) values (auth.uid(), nick, current_date, 1)
  on conflict (user_id, day) do update set requests = u.requests + 1, nickname = nick
  returning requests into n;
  if n > p_limit then raise exception 'ai_quota'; end if;
  return jsonb_build_object('build', coalesce((select (value #>> '{}')::boolean from public.app_settings where key = 'ai_build'), true));
end
$$;

-- ---------- row-level security ----------

alter table public.profiles enable row level security;
alter table public.drafts enable row level security;
alter table public.designs enable row level security;
alter table public.sessions enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.ai_log enable row level security;
alter table public.ai_usage enable row level security;
alter table public.app_settings enable row level security;

do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('profiles', 'drafts', 'designs', 'sessions', 'likes', 'comments', 'ai_log', 'ai_usage', 'app_settings')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end
$$;

create policy "profiles: own row" on public.profiles for select to authenticated
  using (user_id = auth.uid());
create policy "profiles: teacher sees all" on public.profiles for select to authenticated
  using (public.is_teacher());

create policy "drafts: own" on public.drafts for select to authenticated using (user_id = auth.uid());
create policy "drafts: add own" on public.drafts for insert to authenticated with check (user_id = auth.uid());
create policy "drafts: update own" on public.drafts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "designs: read (has a nickname)" on public.designs for select to authenticated
  using (public.my_nickname() is not null);
create policy "designs: publish own" on public.designs for insert to authenticated
  with check (user_id = auth.uid() and designer_id = public.my_nickname());

create policy "sessions: read (has a nickname)" on public.sessions for select to authenticated
  using (public.my_nickname() is not null);
create policy "sessions: add own" on public.sessions for insert to authenticated
  with check (
    user_id = auth.uid()
    and (designer_id = public.my_nickname() or tester_id = public.my_nickname())
    and (design_row is null or exists (
      select 1 from public.designs d where d.id = design_row and d.designer_id = sessions.designer_id))
  );

create policy "likes: read (has a nickname)" on public.likes for select to authenticated
  using (public.my_nickname() is not null);
create policy "likes: add own" on public.likes for insert to authenticated
  with check (
    user_id = auth.uid() and student_id = public.my_nickname()
    and designer_id <> public.my_nickname() and public.has_played(designer_id)
  );
create policy "likes: remove own" on public.likes for delete to authenticated using (user_id = auth.uid());

create policy "comments: read (has a nickname)" on public.comments for select to authenticated
  using (public.my_nickname() is not null and (not hidden or public.is_teacher() or user_id = auth.uid()));
create policy "comments: add own" on public.comments for insert to authenticated
  with check (
    user_id = auth.uid() and author_id = public.my_nickname()
    and designer_id <> public.my_nickname() and public.has_played(designer_id) and not hidden
    and exists (select 1 from public.designs d where d.id = design_row and d.designer_id = comments.designer_id)
  );
create policy "comments: remove own" on public.comments for delete to authenticated using (user_id = auth.uid());
create policy "comments: teacher hides" on public.comments for update to authenticated
  using (public.is_teacher()) with check (public.is_teacher());

-- G-Bot (D-038): a student adds and reads their own log; the teacher reads everything. Settings: everyone reads,
-- only a teacher changes them. ai_usage is written by ai_take() only.
create policy "ai_log: add own" on public.ai_log for insert to authenticated
  with check (user_id = auth.uid() and designer_id = public.my_nickname());
create policy "ai_log: read own or teacher" on public.ai_log for select to authenticated
  using (user_id = auth.uid() or public.is_teacher());
create policy "ai_usage: read own or teacher" on public.ai_usage for select to authenticated
  using (user_id = auth.uid() or public.is_teacher());
create policy "settings: read (has a nickname)" on public.app_settings for select to authenticated
  using (public.my_nickname() is not null);
create policy "settings: teacher adds" on public.app_settings for insert to authenticated
  with check (public.is_teacher());
create policy "settings: teacher changes" on public.app_settings for update to authenticated
  using (public.is_teacher()) with check (public.is_teacher());

-- ---------- grants (Supabase may grant everything by default; narrow it to what the policies above need) ----------

revoke all on public.profiles, public.drafts, public.designs, public.sessions, public.likes, public.comments, public.ai_log, public.ai_usage, public.app_settings from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update on public.drafts to authenticated;
grant select, insert on public.designs to authenticated;
grant select, insert on public.sessions to authenticated;
grant select, insert, delete on public.likes to authenticated;
grant select, insert, delete on public.comments to authenticated;
grant update (hidden) on public.comments to authenticated;
grant select, insert on public.ai_log to authenticated;
grant select on public.ai_usage to authenticated;
grant select, insert, update on public.app_settings to authenticated;
revoke all on function public.ai_take(int) from public, anon;
grant execute on function public.ai_take(int) to authenticated;
