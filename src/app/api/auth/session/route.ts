import { jsonError } from "@/lib/api-utils";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error && error.name !== "AuthSessionMissingError") {
    console.error("Could not retrieve the current Bookly session.", error);
    return jsonError("Could not verify the current session.", 503);
  }
  if (!data.user) return Response.json({ user: null });

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, handle, display_name, initials, color, bio")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Could not retrieve the current reader profile.", profileError);
    return jsonError("Could not retrieve your reader profile.", 500);
  }

  return Response.json({
    user: {
      id: data.user.id,
      email: data.user.email ?? "",
      profile,
    },
  });
}
