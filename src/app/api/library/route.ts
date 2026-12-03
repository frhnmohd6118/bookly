import { isBookId, jsonError, readJson, isRecord, getAuthenticatedUser } from "@/lib/api-utils";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Book } from "@/lib/bookly-data";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const auth = await getAuthenticatedUser(supabase);
  if (!auth.user) return auth.response;

  const { data: saved, error } = await supabase
    .from("saved_books")
    .select("book_id, created_at")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("Could not retrieve the Bookly library.", error);
    return jsonError("Could not retrieve your library.", 500);
  }
  if (saved.length === 0) return Response.json({ books: [] as Book[] });

  const { data: books, error: booksError } = await supabase
    .from("books")
    .select("id, title, author, genre, publication_year, page_count, description, palette, cover_note")
    .in(
      "id",
      saved.map((item) => item.book_id),
    );
  if (booksError) {
    console.error("Could not retrieve saved Bookly book details.", booksError);
    return jsonError("Could not retrieve your library.", 500);
  }

  const byId = new Map(books.map((book) => [book.id, book]));
  const orderedBooks: Book[] = [];
  for (const item of saved) {
    const book = byId.get(item.book_id);
    if (!book) {
      console.error("A saved Bookly book no longer exists.", { bookId: item.book_id });
      continue;
    }
    if (
      book.palette.length !== 3 ||
      book.palette.some((color) => !/^#[\da-f]{6}$/i.test(color))
    ) {
      console.error("A saved Bookly book has an invalid cover palette.", {
        bookId: book.id,
      });
      return jsonError("Could not retrieve saved book cover data.", 500);
    }
    orderedBooks.push({
      id: book.id,
      title: book.title,
      author: book.author,
      genre: book.genre,
      year: book.publication_year,
      pages: book.page_count,
      description: book.description,
      palette: [book.palette[0], book.palette[1], book.palette[2]],
      coverNote: book.cover_note,
    });
  }

  return Response.json({ books: orderedBooks });
}

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  if (!isRecord(parsed.body) || !isBookId(parsed.body.bookId)) {
    return jsonError("Choose a valid book.", 400);
  }

  const supabase = await createSupabaseServerClient();
  const auth = await getAuthenticatedUser(supabase);
  if (!auth.user) return auth.response;

  const { data: book, error: bookError } = await supabase
    .from("books")
    .select("id")
    .eq("id", parsed.body.bookId)
    .maybeSingle();
  if (bookError) {
    console.error("Could not validate the saved Bookly book.", bookError);
    return jsonError("Could not verify the selected book.", 500);
  }
  if (!book) return jsonError("Book not found.", 404);

  const { error } = await supabase.from("saved_books").upsert(
    { user_id: auth.user.id, book_id: book.id },
    { onConflict: "user_id,book_id", ignoreDuplicates: true },
  );
  if (error) {
    console.error("Could not save a Bookly book.", error);
    return jsonError("Could not save this book. Please retry.", 500);
  }

  return Response.json({ success: true });
}

export async function DELETE(request: Request) {
  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  if (!isRecord(parsed.body) || !isBookId(parsed.body.bookId)) {
    return jsonError("Choose a valid book.", 400);
  }

  const supabase = await createSupabaseServerClient();
  const auth = await getAuthenticatedUser(supabase);
  if (!auth.user) return auth.response;

  const { error } = await supabase
    .from("saved_books")
    .delete()
    .eq("user_id", auth.user.id)
    .eq("book_id", parsed.body.bookId);
  if (error) {
    console.error("Could not remove a Bookly book.", error);
    return jsonError("Could not remove this book. Please retry.", 500);
  }

  return Response.json({ success: true });
}
