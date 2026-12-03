import type { SupabaseClient } from "@supabase/supabase-js";
import type { Book, FeedPost, Reader } from "@/lib/bookly-data";
import type { Database } from "@/lib/database.types";

type Supabase = SupabaseClient<Database>;

export async function getBooks(supabase: Supabase) {
  const { data, error } = await supabase
    .from("books")
    .select("id, title, author, genre, publication_year, page_count, description, palette, cover_note")
    .order("title");

  if (error) {
    console.error("Could not retrieve Bookly books.", error);
    throw new Error("Could not retrieve books.");
  }

  return data.map(toBook);
}

export async function getBook(supabase: Supabase, id: string) {
  const { data, error } = await supabase
    .from("books")
    .select("id, title, author, genre, publication_year, page_count, description, palette, cover_note")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Could not retrieve a Bookly book.", error);
    throw new Error("Could not retrieve this book.");
  }

  return data ? toBook(data) : null;
}

export async function getPosts(supabase: Supabase, bookId?: string) {
  let query = supabase
    .from("posts")
    .select("id, author_id, demo_reader_id, book_id, post_type, content, tags, is_demo, created_at")
    .eq("is_published", true)
    .order("created_at", { ascending: false })
    .limit(200);

  if (bookId) query = query.eq("book_id", bookId);

  const { data: posts, error } = await query;
  if (error) {
    console.error("Could not retrieve Bookly posts.", error);
    throw new Error("Could not retrieve posts.");
  }
  if (posts.length === 0) return [] satisfies FeedPost[];

  const bookIds = [...new Set(posts.map((post) => post.book_id))];
  const demoReaderIds = [
    ...new Set(
      posts.flatMap((post) => (post.demo_reader_id ? [post.demo_reader_id] : [])),
    ),
  ];
  const authorIds = [
    ...new Set(posts.flatMap((post) => (post.author_id ? [post.author_id] : []))),
  ];

  const [bookResult, demoReaderResult, profileResult] = await Promise.all([
    supabase
      .from("books")
      .select("id, title, author, genre, publication_year, page_count, description, palette, cover_note")
      .in("id", bookIds),
    demoReaderIds.length
      ? supabase
          .from("demo_readers")
          .select("id, name, handle, initials, color, bio, is_demo")
          .in("id", demoReaderIds)
      : Promise.resolve({ data: [], error: null }),
    authorIds.length
      ? supabase
          .from("profiles")
          .select("id, handle, display_name, initials, color, bio")
          .in("id", authorIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (bookResult.error || demoReaderResult.error || profileResult.error) {
    const error =
      bookResult.error ?? demoReaderResult.error ?? profileResult.error;
    console.error("Could not retrieve Bookly post details.", error);
    throw new Error("Could not retrieve post details.");
  }

  const books = new Map(
    bookResult.data.map((book) => [book.id, toBook(book)]),
  );
  const readers = new Map<string, Reader>();

  for (const reader of demoReaderResult.data) {
    readers.set(reader.id, {
      id: reader.id,
      name: reader.name,
      handle: reader.handle,
      initials: reader.initials,
      color: reader.color,
      bio: reader.bio,
      isDemo: true,
    });
  }
  for (const profile of profileResult.data) {
    readers.set(profile.id, {
      id: profile.id,
      name: profile.display_name,
      handle: profile.handle ?? `reader_${profile.id.slice(0, 8)}`,
      initials: profile.initials,
      color: profile.color,
      bio: profile.bio,
    });
  }

  return posts.map((post): FeedPost => {
    const readerId = post.demo_reader_id ?? post.author_id;
    const reader = readerId ? readers.get(readerId) : undefined;
    if (!books.has(post.book_id) || !reader) {
      console.error("A Bookly post references missing book or reader data.", {
        postId: post.id,
      });
      throw new Error("Could not retrieve post details.");
    }

    return {
      id: post.id,
      userId: readerId!,
      bookId: post.book_id,
      type: post.post_type,
      content: post.content,
      tags: post.tags,
      createdAt: post.created_at,
      isDemo: post.is_demo,
      reader,
    };
  });
}

function toBook(row: {
  id: string;
  title: string;
  author: string;
  genre: string;
  publication_year: number;
  page_count: number;
  description: string;
  palette: string[];
  cover_note: string;
}): Book {
  if (
    row.palette.length !== 3 ||
    row.palette.some((color) => !/^#[\da-f]{6}$/i.test(color))
  ) {
    console.error("A Bookly book has an invalid cover palette.", { bookId: row.id });
    throw new Error("Could not retrieve book cover data.");
  }

  return {
    id: row.id,
    title: row.title,
    author: row.author,
    genre: row.genre,
    year: row.publication_year,
    pages: row.page_count,
    description: row.description,
    palette: [row.palette[0], row.palette[1], row.palette[2]],
    coverNote: row.cover_note,
  };
}
