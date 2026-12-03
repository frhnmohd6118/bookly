-- Bookly database schema for Supabase.
-- Safe to run again: tables, indexes, functions, triggers, and policies are
-- created idempotently (policies and the auth trigger are replaced).

create or replace function public.bookly_valid_tags(tag_values text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_ndims(tag_values), 1) = 1
    and cardinality(tag_values) <= 5
    and array_position(tag_values, null) is null
    and not exists (
      select 1
      from unnest(tag_values) as tags(tag)
      where char_length(tag) > 24 or btrim(tag) = ''
    );
$$;

create table if not exists public.books (
  id text primary key,
  title text not null check (char_length(btrim(title)) > 0),
  author text not null check (char_length(btrim(author)) > 0),
  genre text not null check (
    genre in (
      'Fantasy',
      'Romance',
      'Mystery',
      'Sci-fi',
      'Literary',
      'Thriller',
      'Classics',
      'Nonfiction'
    )
  ),
  publication_year integer not null check (publication_year between 1 and 2100),
  page_count integer not null check (page_count > 0),
  description text not null,
  palette text[] not null check (
    cardinality(palette) = 3
    and palette[1] ~ '^#[[:xdigit:]]{6}$'
    and palette[2] ~ '^#[[:xdigit:]]{6}$'
    and palette[3] ~ '^#[[:xdigit:]]{6}$'
  ),
  cover_note text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.demo_readers (
  id text primary key,
  name text not null check (char_length(btrim(name)) > 0),
  handle text not null unique check (char_length(btrim(handle)) > 0),
  initials text not null,
  color text not null check (color ~ '^#[[:xdigit:]]{6}$'),
  bio text not null,
  is_demo boolean not null default true check (is_demo)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique check (
    handle is null or handle ~ '^[A-Za-z0-9_.-]{1,30}$'
  ),
  display_name text not null default 'Reader' check (
    char_length(btrim(display_name)) between 1 and 80
  ),
  initials text not null default 'R' check (char_length(initials) between 1 and 4),
  color text not null default '#d56f58' check (color ~ '^#[[:xdigit:]]{6}$'),
  bio text not null default '' check (char_length(bio) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  -- Text IDs preserve the existing post-01 ... post-30 demo IDs. Authored
  -- posts can use UUID strings without restricting the old identifiers.
  id text primary key,
  author_id uuid references public.profiles (id) on delete cascade,
  demo_reader_id text references public.demo_readers (id) on delete restrict,
  book_id text not null references public.books (id) on delete restrict,
  post_type text not null check (
    post_type in ('Review', 'Recommendation', 'Reaction', 'Excerpt', 'Plot hook')
  ),
  content text not null check (char_length(btrim(content)) between 20 and 280),
  tags text[] not null default '{}'::text[] check (public.bookly_valid_tags(tags)),
  is_published boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  constraint posts_exactly_one_author check (
    (author_id is not null and demo_reader_id is null)
    or (author_id is null and demo_reader_id is not null)
  ),
  constraint posts_demo_marker_matches_author check (
    is_demo = (demo_reader_id is not null)
  )
);

create table if not exists public.saved_books (
  user_id uuid not null references public.profiles (id) on delete cascade,
  book_id text not null references public.books (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

create table if not exists public.reading_preferences (
  user_id uuid not null references public.profiles (id) on delete cascade,
  genre text not null check (
    genre in (
      'Fantasy',
      'Romance',
      'Mystery',
      'Sci-fi',
      'Literary',
      'Thriller',
      'Classics',
      'Nonfiction'
    )
  ),
  created_at timestamptz not null default now(),
  primary key (user_id, genre)
);

create index if not exists books_genre_title_idx
  on public.books (genre, title);
create index if not exists posts_published_created_at_idx
  on public.posts (created_at desc)
  where is_published;
create index if not exists posts_book_created_at_idx
  on public.posts (book_id, created_at desc);
create index if not exists posts_author_created_at_idx
  on public.posts (author_id, created_at desc)
  where author_id is not null;
create index if not exists posts_demo_reader_created_at_idx
  on public.posts (demo_reader_id, created_at desc)
  where demo_reader_id is not null;
create index if not exists saved_books_book_id_idx
  on public.saved_books (book_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create or replace function public.create_profile_for_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_name text;
begin
  profile_name := coalesce(
    nullif(btrim(left(new.raw_user_meta_data ->> 'display_name', 80)), ''),
    'Reader'
  );

  insert into public.profiles (id, handle, display_name, initials)
  values (
    new.id,
    'reader_' || left(replace(new.id::text, '-', ''), 12),
    profile_name,
    upper(left(profile_name, 2))
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_bookly_profile on auth.users;
create trigger on_auth_user_created_bookly_profile
after insert on auth.users
for each row execute function public.create_profile_for_new_auth_user();

alter table public.books enable row level security;
alter table public.demo_readers enable row level security;
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.saved_books enable row level security;
alter table public.reading_preferences enable row level security;

drop policy if exists "Books are publicly readable" on public.books;
create policy "Books are publicly readable"
on public.books for select
to anon, authenticated
using (true);

drop policy if exists "Demo readers are publicly readable" on public.demo_readers;
create policy "Demo readers are publicly readable"
on public.demo_readers for select
to anon, authenticated
using (true);

drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable"
on public.profiles for select
to anon, authenticated
using (true);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "Published posts and own posts are readable" on public.posts;
create policy "Published posts and own posts are readable"
on public.posts for select
to anon, authenticated
using (is_published or author_id = (select auth.uid()));

drop policy if exists "Users can create their own posts" on public.posts;
create policy "Users can create their own posts"
on public.posts for insert
to authenticated
with check (
  author_id = (select auth.uid())
  and demo_reader_id is null
  and not is_demo
);

drop policy if exists "Users can update their own posts" on public.posts;
create policy "Users can update their own posts"
on public.posts for update
to authenticated
using (author_id = (select auth.uid()))
with check (
  author_id = (select auth.uid())
  and demo_reader_id is null
  and not is_demo
);

drop policy if exists "Users can delete their own posts" on public.posts;
create policy "Users can delete their own posts"
on public.posts for delete
to authenticated
using (author_id = (select auth.uid()));

drop policy if exists "Users can read their own saved books" on public.saved_books;
create policy "Users can read their own saved books"
on public.saved_books for select
to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Users can save books to their own library" on public.saved_books;
create policy "Users can save books to their own library"
on public.saved_books for insert
to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists "Users can remove books from their own library" on public.saved_books;
create policy "Users can remove books from their own library"
on public.saved_books for delete
to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Users can read their own preferences" on public.reading_preferences;
create policy "Users can read their own preferences"
on public.reading_preferences for select
to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Users can add their own preferences" on public.reading_preferences;
create policy "Users can add their own preferences"
on public.reading_preferences for insert
to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists "Users can update their own preferences" on public.reading_preferences;
create policy "Users can update their own preferences"
on public.reading_preferences for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "Users can remove their own preferences" on public.reading_preferences;
create policy "Users can remove their own preferences"
on public.reading_preferences for delete
to authenticated
using (user_id = (select auth.uid()));

grant usage on schema public to anon, authenticated;
grant select on public.books, public.demo_readers, public.profiles, public.posts
  to anon, authenticated;
grant update on public.profiles to authenticated;
grant insert, update, delete on public.posts to authenticated;
grant select, insert, delete on public.saved_books to authenticated;
grant select, insert, update, delete on public.reading_preferences to authenticated;
