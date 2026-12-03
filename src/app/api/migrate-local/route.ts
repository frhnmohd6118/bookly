import { getAuthenticatedUser, isBookId, isRecord, jsonError, readJson } from "@/lib/api-utils";
import { GENRES, isPostType, type PostType } from "@/lib/bookly-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type LegacyPost = {
  id: string;
  bookId: string;
  type: PostType;
  content: string;
  tags: string[];
};

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  if (!isRecord(parsed.body)) return jsonError("Local Bookly data is invalid.", 400);

  const { savedBookIds, interests, posts } = parsed.body;
  if (
    !Array.isArray(savedBookIds) ||
    savedBookIds.length > 50 ||
    savedBookIds.some((id) => !isBookId(id)) ||
    !Array.isArray(interests) ||
    interests.length > GENRES.length ||
    interests.some(
      (genre) =>
        typeof genre !== "string" ||
        !GENRES.some((knownGenre) => genre === knownGenre),
    ) ||
    new Set(interests).size !== interests.length ||
    !Array.isArray(posts) ||
    posts.length > 100
  ) {
    return jsonError("Some local Bookly data is invalid and was not imported.", 400);
  }

  const legacyPosts: LegacyPost[] = [];
  const postIds = new Set<string>();
  for (const value of posts) {
    if (!isRecord(value)) return jsonError("A local post has an invalid shape.", 400);
    const { id, bookId, type, content, tags } = value;
    if (
      typeof id !== "string" ||
      id.length < 1 ||
      id.length > 100 ||
      postIds.has(id) ||
      !isBookId(bookId) ||
      !isPostType(type) ||
      typeof content !== "string" ||
      content.trim().length < 20 ||
      content.trim().length > 280 ||
      !Array.isArray(tags) ||
      tags.length > 5 ||
      tags.some(
        (tag) =>
          typeof tag !== "string" ||
          tag.trim().length < 1 ||
          tag.trim().replace(/^#/, "").length > 24,
      )
    ) {
      return jsonError("A local post could not be validated and was not imported.", 400);
    }

    postIds.add(id);
    legacyPosts.push({
      id,
      bookId,
      type,
      content: content.trim(),
      tags: tags.map((tag: string) => tag.trim().replace(/^#/, "")),
    });
  }

  const normalizedBookIds = [...new Set(savedBookIds)];
  const allBookIds = [
    ...new Set([
      ...normalizedBookIds,
      ...legacyPosts.map((post) => post.bookId),
    ]),
  ];
  const supabase = await createSupabaseServerClient();
  const auth = await getAuthenticatedUser(supabase);
  if (!auth.user) return auth.response;

  if (allBookIds.length > 0) {
    const { data: books, error } = await supabase
      .from("books")
      .select("id")
      .in("id", allBookIds);
    if (error) {
      console.error("Could not verify local Bookly books for import.", error);
      return jsonError("Could not verify local books. Your browser backup is unchanged.", 500);
    }
    if (books.length !== allBookIds.length) {
      return jsonError(
        "Some local books are not in the current catalog. Download a backup before resolving them.",
        400,
      );
    }
  }

  if (normalizedBookIds.length > 0) {
    const { error } = await supabase.from("saved_books").upsert(
      normalizedBookIds.map((bookId) => ({
        user_id: auth.user.id,
        book_id: bookId,
      })),
      { onConflict: "user_id,book_id", ignoreDuplicates: true },
    );
    if (error) {
      console.error("Could not import local Bookly saved books.", error);
      return jsonError("Could not import saved books. Your browser backup is unchanged.", 500);
    }
  }

  const migratedIds = legacyPosts.map(
    (post) =>
      `legacy-${auth.user.id}-${Buffer.from(post.id).toString("base64url")}`,
  );
  if (legacyPosts.length > 0) {
    const { error } = await supabase.from("posts").upsert(
      legacyPosts.map((post, index) => ({
        id: migratedIds[index],
        author_id: auth.user.id,
        demo_reader_id: null,
        book_id: post.bookId,
        post_type: post.type,
        content: post.content,
        tags: post.tags,
        is_published: true,
        is_demo: false,
      })),
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (error) {
      console.error("Could not import local Bookly posts.", error);
      return jsonError("Could not import posts. Your browser backup is unchanged.", 500);
    }

    const { data: confirmedPosts, error: confirmationError } = await supabase
      .from("posts")
      .select("id")
      .eq("author_id", auth.user.id)
      .in("id", migratedIds);
    if (confirmationError) {
      console.error("Could not verify imported Bookly posts.", confirmationError);
      return jsonError("Could not verify imported posts. Your browser backup is unchanged.", 500);
    }
    if (confirmedPosts.length !== migratedIds.length) {
      return jsonError(
        "Some post IDs conflicted with existing records. Your browser backup is unchanged.",
        409,
      );
    }
  }

  const genres = [...new Set(interests)];
  if (genres.length > 0) {
    const { error } = await supabase.from("reading_preferences").upsert(
      genres.map((genre) => ({ user_id: auth.user.id, genre })),
      { onConflict: "user_id,genre", ignoreDuplicates: true },
    );
    if (error) {
      console.error("Could not import local Bookly reading preferences.", error);
      return jsonError("Some preferences could not be imported. Your browser backup is unchanged.", 500);
    }
  }

  return Response.json({
    success: true,
    savedBooksImported: normalizedBookIds.length,
    postsImported: legacyPosts.length,
    preferencesImported: genres.length,
  });
}
