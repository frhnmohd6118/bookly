import { isBookId, jsonError } from "@/lib/api-utils";
import { getBook } from "@/lib/bookly-server-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { unstable_rethrow } from "next/navigation";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isBookId(id)) return jsonError("Invalid book ID.", 400);

  try {
    const supabase = await createSupabaseServerClient();
    const book = await getBook(supabase, id);
    if (!book) return jsonError("Book not found.", 404);
    return Response.json({ book });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Bookly book detail endpoint failed.", error);
    return jsonError("Could not retrieve this book.", 500);
  }
}
