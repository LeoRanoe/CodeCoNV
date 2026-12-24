import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { isPinAccountEmail, pinLoginSchema } from "@/lib/forms/pin-accounts";

export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

/**
 * Signs in a portal account with its name and PIN. The database checks the PIN and the locks;
 * on success this returns a one-time token the browser exchanges for a normal session.
 */
export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!supabaseUrl || !secretKey) return json({ error: "unavailable" }, 503);
  const input = pinLoginSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: "invalid" }, 400);

  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "";
  const clientKey = createHash("sha256").update(address).digest("hex");
  const admin = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  const verified = await admin.rpc("verify_pin_login", {
    p_login_name: input.data.loginName,
    p_pin: input.data.pin,
    p_client_key: clientKey,
  });
  if (verified.error) return json({ error: "unavailable" }, 503);
  const outcome = verified.data as { status: string; userId?: string; lockedUntil?: string };
  if (outcome.status !== "ok" || !outcome.userId) {
    const status = outcome.status === "rate_limited" || outcome.status === "locked" ? 429 : outcome.status === "invalid" ? 401 : 403;
    return json({ error: outcome.status, lockedUntil: outcome.lockedUntil ?? null }, status);
  }

  const user = await admin.auth.admin.getUserById(outcome.userId);
  const email = user.data.user?.email;
  if (user.error || !email) return json({ error: "unavailable" }, 503);
  // A PIN never opens the account of someone who signs in with an own email address.
  if (!isPinAccountEmail(email)) return json({ error: "inactive" }, 403);
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) return json({ error: "unavailable" }, 503);
  return json({ tokenHash });
}
