import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function readJson(request: Request) {
  try {
    return { ok: true as const, body: (await request.json()) as unknown };
  } catch {
    return {
      ok: false as const,
      response: jsonError("Request body must be valid JSON.", 400),
    };
  }
}

export async function getAuthenticatedUser(
  supabase: SupabaseClient<Database>,
): Promise<{ user: User; response?: never } | { user?: never; response: Response }> {
  const { data, error } = await supabase.auth.getUser();

  if (error && error.name !== "AuthSessionMissingError") {
    console.error("Could not verify the current Supabase user.", error);
    return {
      response: jsonError("Authentication could not be verified. Please retry.", 503),
    };
  }
  if (!data.user) {
    return { response: jsonError("Sign in to continue.", 401) };
  }

  return { user: data.user };
}

export function isBookId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 100 &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
  );
}
