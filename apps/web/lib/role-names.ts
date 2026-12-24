import type { InternalAccessSnapshot } from "@/lib/supabase/data";

/** The system roles are stored under their Dutch name. A name somebody made up keeps its own words. */
const english: Record<string, string> = {
  "Organisatiebeheerder": "Organization administrator",
  "Supervisor / inspecteur": "Supervisor / inspector",
  "Lead supervisor": "Lead supervisor",
  "Projectleider": "Project manager",
  "HSE- of kwaliteitsmanager": "HSE or quality manager",
  "Uitvoerder / aannemer": "Contractor",
  "Aannemer · beheerder": "Contractor · administrator",
  "Aannemer · vertegenwoordiger": "Contractor · representative",
  "Aannemer · alleen lezen": "Contractor · read only",
  "Opdrachtgever": "Client",
  "Opdrachtgever · lezer": "Client · viewer",
  "Opdrachtgever · beoordelaar": "Client · reviewer",
  "Opdrachtgever · goedkeurder": "Client · approver",
  "Opdrachtgever · beheerder": "Client · administrator",
  "Externe gast": "External guest",
};

export const roleName = (name: string | null | undefined, language: "en" | "nl") =>
  language === "en" ? english[name ?? ""] ?? name ?? "" : name ?? "";

export function accessInLanguage(access: InternalAccessSnapshot, language: "en" | "nl"): InternalAccessSnapshot {
  return {
    ...access,
    roles: access.roles.map((role) => ({ ...role, name: roleName(role.name, language) })),
    members: access.members.map((member) => ({
      ...member,
      organizationRoles: member.organizationRoles.map((role) => ({ ...role, name: roleName(role.name, language) })),
      projectRoles: member.projectRoles.map((role) => ({ ...role, roleName: roleName(role.roleName, language) })),
    })),
  };
}
