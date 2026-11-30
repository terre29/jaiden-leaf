-- Likes & comments for the blog.
-- Run this ONCE in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- (Kept in the repo so you always know what the database looks like.)

-- =====================================================================
-- LIKES: one row per post, holding a counter.
-- =====================================================================
create table public.likes (
  -- The post's file name, e.g. 'why-must-be-an-app'.
  -- The check only allows lowercase letters, numbers and dashes, so nobody can fill the table with junk.
  post_slug text primary key check (post_slug ~ '^[a-z0-9-]{1,100}$'),
  count integer not null default 0 check (count >= 0)
);

alter table public.likes enable row level security;

-- Anyone may READ the counts.
create policy "Anyone can read likes"
  on public.likes for select
  to anon, authenticated
  using (true);

-- There is NO insert/update policy, so nobody can write to this table directly
-- (no setting the count to 1,000,000). The ONLY way to change a count is this function,
-- which moves it by exactly +1 or -1.
--   security definer -> runs with the table owner's rights, so it can write even though visitors can't
--   search_path = '' -> security best practice for definer functions: every name must be fully written out
create function public.like_post(slug text, delta integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_count integer;
begin
  if delta not in (1, -1) then
    raise exception 'delta must be 1 or -1';
  end if;

  -- "upsert": create the row on the first like, otherwise add delta. greatest(..., 0) -> never below 0.
  insert into public.likes (post_slug, count)
  values (slug, greatest(delta, 0))
  on conflict (post_slug)
  do update set count = greatest(public.likes.count + delta, 0)
  returning count into new_count;

  return new_count;
end;
$$;

-- Functions are callable by everyone by default. Lock it down, then allow just the website's roles.
revoke execute on function public.like_post(text, integer) from public;
grant execute on function public.like_post(text, integer) to anon, authenticated;

-- =====================================================================
-- COMMENTS: one row per comment. New comments wait for your approval.
-- =====================================================================
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_slug text not null check (post_slug ~ '^[a-z0-9-]{1,100}$'),
  name text not null check (char_length(name) between 1 and 50),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  approved boolean not null default false
);

-- Speeds up "all comments for this post, oldest first".
create index comments_post_slug_idx on public.comments (post_slug, created_at);

alter table public.comments enable row level security;

-- Visitors only SEE approved comments.
create policy "Anyone can read approved comments"
  on public.comments for select
  to anon, authenticated
  using (approved = true);

-- Visitors may ADD a comment, but can't approve it themselves.
-- No update/delete policy -> nobody can edit or remove comments from the website.
-- You approve or delete them in the dashboard: Table Editor -> comments.
create policy "Anyone can add an unapproved comment"
  on public.comments for insert
  to anon, authenticated
  with check (approved = false);
