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

/**
 * What a role gives by default, per role code, [English, Dutch] (default_operational_role_permissions in the
 * database). A role somebody made up has no line: its name is all this app knows about it.
 */
export const roleAccess: Record<string, [string, string]> = {
  external_guest: ["No access to the project. Only opens links you send.", "Geen toegang tot het project. Opent alleen links die je stuurt."],
  contractor: ["Contractor portal: sees and answers what is assigned to the own company.", "Aannemersportaal: ziet en beantwoordt wat aan het eigen bedrijf is toegewezen."],
  contractor_admin: ["Responds to assigned tasks and submits evidence", "Reageert op toegewezen taken en levert bewijs aan"],
  contractor_representative: ["Responds to assigned tasks and submits evidence", "Reageert op toegewezen taken en levert bewijs aan"],
  contractor_readonly: ["Only reads assigned tasks", "Leest alleen toegewezen taken"],
  client: [
    "Reads all records, photos and reports of this project, also the internal ones, signs reports and decides on submissions. To show only what you share, choose a client portal role.",
    "Leest alle registraties, foto's en rapporten van dit project, ook de interne, tekent rapporten en beslist over indieningen. Kies een portaalrol voor de opdrachtgever om alleen te tonen wat je deelt.",
  ],
  client_viewer: ["Sees project status, reports, photos and documents", "Ziet projectstatus, rapporten, foto's en documenten"],
  client_reviewer: ["Also comments and asks for clarification", "Kan ook opmerkingen plaatsen en verduidelijking vragen"],
  client_approver: ["Also approves or rejects items routed to the client", "Kan ook goedkeuren of afwijzen wat naar de opdrachtgever gaat"],
  client_admin: ["Also comments and asks for clarification", "Kan ook opmerkingen plaatsen en verduidelijking vragen"],
  supervisor: ["Records, inspections, actions and reports of this project.", "Registraties, inspecties, acties en rapporten van dit project."],
  lead_supervisor: [
    "As a supervisor, and also reviews inspections, verifies issues, reviews documents and sends reports.",
    "Doet wat een supervisor doet en beoordeelt ook inspecties, verifieert issues, beoordeelt documenten en verstuurt rapporten.",
  ],
  project_manager: ["As a lead supervisor, and also sets up the project (rules, buildings, companies) and manages the notifications.", "Doet wat een lead supervisor doet en richt ook het project in (regels, gebouwen, bedrijven) en beheert de meldingen."],
  quality_hse_manager: [
    "Manages checklists, inspections, issues and HSE, and verifies them. Does not send reports.",
    "Beheert checklists, inspecties, issues en HSE en verifieert ze. Verstuurt geen rapporten.",
  ],
};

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
