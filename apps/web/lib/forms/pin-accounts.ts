import { z } from "zod";

/** The generated address of a PIN account: it never receives mail (.invalid is reserved, RFC 2606). */
export const pinAccountDomain = "pin.codeco.invalid";
export const pinAccountEmail = (id: string) => `pin-${id}@${pinAccountDomain}`;
export const isPinAccountEmail = (email: string | null | undefined) => Boolean(email?.endsWith(`@${pinAccountDomain}`));

const pin = z.string().regex(/^[0-9]{4,8}$/, "De pincode heeft 4 tot 8 cijfers.");
const loginName = z.string().trim().min(2, "De naam heeft minimaal 2 tekens.").max(60, "De naam heeft maximaal 60 tekens.");

export const portalPinRoles = [
  "contractor_representative",
  "contractor_readonly",
  "contractor_admin",
  "client_viewer",
  "client_reviewer",
  "client_approver",
  "client_admin",
] as const;

export const pinAccountCreateSchema = z.object({
  organizationId: z.uuid(),
  projectId: z.uuid(),
  partyId: z.uuid("Kies de organisatie."),
  roleCode: z.enum(portalPinRoles, "Kies een portaalrol."),
  loginName,
  pin,
});

export const pinAccountPinSchema = z.object({ userId: z.uuid(), pin });

export const pinLoginSchema = z.object({ loginName, pin });

export type PinAccountCreateAnswers = z.infer<typeof pinAccountCreateSchema>;
