# Bookly

Bookly is a CGT 390 project for discovering books through reader-created posts.
It is built with Next.js App Router, TypeScript, Tailwind CSS, and Supabase.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## What works

- Discover a feed of reader notes linked to the Supabase catalog.
- Browse one immersive post at a time with vertical scroll snapping, touch,
  wheel, keyboard, and visible previous/next controls.
- Filter by genre and search post text, tags, titles, and authors.
- Sign up, sign in, and sign out with Supabase Auth.
- Save books, publish posts, and manage reading preferences on the user's
  account; database access is scoped by Row Level Security.
- Browse book details, saved books, reader posts, and fictional demo profiles.
- Import valid data from the old local-only prototype after signing in.
  Original browser storage is left untouched, and a JSON backup can be
  downloaded from Profile.
- Use responsive desktop sidebar and mobile navigation, visible keyboard focus,
  reduced-motion support, and semantic form controls.

The demo profiles and sample posts are fictional and separate from authenticated
readers. The public catalog and published feed are served through Bookly API
routes; account data uses the signed-in Supabase session and RLS.

## Supabase configuration

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in
`.env.local`. In Supabase Auth, enable Email sign-in and configure the project
Site URL and redirect allowlist for `/auth/callback` on local development and
your deployed site. Email confirmation behavior is controlled by Supabase Auth.

The database schema and seed data are in `supabase/schema.sql` and
`supabase/seed.sql`; run the schema before the seed when setting up a new
project. Do not rerun them on the already-populated project unless needed.

Legacy local data is not automatically deleted after import. Keep or download
the backup until you have verified your account data.

## Checks

```bash
npm run lint
npm run typecheck
npm run build
```

## Remaining manual verification

Test email confirmation and login with a real Supabase account. Verify library,
posts, and preferences survive a refresh and a sign-out/sign-in cycle, and
confirm that one account cannot read or change another account's private rows.
