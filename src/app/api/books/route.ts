import { jsonError } from "@/lib/api-utils";
import { getBooks } from "@/lib/bookly-server-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { unstable_rethrow } from "next/navigation";

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const books = await getBooks(supabase);
    return Response.json({ books });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Bookly books endpoint failed.", error);
    return jsonError("Could not retrieve books.", 500);
  }
}
