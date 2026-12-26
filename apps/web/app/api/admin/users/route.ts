import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { caller, json, limited } from "@/lib/auth/admin-request";
import { owesSecondStep } from "@/lib/auth/second-step.mjs";
import { internalUserInviteSchema } from "@/lib/forms/users";

export const dynamic = "force-dynamic";

const secondStepResetSchema = z.object({ organizationId: z.uuid(), userId: z.uuid() });

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!supabaseUrl || !publishableKey || !secretKey) {
    return json({ error: "De beveiligde uitnodigingsservice is niet geconfigureerd." }, 503);
  }

  const authorization = request.headers.get("authorization") ?? "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!accessToken) return json({ error: "Aanmelden is vereist." }, 401);

  const input = internalUserInviteSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return json({ error: input.error.issues[0]?.message ?? "Controleer de uitnodigingsgegevens." }, 400);
  }

  const validationClient = createClient(supabaseUrl, publishableKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  const userResult = await validationClient.auth.getUser(accessToken);
  if (userResult.error || !userResult.data.user) return json({ error: "Je sessie is verlopen." }, 401);

  const userClient = createClient(supabaseUrl, publishableKey, {
    accessToken: async () => accessToken,
  });

  const permissionResult = await userClient.rpc("can_manage_organization_members", {
    p_organization_id: input.data.organizationId,
  });
  if (permissionResult.error || permissionResult.data !== true) {
    return json({ error: "Alleen een organisatiebeheerder kan accounts uitnodigen." }, 403);
  }

  const rateLimitResult = await userClient.rpc("consume_security_rate_limit", {
    p_action_code: "admin_invite",
    p_max_requests: 10,
    p_window_minutes: 60,
  });
  if (rateLimitResult.error) {
    return json({ error: "De beveiligde uitnodigingslimiet kon niet worden gecontroleerd." }, 503);
  }
  if (rateLimitResult.data !== true) {
    return Response.json(
      { error: "Er zijn te veel uitnodigingen verstuurd. Probeer het over een uur opnieuw." },
      { status: 429, headers: { "cache-control": "no-store", "retry-after": "3600" } },
    );
  }

  const roleResult = await userClient
    .from("roles")
    .select("scope")
    .eq("organization_id", input.data.organizationId)
    .eq("code", input.data.roleCode)
    .maybeSingle();
  if (roleResult.error || !roleResult.data) return json({ error: "De geselecteerde rol bestaat niet." }, 400);
  if (roleResult.data.scope === "project" && !input.data.projectId) {
    return json({ error: "Kies een project voor deze projectrol." }, 400);
  }
  if (roleResult.data.scope === "organization" && input.data.projectId) {
    return json({ error: "Een organisatierol kan niet aan één project worden beperkt." }, 400);
  }

  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  });
  const redirectTo = new URL("/supervisie", request.url).toString();
  const inviteResult = await adminClient.auth.admin.inviteUserByEmail(input.data.email.trim().toLowerCase(), {
    redirectTo,
    data: {
      display_name: input.data.displayName.trim(),
      account_type: roleResult.data.scope === "project" ? "project_user" : "organization_user",
      internal_access: roleResult.data.scope === "organization",
      must_set_password: true,
    },
  });
  if (inviteResult.error || !inviteResult.data.user) {
    const duplicate = /already|registered|exists/i.test(inviteResult.error?.message ?? "");
    return json({
      error: duplicate
        ? "Voor dit e-mailadres bestaat al een account."
        : "De uitnodigingsmail kon niet worden verzonden.",
    }, duplicate ? 409 : 502);
  }

  const provisionResult = await userClient.rpc("provision_internal_user", {
    p_organization_id: input.data.organizationId,
    p_user_id: inviteResult.data.user.id,
    p_display_name: input.data.displayName.trim(),
    p_role_code: input.data.roleCode,
    p_project_id: input.data.projectId || null,
  });
  if (provisionResult.error) {
    await adminClient.auth.admin.deleteUser(inviteResult.data.user.id);
    return json({ error: "Het account is niet aangemaakt omdat de projectrechten niet konden worden vastgelegd." }, 500);
  }

  return json({ invitation: provisionResult.data }, 201);
}

/** Removes the authenticator of somebody else, for a lost phone. */
export async function PATCH(request: Request) {
  const context = await caller(request);
  if ("error" in context) return context.error;
  const input = secondStepResetSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: "Controleer de gegevens." }, 400);
  const { userClient, adminClient, user, accessToken } = context;
  // A stolen password of an administrator may not take the second step off other accounts.
  if (owesSecondStep({ user, access_token: accessToken })) return json({ error: "Bevestig eerst je eigen tweestapsverificatie." }, 403);

  const permission = await userClient.rpc("can_reset_second_step", { p_organization_id: input.data.organizationId, p_user_id: input.data.userId });
  if (permission.error || permission.data !== true) {
    return json({ error: "Je kunt de tweestapsverificatie van deze persoon niet resetten." }, 403);
  }
  const refused = await limited(context);
  if (refused) return refused;

  const factors = await adminClient.auth.admin.mfa.listFactors({ userId: input.data.userId });
  if (factors.error) return json({ error: "De tweestapsverificatie kon niet worden gereset." }, 502);
  if (!factors.data.factors.length) return json({ error: "Deze persoon heeft geen tweestapsverificatie ingesteld." }, 409);

  // Written first: a removed authenticator cannot be put back, so there is never a reset without a line in the history.
  const audit = await adminClient.from("audit_events").insert({
    organization_id: input.data.organizationId,
    actor_user_id: user.id,
    operation: "DELETE",
    table_name: "mfa_factors",
    record_id: input.data.userId,
    old_values: { factors: factors.data.factors.length },
    new_values: { second_step_reset: true },
  });
  if (audit.error) return json({ error: "De tweestapsverificatie kon niet worden gereset." }, 500);
  for (const factor of factors.data.factors) {
    const removed = await adminClient.auth.admin.mfa.deleteFactor({ id: factor.id, userId: input.data.userId });
    if (removed.error) return json({ error: "De tweestapsverificatie kon niet worden gereset." }, 502);
  }
  return json({ ok: true });
}
