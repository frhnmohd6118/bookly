import {
  getAuthenticatedUser,
  isBookId,
  isRecord,
  jsonError,
  readJson,
} from "@/lib/api-utils";
import { getPosts } from "@/lib/bookly-server-data";
import { isPostType } from "@/lib/bookly-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { unstable_rethrow } from "next/navigation";

export async function GET(request: Request) {
  const bookId = new URL(request.url).searchParams.get("bookId") ?? undefined;
  if (bookId && !isBookId(bookId)) return jsonError("Invalid book ID.", 400);

  try {
    const supabase = await createSupabaseServerClient();
    if (bookId) {
      const { data: book, error } = await supabase
        .from("books")
        .select("id")
        .eq("id", bookId)
        .maybeSingle();
      if (error) {
        console.error("Could not validate the requested Bookly post filter.", error);
        return jsonError("Could not retrieve posts.", 500);
      }
      if (!book) return jsonError("Book not found.", 404);
    }

    return Response.json({ posts: await getPosts(supabase, bookId) });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Bookly posts endpoint failed.", error);
    return jsonError("Could not retrieve posts.", 500);
  }
}

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  if (!isRecord(parsed.body)) return jsonError("Post details are required.", 400);

  const { bookId, type, content, tags } = parsed.body;
  if (!isBookId(bookId)) return jsonError("Choose a valid book.", 400);
  if (!isPostType(type)) {
    return jsonError("Choose a valid post type.", 400);
  }
  if (
    typeof content !== "string" ||
    content.trim().length < 20 ||
    content.trim().length > 280
  ) {
    return jsonError("Post text must be between 20 and 280 characters.", 400);
  }
  if (!Array.isArray(tags) || tags.length > 5) {
    return jsonError("Use up to five tags, each between 1 and 24 characters.", 400);
  }
  const normalizedTags: string[] = [];
  for (const tag of tags) {
    if (typeof tag !== "string") {
      return jsonError("Use up to five tags, each between 1 and 24 characters.", 400);
    }
    const normalizedTag = tag.trim().replace(/^#/, "");
    if (normalizedTag.length < 1 || normalizedTag.length > 24) {
      return jsonError("Use up to five tags, each between 1 and 24 characters.", 400);
    }
    normalizedTags.push(normalizedTag);
  }

  const supabase = await createSupabaseServerClient();
  const auth = await getAuthenticatedUser(supabase);
  if (!auth.user) return auth.response;

  const { data: book, error: bookError } = await supabase
    .from("books")
    .select("id")
    .eq("id", bookId)
    .maybeSingle();
  if (bookError) {
    console.error("Could not validate the Bookly post book.", bookError);
    return jsonError("Could not verify the selected book.", 500);
  }
  if (!book) return jsonError("Book not found.", 404);

  const { data: post, error } = await supabase
    .from("posts")
    .insert({
      id: crypto.randomUUID(),
      author_id: auth.user.id,
      demo_reader_id: null,
      book_id: bookId,
      post_type: type,
      content: content.trim(),
      tags: normalizedTags,
      is_published: true,
      is_demo: false,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Could not publish the Bookly post.", error);
    return jsonError("Could not publish your post. Please retry.", 500);
  }

  return Response.json({ postId: post.id }, { status: 201 });
}
