import { createClient } from "@supabase/supabase-js";

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

/** Who calls an account route: a client with that person's own rights and one with the service key. */
export async function caller(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!supabaseUrl || !publishableKey || !secretKey) return { error: json({ error: "Accountbeheer is niet geconfigureerd." }, 503) };
  const authorization = request.headers.get("authorization") ?? "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!accessToken) return { error: json({ error: "Aanmelden is vereist." }, 401) };
  const userClient = createClient(supabaseUrl, publishableKey, { accessToken: async () => accessToken });
  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  const user = await adminClient.auth.getUser(accessToken);
  if (user.error || !user.data.user) return { error: json({ error: "Je sessie is verlopen." }, 401) };
  return { userClient, adminClient, user: user.data.user, accessToken };
}

type Caller = Exclude<Awaited<ReturnType<typeof caller>>, { error: Response }>;

/** Shares the limit of the other member administration; returns the refusal, or null when allowed. */
export async function limited({ userClient }: Caller) {
  const rateLimit = await userClient.rpc("consume_security_rate_limit", { p_action_code: "admin_project_role", p_max_requests: 30, p_window_minutes: 60 });
  if (rateLimit.error) return json({ error: "De beveiligingslimiet kon niet worden gecontroleerd." }, 503);
  return rateLimit.data === true ? null : json({ error: "Te veel wijzigingen aan accounts. Probeer het later opnieuw." }, 429);
}
