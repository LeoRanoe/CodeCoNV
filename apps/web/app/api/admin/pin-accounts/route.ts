import { randomBytes, randomUUID } from "node:crypto";
import { caller, json, limited } from "@/lib/auth/admin-request";
import { pinAccountCreateSchema, pinAccountPinSchema, pinAccountEmail } from "@/lib/forms/pin-accounts";

export const dynamic = "force-dynamic";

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
