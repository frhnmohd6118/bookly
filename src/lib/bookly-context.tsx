"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  GENRES,
  type Book,
  type FeedPost,
  type PostType,
  type Reader,
} from "@/lib/bookly-data";
import { booklyApi } from "@/lib/bookly-api";
import { trackAnalyticsEvent } from "@/lib/analytics";
import {
  downloadLegacyBackup,
  readLegacyLocalData,
  type LegacySnapshot,
} from "@/lib/legacy-local-data";

type ReaderProfile = {
  id: string;
  handle: string | null;
  display_name: string;
  initials: string;
  color: string;
  bio: string;
};

export type BooklyUser = {
  id: string;
  email: string;
  profile: ReaderProfile | null;
};

type BooklyContextValue = {
  books: Book[];
  posts: FeedPost[];
  readers: Reader[];
  savedBookIds: string[];
  interests: string[];
  user: BooklyUser | null;
  hydrated: boolean;
  loading: boolean;
  pendingBookIds: string[];
  errorNotice: string;
  storageNotice: string;
  legacySnapshot: LegacySnapshot;
  migrationMessage: string;
  migrating: boolean;
  refreshData: () => Promise<void>;
  toggleSavedBook: (bookId: string) => Promise<void>;
  addPost: (post: {
    bookId: string;
    type: PostType;
    content: string;
    tags: string[];
  }) => Promise<boolean>;
  toggleInterest: (interest: string) => Promise<void>;
  signOut: () => Promise<void>;
  migrateLocalData: () => Promise<void>;
  exportLocalData: () => void;
  clearErrorNotice: () => void;
};

const DEFAULT_INTERESTS = ["Fantasy", "Romance"];
const EMPTY_LEGACY_SNAPSHOT: LegacySnapshot = {
  hasData: false,
  savedBookIds: [],
  interests: [],
  authoredPosts: [],
  invalidEntryCount: 0,
  readError: false,
  raw: {},
};
const BooklyContext = createContext<BooklyContextValue | null>(null);

export function BooklyProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [books, setBooks] = useState<Book[]>([]);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [readers, setReaders] = useState<Reader[]>([]);
  const [savedBookIds, setSavedBookIds] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>(DEFAULT_INTERESTS);
  const [user, setUser] = useState<BooklyUser | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pendingBookIds, setPendingBookIds] = useState<string[]>([]);
  const pendingBookIdsRef = useRef(new Set<string>());
  const addingPostRef = useRef(false);
  const [errorNotice, setErrorNotice] = useState("");
  const [legacySnapshot, setLegacySnapshot] = useState(EMPTY_LEGACY_SNAPSHOT);
  const [migrationMessage, setMigrationMessage] = useState("");
  const [migrating, setMigrating] = useState(false);

  const refreshData = useCallback(async () => {
    setLoading(true);
    setErrorNotice("");
    try {
      const session = await booklyApi<{ user: BooklyUser | null }>(
        "/api/auth/session",
      );
      const [bookResponse, postResponse] = await Promise.all([
        booklyApi<{ books: Book[] }>("/api/books"),
        booklyApi<{ posts: FeedPost[] }>("/api/posts"),
      ]);

      setUser(session.user);
      setBooks(bookResponse.books);
      setPosts(postResponse.posts);
      setReaders(uniqueReaders(postResponse.posts));

      if (session.user) {
        const [library, preferences] = await Promise.all([
          booklyApi<{ books: Book[] }>("/api/library"),
          booklyApi<{ genres: string[] }>("/api/preferences"),
        ]);
        setSavedBookIds(library.books.map((book) => book.id));
        setInterests(
          preferences.genres.length > 0
            ? preferences.genres
            : DEFAULT_INTERESTS,
        );
      } else {
        setSavedBookIds([]);
        setInterests(DEFAULT_INTERESTS);
      }
    } catch (error) {
      console.error("Could not load Bookly data from the database.", error);
      setErrorNotice(
        error instanceof Error ? error.message : "Could not load Bookly data.",
      );
    } finally {
      setLoading(false);
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLegacySnapshot(readLegacyLocalData());
      await refreshData();
    });
    return () => {
      active = false;
    };
  }, [refreshData]);

  const requireSignIn = useCallback(() => {
    if (typeof window !== "undefined") {
      const next = `${window.location.pathname}${window.location.search}`;
      router.push(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [router]);

  const toggleSavedBook = useCallback(
    async (bookId: string) => {
      if (!user) {
        requireSignIn();
        return;
      }
      if (!books.some((book) => book.id === bookId)) {
        setErrorNotice("That book is not in the current catalog.");
        return;
      }
      if (pendingBookIdsRef.current.has(bookId)) return;

      pendingBookIdsRef.current.add(bookId);
      setPendingBookIds((current) => [...current, bookId]);
      setErrorNotice("");
      const currentlySaved = savedBookIds.includes(bookId);
      const book = books.find((item) => item.id === bookId);
      try {
        await booklyApi<{ success: true }>("/api/library", {
          method: currentlySaved ? "DELETE" : "POST",
          body: JSON.stringify({ bookId }),
        });
        setSavedBookIds((current) =>
          currentlySaved
            ? current.filter((id) => id !== bookId)
            : current.includes(bookId)
              ? current
              : [...current, bookId],
        );
        if (book) {
          trackAnalyticsEvent(currentlySaved ? "remove_book" : "save_book", {
            book_id: book.id,
            genre: book.genre,
          });
        }
      } catch (error) {
        console.error("Could not update the Bookly library.", error);
        setErrorNotice(
          error instanceof Error ? error.message : "Could not update your library.",
        );
      } finally {
        pendingBookIdsRef.current.delete(bookId);
        setPendingBookIds((current) => current.filter((id) => id !== bookId));
      }
    },
    [books, requireSignIn, savedBookIds, user],
  );

  const addPost = useCallback(
    async (post: {
      bookId: string;
      type: PostType;
      content: string;
      tags: string[];
    }) => {
      if (!user) {
        requireSignIn();
        return false;
      }
      if (addingPostRef.current) return false;
      addingPostRef.current = true;
      setErrorNotice("");
      try {
        await booklyApi<{ postId: string }>("/api/posts", {
          method: "POST",
          body: JSON.stringify(post),
        });
        trackAnalyticsEvent("publish_post", {
          book_id: post.bookId,
          post_type: post.type,
        });
        const result = await booklyApi<{ posts: FeedPost[] }>("/api/posts");
        setPosts(result.posts);
        setReaders(uniqueReaders(result.posts));
        return true;
      } catch (error) {
        console.error("Could not publish a Bookly post.", error);
        setErrorNotice(
          error instanceof Error ? error.message : "Could not publish your post.",
        );
        return false;
      } finally {
        addingPostRef.current = false;
      }
    },
    [requireSignIn, user],
  );

  const toggleInterest = useCallback(
    async (interest: string) => {
      if (!GENRES.some((genre) => genre === interest)) {
        setErrorNotice("That reading genre is not available.");
        return;
      }
      if (!user) {
        requireSignIn();
        return;
      }

      const nextInterests = interests.includes(interest)
        ? interests.filter((item) => item !== interest)
        : [...interests, interest];
      setErrorNotice("");
      try {
        const result = await booklyApi<{ genres: string[] }>(
          "/api/preferences",
          {
            method: "PUT",
            body: JSON.stringify({ genres: nextInterests }),
          },
        );
        setInterests(result.genres);
      } catch (error) {
        console.error("Could not update Bookly reading preferences.", error);
        setErrorNotice(
          error instanceof Error
            ? error.message
            : "Could not update your reading preferences.",
        );
      }
    },
    [interests, requireSignIn, user],
  );

  const signOut = useCallback(async () => {
    setErrorNotice("");
    try {
      await booklyApi<{ success: true }>("/api/auth/logout", { method: "POST" });
      setUser(null);
      setSavedBookIds([]);
      setInterests(DEFAULT_INTERESTS);
      await refreshData();
    } catch (error) {
      console.error("Could not sign out of Bookly.", error);
      setErrorNotice(
        error instanceof Error ? error.message : "Could not sign out.",
      );
    }
  }, [refreshData]);

  const migrateLocalData = useCallback(async () => {
    if (!user) {
      requireSignIn();
      return;
    }

    const catalogIds = new Set(books.map((book) => book.id));
    const savedIds = [
      ...new Set(
        legacySnapshot.savedBookIds.filter((bookId) => catalogIds.has(bookId)),
      ),
    ];
    const localPosts = legacySnapshot.authoredPosts.filter((post) =>
      catalogIds.has(post.bookId),
    );
    const excluded =
      legacySnapshot.invalidEntryCount +
      legacySnapshot.savedBookIds.filter((bookId) => !catalogIds.has(bookId))
        .length +
      legacySnapshot.authoredPosts.filter((post) => !catalogIds.has(post.bookId))
        .length;

    setMigrating(true);
    setMigrationMessage("");
    setErrorNotice("");
    try {
      const result = await booklyApi<{
        success: true;
        savedBooksImported: number;
        postsImported: number;
        preferencesImported: number;
      }>("/api/migrate-local", {
        method: "POST",
        body: JSON.stringify({
          savedBookIds: savedIds,
          interests: legacySnapshot.interests,
          posts: localPosts,
        }),
      });

      await refreshData();
      setMigrationMessage(
        `Imported ${result.savedBooksImported} saved books, ${result.postsImported} posts, and ${result.preferencesImported} preferences. Your original browser data remains as a backup.${
          excluded > 0
            ? ` ${excluded} invalid or unavailable item(s) were not imported; download the backup to review them.`
            : ""
        }`,
      );
    } catch (error) {
      console.error("Could not migrate local Bookly data.", error);
      setErrorNotice(
        error instanceof Error
          ? error.message
          : "Could not import local data. Your browser backup remains unchanged.",
      );
    } finally {
      setMigrating(false);
    }
  }, [books, legacySnapshot, refreshData, requireSignIn, user]);

  const exportLocalData = useCallback(() => {
    downloadLegacyBackup(legacySnapshot);
  }, [legacySnapshot]);

  const clearErrorNotice = useCallback(() => setErrorNotice(""), []);

  const storageNotice = !legacySnapshot.hasData
    ? ""
    : legacySnapshot.readError
      ? "Bookly could not inspect all previous browser storage. Nothing was changed; download a backup before clearing site data."
      : legacySnapshot.invalidEntryCount > 0
        ? "Some previous browser data could not be read completely. It remains untouched; review or download a backup in Profile."
        : "Previous local Bookly data is still preserved in this browser. Sign in and import it from Profile when ready.";

  const value = useMemo(
    () => ({
      books,
      posts,
      readers,
      savedBookIds,
      interests,
      user,
      hydrated,
      loading,
      pendingBookIds,
      errorNotice,
      storageNotice,
      legacySnapshot,
      migrationMessage,
      migrating,
      refreshData,
      toggleSavedBook,
      addPost,
      toggleInterest,
      signOut,
      migrateLocalData,
      exportLocalData,
      clearErrorNotice,
    }),
    [
      addPost,
      books,
      clearErrorNotice,
      errorNotice,
      exportLocalData,
      hydrated,
      interests,
      legacySnapshot,
      loading,
      migrateLocalData,
      migrationMessage,
      migrating,
      pendingBookIds,
      posts,
      readers,
      refreshData,
      savedBookIds,
      signOut,
      storageNotice,
      toggleInterest,
      toggleSavedBook,
      user,
    ],
  );

  return (
    <BooklyContext.Provider value={value}>{children}</BooklyContext.Provider>
  );
}

function uniqueReaders(posts: FeedPost[]) {
  return [...new Map(posts.map((post) => [post.reader.id, post.reader])).values()];
}

export function useBookly() {
  const context = useContext(BooklyContext);
  if (!context) {
    throw new Error("useBookly must be used inside BooklyProvider.");
  }
  return context;
}
