import { GENRES } from "@/lib/bookly-data";
import { getAuthenticatedUser, isRecord, jsonError, readJson } from "@/lib/api-utils";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const auth = await getAuthenticatedUser(supabase);
  if (!auth.user) return auth.response;

  const { data, error } = await supabase
    .from("reading_preferences")
    .select("genre")
    .eq("user_id", auth.user.id)
    .order("genre");
  if (error) {
    console.error("Could not retrieve Bookly reading preferences.", error);
    return jsonError("Could not retrieve your reading preferences.", 500);
  }

  return Response.json({ genres: data.map((item) => item.genre) });
}

export async function PUT(request: Request) {
  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  if (
    !isRecord(parsed.body) ||
    !Array.isArray(parsed.body.genres) ||
    parsed.body.genres.length > GENRES.length ||
    parsed.body.genres.some(
      (genre) => typeof genre !== "string" || !GENRES.includes(genre as (typeof GENRES)[number]),
    ) ||
    new Set(parsed.body.genres).size !== parsed.body.genres.length
  ) {
    return jsonError("Choose a unique list of valid reading genres.", 400);
  }

  const genres = parsed.body.genres as (typeof GENRES)[number][];
  const supabase = await createSupabaseServerClient();
  const auth = await getAuthenticatedUser(supabase);
  if (!auth.user) return auth.response;

  const { data: current, error: currentError } = await supabase
    .from("reading_preferences")
    .select("genre")
    .eq("user_id", auth.user.id);
  if (currentError) {
    console.error("Could not read current Bookly reading preferences.", currentError);
    return jsonError("Could not update your reading preferences.", 500);
  }

  if (genres.length > 0) {
    const { error } = await supabase.from("reading_preferences").upsert(
      genres.map((genre) => ({ user_id: auth.user.id, genre })),
      { onConflict: "user_id,genre", ignoreDuplicates: true },
    );
    if (error) {
      console.error("Could not save Bookly reading preferences.", error);
      return jsonError("Could not update your reading preferences.", 500);
    }
  }

  const desired = new Set<string>(genres);
  for (const item of current) {
    if (desired.has(item.genre)) continue;
    const { error } = await supabase
      .from("reading_preferences")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("genre", item.genre);
    if (error) {
      console.error("Could not remove a Bookly reading preference.", error);
      return jsonError("Some reading preferences may not have been updated.", 500);
    }
  }

  return Response.json({ genres });
}
