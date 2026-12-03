import { jsonError } from "@/lib/api-utils";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error("Could not sign out of Bookly.", error);
    return jsonError("Could not sign out. Please retry.", 500);
  }

  return Response.json({ success: true });
}
