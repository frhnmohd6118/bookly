"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { GENRES } from "@/lib/bookly-data";
import { useBookly } from "@/lib/bookly-context";

export default function ProfilePage() {
  const router = useRouter();
  const {
    interests,
    toggleInterest,
    savedBookIds,
    posts,
    readers,
    user,
    loading,
    legacySnapshot,
    migrationMessage,
    migrating,
    migrateLocalData,
    exportLocalData,
    signOut,
  } = useBookly();
  const ownPostCount = user
    ? posts.filter((post) => post.userId === user.id).length
    : 0;

  return (
    <div className="page-wrap profile-page">
      <header className="page-topline">
        <div>
          <span className="eyebrow"><Icon name="user" /> YOUR READING CORNER</span>
          <h1>A shelf that feels <span>like you.</span></h1>
          <p>Choose a few moods. We&apos;ll bring more of them to your feed.</p>
        </div>
      </header>

      <section className="profile-card">
        <div className="profile-card-cover"><Icon name="spark" /><span>YOUR BOOKLY</span></div>
        <div className="profile-card-main">
          <span className="avatar avatar-profile">{user?.profile?.initials ?? "Y"}</span>
          <span className="profile-badge">{user ? "BOOKLY READER" : "GUEST READER"}</span>
          <h2>{user?.profile?.display_name ?? "Your reading nook"}</h2>
          <p className="profile-handle">
            {user?.profile?.handle ? `@${user.profile.handle}` : user?.email ?? "@your.bookly"}
          </p>
          <p className="profile-bio">
            {user
              ? user.profile?.bio || "Your Bookly account keeps your library, posts, and reading interests together."
              : "Sign in to save books, publish posts, and sync your reading preferences."}
          </p>
          <div className="profile-stats">
            <span><strong>{savedBookIds.length}</strong> saved {savedBookIds.length === 1 ? "book" : "books"}</span>
            <span><strong>{ownPostCount}</strong> posts shared</span>
          </div>
          <div className="profile-card-actions">
            <Link href="/library" className="text-link">Go to my library <Icon name="arrow" /></Link>
            {user ? (
              <>
                <Link href="/create" className="text-link">Write a post <Icon name="arrow" /></Link>
                <button
                  type="button"
                  className="text-link profile-signout"
                  onClick={async () => {
                    await signOut();
                    router.push("/");
                  }}
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link href="/login?next=%2Fprofile" className="text-link">Sign in <Icon name="arrow" /></Link>
            )}
          </div>
        </div>
      </section>

      {legacySnapshot.hasData && (
        <section className="local-migration" aria-labelledby="migration-title">
          <div>
            <span className="eyebrow"><Icon name="leaf" /> PREVIOUS BROWSER DATA</span>
            <h2 id="migration-title">Your original Bookly data is still here.</h2>
            <p>
              The old browser storage has not been changed or deleted. Export a backup first, then import valid saved books, posts, and preferences into your account.
              {legacySnapshot.invalidEntryCount > 0 &&
                ` ${legacySnapshot.invalidEntryCount} entry/entries need review.`}
            </p>
          </div>
          <div className="migration-actions">
            <button type="button" className="button button-outline" onClick={exportLocalData}>
              Download backup
            </button>
            {user ? (
              <button
                type="button"
                className="button button-primary"
                onClick={migrateLocalData}
                disabled={migrating || loading}
              >
                {migrating ? "Importing…" : "Import to my account"}
              </button>
            ) : (
              <Link className="button button-primary" href="/login?next=%2Fprofile">
                Sign in to import
              </Link>
            )}
          </div>
          {migrationMessage && <p className="migration-result" role="status">{migrationMessage}</p>}
        </section>
      )}

      <section className="interests-section" aria-labelledby="interests-title">
        <div className="section-heading">
          <div><span className="eyebrow"><Icon name="sliders" /> YOUR TASTE, YOUR CALL</span><h2 id="interests-title">What are you in the mood for?</h2></div>
          <span className="interest-saved">
            <Icon name="check" /> {user ? "saved to your account" : "sign in to save"}
          </span>
        </div>
        <p>Pick a few genres. The Discover feed gives these a little extra love and still leaves room for surprises.</p>
        <div className="interest-picker" role="group" aria-label="Choose reading interests">
          {GENRES.map((genre) => {
            const selected = interests.includes(genre);
            return (
              <button
                type="button"
                key={genre}
                className={`interest-chip${selected ? " interest-chip-active" : ""}`}
                onClick={() => toggleInterest(genre)}
                disabled={!user || loading}
                aria-pressed={selected}
              >
                {selected && <Icon name="check" />}
                {genre}
              </button>
            );
          })}
        </div>
      </section>

      <section className="readers-section" aria-labelledby="readers-title">
        <div className="section-heading">
          <div><span className="eyebrow"><Icon name="heart" /> THE BOOKLY BOOK CLUB</span><h2 id="readers-title">A few familiar faces</h2></div>
          <span className="demo-pill">DEMO PROFILES</span>
        </div>
        <p>Meet the fictional readers sharing their bookish notes around Bookly.</p>
        <div className="reader-grid">
          {readers.filter((reader) => reader.isDemo).map((reader) => (
            <article className="reader-card" key={reader.id}>
              <span className="avatar" style={{ backgroundColor: reader.color }}>{reader.initials}</span>
              <div><strong>{reader.name}</strong><span>@{reader.handle}</span></div>
              <p>{reader.bio}</p>
              <span className="reader-demo-note">FICTIONAL DEMO READER</span>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
