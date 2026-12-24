import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { pinAccountCreateSchema, pinAccountPinSchema, pinAccountEmail } from "@/lib/forms/pin-accounts";

export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

async function caller(request: Request) {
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
  return { userClient, adminClient };
}

type Caller = Exclude<Awaited<ReturnType<typeof caller>>, { error: Response }>;

/** Shares the limit of the other member administration; returns the refusal, or null when allowed. */
async function limited({ userClient }: Caller) {
  const rateLimit = await userClient.rpc("consume_security_rate_limit", { p_action_code: "admin_project_role", p_max_requests: 30, p_window_minutes: 60 });
  if (rateLimit.error) return json({ error: "De beveiligingslimiet kon niet worden gecontroleerd." }, 503);
  return rateLimit.data === true ? null : json({ error: "Te veel wijzigingen aan accounts. Probeer het later opnieuw." }, 429);
}

/** Creates a contractor or client portal account that signs in with a name and a PIN. */
export async function POST(request: Request) {
  const context = await caller(request);
  if ("error" in context) return context.error;
  const input = pinAccountCreateSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: input.error.issues[0]?.message ?? "Controleer de gegevens." }, 400);
  const { userClient, adminClient } = context;

  const permission = await userClient.rpc("can_manage_organization_members", { p_organization_id: input.data.organizationId });
  if (permission.error || permission.data !== true) return json({ error: "Alleen een beheerder kan portaalaccounts aanmaken." }, 403);

  const refused = await limited(context);
  if (refused) return refused;

  const created = await adminClient.auth.admin.createUser({
    email: pinAccountEmail(randomUUID()),
    // Nobody knows this password: the account only signs in through the PIN route.
    password: randomBytes(32).toString("base64url"),
    email_confirm: true,
    user_metadata: { display_name: input.data.loginName.trim(), account_type: "pin_portal" },
  });
  if (created.error || !created.data.user) return json({ error: "Het account kon niet worden aangemaakt." }, 502);

  const provisioned = await userClient.rpc("create_pin_account", {
    p_organization_id: input.data.organizationId,
    p_project_id: input.data.projectId,
    p_user_id: created.data.user.id,
    p_login_name: input.data.loginName,
    p_pin: input.data.pin,
    p_role_code: input.data.roleCode,
    p_party_id: input.data.partyId,
  });
  if (provisioned.error) {
    await adminClient.auth.admin.deleteUser(created.data.user.id);
    const message = provisioned.error.code === "23505"
      ? "Deze naam is al in gebruik. Kies een andere naam."
      : provisioned.error.code === "42501"
        ? "Alleen een beheerder kan portaalaccounts aanmaken."
        : "Het account is niet aangemaakt. Controleer project, organisatie en rol.";
    return json({ error: message }, provisioned.error.code === "23505" ? 409 : provisioned.error.code === "42501" ? 403 : 400);
  }
  return json({ account: provisioned.data }, 201);
}

/** Sets a new PIN; this also lifts a lock after too many wrong attempts. */
export async function PATCH(request: Request) {
  const context = await caller(request);
  if ("error" in context) return context.error;
  const input = pinAccountPinSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: input.error.issues[0]?.message ?? "Controleer de pincode." }, 400);
  const refused = await limited(context);
  if (refused) return refused;
  const result = await context.userClient.rpc("set_pin_account_pin", { p_user_id: input.data.userId, p_pin: input.data.pin });
  if (result.error) {
    return json({ error: result.error.code === "42501" ? "Alleen een beheerder kan een pincode wijzigen." : "De pincode kon niet worden gewijzigd." },
      result.error.code === "42501" ? 403 : 400);
  }
  return json({ ok: true });
}
