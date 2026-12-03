import { isRecord, jsonError, readJson } from "@/lib/api-utils";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if (!parsed.ok) return parsed.response;
  if (!isRecord(parsed.body)) return jsonError("Enter your email and password.", 400);

  const email =
    typeof parsed.body.email === "string" ? parsed.body.email.trim() : "";
  const password =
    typeof parsed.body.password === "string" ? parsed.body.password : "";
  if (!isValidEmail(email) || password.length < 1 || password.length > 256) {
    return jsonError("Enter a valid email and password.", 400);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error("Bookly sign-in failed.", error);
    return jsonError("Email or password was not accepted.", 401);
  }

  return Response.json({ success: true });
}

function isValidEmail(value: string) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
