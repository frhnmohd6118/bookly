import { isRecord, jsonError, readJson } from "@/lib/api-utils";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  if (!isRecord(parsed.body)) return jsonError("Enter your name, email, and password.", 400);

  const displayName =
    typeof parsed.body.displayName === "string"
      ? parsed.body.displayName.trim()
      : "";
  const email =
    typeof parsed.body.email === "string" ? parsed.body.email.trim() : "";
  const password =
    typeof parsed.body.password === "string" ? parsed.body.password : "";

  if (
    displayName.length < 1 ||
    displayName.length > 80 ||
    !isValidEmail(email) ||
    password.length < 8 ||
    password.length > 256
  ) {
    return jsonError(
      "Use a name up to 80 characters, a valid email, and a password of at least 8 characters.",
      400,
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: new URL("/auth/callback", request.url).toString(),
    },
  });
  if (error) {
    console.error("Bookly account creation failed.", error);
    return jsonError("Could not create an account with those details.", 400);
  }

  return Response.json({
    success: true,
    confirmationRequired: !data.session,
  });
}

function isValidEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
