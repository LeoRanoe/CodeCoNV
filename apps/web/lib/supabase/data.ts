import type { Session, SupabaseClient, User } from "@supabase/supabase-js";
import {
  getProjectStartAutomation,
  type DailyCloseoutAnswers,
  type ProjectStartAnswers,
} from "@/lib/forms/daily-report";
import type { InternalUserInviteAnswers } from "@/lib/forms/users";
import { projectCodeInUse } from "@/lib/forms/workspace";
import { validAccessToken } from "@/lib/supabase/access-token";
import { dayReportFixed, dayReportFixedMessage } from "@/lib/forms/day-log-rules";
import { pageAll, type PageQuery } from "@/lib/supabase/page-all.mjs";
import { isSettledStatus, settledStatuses } from "@/lib/actions/action-center.mjs";
import { worklistRegisterTypes } from "@/lib/actions/open-work.mjs";

export type WorkspaceBuilding = {
  id: string;
  code: string;
  name: string;
  description: string;
  progress: number | null;
  openIssues: number;
  issueCount: number;
  ncrCount: number;
  inspectionCount: number;
  technicalInstructionCount: number;
  changeOrderCount: number;
  agreementCount: number;
  photoCount: number;
  todayPlannedWork: string[];
};

export type WorkspaceProject = {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  location: string;
  client: string;
  progress: number | null;
  openIssues: number;
  /** Undefined in a workspace copy saved by an older version of the app. */
  openCriticalFindings?: number;
  issueCount: number;
  ncrCount: number;
  inspectionCount: number;
  technicalInstructionCount: number;
  changeOrderCount: number;
  agreementCount: number;
  buildings: WorkspaceBuilding[];
};

export type WorkspaceOrganization = {
  id: string;
  name: string;
  slug: string;
};

export type PutAwayProject = { id: string; code: string; name: string; state: "completed" | "archived" | "deleted"; deletedAt: string | null };

export type WorkspaceSnapshot = {
  user: User;
  profileName: string;
  organizations: WorkspaceOrganization[];
  projects: WorkspaceProject[];
  canBootstrapOrganization: boolean;
  manageableOrganizationIds: string[];
  /** Finished, archived and deleted projects, for who may bring them back. Undefined in a copy saved by an older version. */
  putAwayProjects?: PutAwayProject[];
  _offlineCached?: boolean;
  _offlineSavedAt?: string;
};

export type InternalRole = {
  id: string;
  code: string;
  name: string;
  scope: "organization" | "project";
};

export type InternalMember = {
  userId: string;
  email: string;
  displayName: string | null;
  membershipStatus: "invited" | "active" | "suspended" | "revoked";
  accessStatus: "invited" | "active";
  organizationRoles: Array<{ code: string; name: string }>;
  projectRoles: Array<{
    projectId: string;
    projectName: string;
    roleCode: string;
    roleName: string;
  }>;
};

export type InternalAccessSnapshot = {
  roles: InternalRole[];
  members: InternalMember[];
};

export type ProjectParty = {
  id: string;
  name: string;
  type: string;
};

export type ProjectAction = {
  id: string;
  action_number: string;
  title: string;
  description: string | null;
  due_at: string | null;
  priority: "low" | "normal" | "high" | "critical";
  status: "open" | "accepted" | "in_progress" | "ready_for_verification" | "verified" | "cancelled";
  building_id: string | null;
  location_node_id: string | null;
  owner_user_id: string | null;
  owner_party_id: string | null;
  closure_reason: string | null;
  created_at: string;
  updated_at: string;
  /** Corrective, preventive or follow-up (202611220002). */
  action_category?: "corrective" | "preventive" | "follow_up" | null;
};

export type ActionUpdate = {
  id: string;
  action_id: string;
  update_type: "created" | "status" | "comment" | "evidence";
  message: string;
  from_status: string | null;
  to_status: string | null;
  created_by: string;
  created_at: string;
};

export type ProjectNotification = {
  id: string;
  notification_type: string;
  title: string;
  body: string;
  source_type: string | null;
  source_id: string | null;
  due_at: string | null;
  read_at: string | null;
  email_status: "pending" | "sending" | "sent" | "failed" | "skipped";
  email_sent_at: string | null;
  push_status: "pending" | "sending" | "sent" | "failed" | "skipped";
  push_sent_at: string | null;
  created_at: string;
};

export type ProjectDaySnapshot = {
  report: Record<string, unknown> | null;
  /** For the number shown before the report exists. */
  reportPrefix?: string;
  startChecks: Array<Record<string, unknown>>;
  closeouts: Array<Record<string, unknown>>;
  registrations: Array<Record<string, unknown>>;
  attendance: Array<Record<string, unknown>>;
  parties: ProjectParty[];
  actions: ProjectAction[];
  actionUpdates: ActionUpdate[];
  _offlineCached?: boolean;
  _offlineSavedAt?: string;
};

export type NewBuilding = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: string;
};

export type AttendanceInput = {
  partyId: string;
  discipline: string;
  count: number;
  shiftStart: string;
  shiftEnd: string;
  /** The gang within the organisation, when the project works with named crews (§4.3). */
  crew?: string;
  /** Present on a recorded site visit; a counted crew has no name (§4.3). */
  visitorName?: string;
  entryType?: "workforce" | "visitor";
  /** Why today's manning deviates from the plan or from the last workday (§4.3). */
  notes?: string;
  /** Shift, attendance status and competency status of the specification's Workforce form. */
  spec?: Record<string, string>;
};

function fail(error: { message: string; code?: string; status?: number; name?: string } | null) {
  // Keep the SQLSTATE so the screen can explain the failure (lib/user-facing-error.ts), and the
  // HTTP status and name so a refused session can be told from an unreachable server.
  if (error) throw Object.assign(new Error(error.message), { code: error.code, status: error.status, name: error.name === "AuthApiError" ? "AuthApiError" : "Error" });
}

function schemaColumnMissing(error: { message: string } | null, column: string) {
  const message = error?.message.toLowerCase() ?? "";
  return message.includes(column.toLowerCase()) && message.includes("does not exist");
}

function rpcSignatureMissing(error: { message: string } | null, functionName: string) {
  const message = error?.message.toLowerCase() ?? "";
  return message.includes(functionName.toLowerCase())
    && (message.includes("schema cache") || message.includes("could not find the function"));
}

async function currentUser(client: SupabaseClient) {
  const { data, error } = await client.auth.getUser();
  fail(error);
  if (!data.user) throw new Error("Je sessie is verlopen. Meld je opnieuw aan.");
  return data.user;
}

export function reportDateInSuriname(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "America/Paramaribo",
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function surinameLocalDateTimeToIso(value: string) {
  const normalized = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(normalized)) {
    throw new Error("Kies een geldige datum en tijd.");
  }
  const parsed = new Date(`${normalized}-03:00`);
  if (Number.isNaN(parsed.getTime())) throw new Error("Kies een geldige datum en tijd.");
  return parsed.toISOString();
}

/**
 * The permission checks do not change between two saves. Every save refreshes the workspace,
 * and each refresh used to repeat them (2 + 4 calls per save in the QA sweep).
 */
const PERMISSION_CACHE_MS = 60_000;
const permissionChecks = new Map<string, { at: number; value: Promise<unknown> }>();

function cachedPermissionCheck<T>(key: string, load: () => PromiseLike<{ data: T; error: { message: string; code?: string; status?: number; name?: string } | null }>) {
  const hit = permissionChecks.get(key);
  if (hit && Date.now() - hit.at < PERMISSION_CACHE_MS) return hit.value as Promise<{ data: T; error: null }>;
  const value = Promise.resolve(load()).then((result) => {
    // A failed check is never kept, so the next refresh asks again.
    if (result.error) permissionChecks.delete(key);
    return result;
  });
  permissionChecks.set(key, { at: Date.now(), value });
  return value as Promise<{ data: T; error: null }>;
}

export async function loadWorkspace(client: SupabaseClient): Promise<WorkspaceSnapshot> {
  const user = await currentUser(client);
  const [membershipResult, bootstrapResult] = await Promise.all([
    client
      .from("organization_memberships")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("status", "active"),
    cachedPermissionCheck(`bootstrap:${user.id}`, () => client.rpc("can_bootstrap_organization")),
  ]);
  fail(membershipResult.error);
  fail(bootstrapResult.error);

  const organizationIds = Array.from(new Set((membershipResult.data ?? []).map((row) => row.organization_id as string)));
  if (organizationIds.length === 0) {
    return {
      user,
      profileName: String(user.user_metadata?.display_name ?? user.email?.split("@")[0] ?? "Gebruiker"),
      organizations: [],
      projects: [],
      canBootstrapOrganization: Boolean(bootstrapResult.data),
      manageableOrganizationIds: [],
    };
  }

  const [organizationResult, profileResult, projectResult] = await Promise.all([
    client.from("organizations").select("id,name,slug").in("id", organizationIds).order("name"),
    client.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    client
      .from("projects")
      .select("id,organization_id,code,name,location,client_name,status,deleted_at,deleted_code")
      .in("organization_id", organizationIds)
      .order("name"),
  ]);
  fail(organizationResult.error);
  fail(profileResult.error);
  fail(projectResult.error);

  const manageResults = await Promise.all(
    organizationIds.map(async (organizationId) => {
      const result = await cachedPermissionCheck(`manage:${user.id}:${organizationId}`, () => client.rpc("can_manage_organization_members", { p_organization_id: organizationId }));
      fail(result.error);
      return result.data ? organizationId : null;
    }),
  );

  const isPutAway = (row: { status: unknown }) => row.status === "completed" || row.status === "archived";
  const projectRows = (projectResult.data ?? []).filter((row) => !isPutAway(row));
  const projectIds = projectRows.map((row) => row.id as string);
  const today = reportDateInSuriname();
  const todayStart = new Date(`${today}T00:00:00-03:00`).toISOString();
  const tomorrow = new Date(`${today}T00:00:00-03:00`);
  tomorrow.setDate(tomorrow.getDate() + 1);
  // One project list reads every row of all the user's projects; a single request would stop at
  // the API's 1000-row limit and silently under-count the busiest project.
  const paged = (query: PageQuery) => pageAll(query, 100_000);
  const [buildingResult, actionResult, progressResult, findingResult, inspectionResult, registerResult, visualResult, dayStartResult, worklistRegisterResult] = projectIds.length
    ? await Promise.all([
        paged((from, to) => client
          .from("buildings")
          .select("id,project_id,code,name,description,status")
          .in("project_id", projectIds)
          .eq("status", "active")
          .order("name")
          .order("id").range(from, to)),
        paged((from, to) => client
          .from("actions")
          .select("project_id,building_id,status")
          .in("project_id", projectIds)
          .in("status", ["open", "accepted", "in_progress", "ready_for_verification"])
          .order("id").range(from, to)),
        paged((from, to) => client
          .from("day_closeouts")
          .select("project_id,building_id,progress_percent,created_at")
          .not("progress_percent", "is", null)
          .in("project_id", projectIds)
          .order("created_at", { ascending: false })
          .order("id").range(from, to)),
        paged((from, to) => client
          .from("findings")
          .select("project_id,building_id,finding_type,status,severity")
          .in("project_id", projectIds)
          .in("status", ["draft", "open", "assigned", "in_progress", "ready_for_verification", "rejected", "reopened"])
          .order("id").range(from, to)),
        paged((from, to) => client
          .from("inspections")
          .select("project_id,building_id,status")
          .in("project_id", projectIds)
          .neq("status", "cancelled")
          .order("id").range(from, to)),
        paged((from, to) => client
          .from("project_register_entries")
          .select("project_id,building_id,register_type,status")
          .in("project_id", projectIds)
          .in("register_type", ["technical_instruction", "site_instruction", "change_order", "variation", "agreement"])
          .neq("status", "cancelled")
          .order("id").range(from, to)),
        paged((from, to) => client
          .from("visual_captures")
          .select("project_id,building_id")
          .in("project_id", projectIds)
          .eq("status", "active")
          .order("id").range(from, to)),
        paged((from, to) => client
          .from("day_start_checks")
          .select("project_id,building_id,planned_work,created_at")
          .in("project_id", projectIds)
          .gte("created_at", todayStart)
          .lt("created_at", tomorrow.toISOString())
          .order("id").range(from, to)),
        // Registers that are somebody's turn to act, for the open-work count below.
        paged((from, to) => client
          .from("project_register_entries")
          .select("project_id,building_id,register_type,status,due_at")
          .in("project_id", projectIds)
          .or(`due_at.not.is.null,register_type.in.(${worklistRegisterTypes.join(",")})`)
          .not("status", "in", `(${settledStatuses.join(",")})`)
          .order("id").range(from, to)),
      ])
    : [
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
        { data: [], error: null },
      ];
  fail(buildingResult.error);
  fail(actionResult.error);
  fail(progressResult.error);
  fail(findingResult.error);
  fail(inspectionResult.error);
  fail(registerResult.error);
  fail(visualResult.error);
  fail(dayStartResult.error);
  fail(worklistRegisterResult.error);

  const progressByProject = new Map<string, number>();
  for (const row of progressResult.data ?? []) {
    const projectId = row.project_id as string;
    if (!progressByProject.has(projectId)) progressByProject.set(projectId, Number(row.progress_percent));
  }

  const projects: WorkspaceProject[] = projectRows.map((project) => {
    const projectId = project.id as string;
    const progress = progressByProject.get(projectId) ?? null;
    const findings = (findingResult.data ?? []).filter((row) => row.project_id === projectId);
    // "Open actions" is what the action centre lists for the project: its actions, its open
    // findings/NCRs and the registers waiting on somebody, not only the actions table.
    const openIssues = (actionResult.data ?? []).filter((row) => row.project_id === projectId).length
      + findings.filter((row) => !isSettledStatus(row.status)).length
      + (worklistRegisterResult.data ?? []).filter((row) => row.project_id === projectId).length;
    const registers = (registerResult.data ?? []).filter((row) => row.project_id === projectId);
    return {
      id: projectId,
      organizationId: project.organization_id as string,
      name: String(project.name),
      code: String(project.code),
      location: String(project.location),
      client: String(project.client_name ?? "Niet ingesteld"),
      progress,
      openIssues,
      openCriticalFindings: findings.filter((row) => row.severity === "critical" && !isSettledStatus(row.status)).length,
      issueCount: findings.filter((row) => row.finding_type !== "ncr").length,
      ncrCount: findings.filter((row) => row.finding_type === "ncr").length,
      inspectionCount: (inspectionResult.data ?? []).filter((row) => row.project_id === projectId).length,
      technicalInstructionCount: registers.filter((row) => ["technical_instruction", "site_instruction"].includes(String(row.register_type))).length,
      changeOrderCount: registers.filter((row) => ["change_order", "variation"].includes(String(row.register_type))).length,
      agreementCount: registers.filter((row) => row.register_type === "agreement").length,
      buildings: (buildingResult.data ?? [])
        .filter((building) => building.project_id === projectId)
        .map((building) => {
          const buildingId = building.id as string;
          const buildingFindings = (findingResult.data ?? []).filter((row) => row.building_id === buildingId);
          const buildingRegisters = (registerResult.data ?? []).filter((row) => row.building_id === buildingId);
          const latestProgress = (progressResult.data ?? []).find((row) => row.building_id === buildingId);
          return {
            id: buildingId,
            code: String(building.code),
            name: String(building.name),
            description: String(building.description ?? "Projectgebouw"),
            // A building without an entered progress has none; it does not borrow the project's.
            progress: latestProgress ? Number(latestProgress.progress_percent) : null,
            openIssues: (actionResult.data ?? []).filter((row) => row.building_id === buildingId).length
              + buildingFindings.filter((row) => !isSettledStatus(row.status)).length
              + (worklistRegisterResult.data ?? []).filter((row) => row.building_id === buildingId).length,
            issueCount: buildingFindings.filter((row) => row.finding_type !== "ncr").length,
            ncrCount: buildingFindings.filter((row) => row.finding_type === "ncr").length,
            inspectionCount: (inspectionResult.data ?? []).filter((row) => row.building_id === buildingId).length,
            technicalInstructionCount: buildingRegisters.filter((row) => ["technical_instruction", "site_instruction"].includes(String(row.register_type))).length,
            changeOrderCount: buildingRegisters.filter((row) => ["change_order", "variation"].includes(String(row.register_type))).length,
            agreementCount: buildingRegisters.filter((row) => row.register_type === "agreement").length,
            photoCount: (visualResult.data ?? []).filter((row) => row.building_id === buildingId).length,
            todayPlannedWork: (dayStartResult.data ?? []).filter((row) => row.building_id === buildingId).map((row) => String(row.planned_work)),
          };
        }),
    };
  });

  return {
    user,
    profileName: String(profileResult.data?.display_name ?? user.user_metadata?.display_name ?? user.email?.split("@")[0] ?? "Gebruiker"),
    organizations: (organizationResult.data ?? []).map((organization) => ({
      id: organization.id as string,
      name: String(organization.name),
      slug: String(organization.slug),
    })),
    projects,
    canBootstrapOrganization: Boolean(bootstrapResult.data),
    manageableOrganizationIds: manageResults.filter((organizationId): organizationId is string => Boolean(organizationId)),
    putAwayProjects: (projectResult.data ?? [])
      .filter((row) => isPutAway(row) && manageResults.includes(row.organization_id as string))
      .map((row) => ({
        id: row.id as string,
        code: String(row.deleted_code ?? row.code),
        name: String(row.name),
        state: row.deleted_at ? "deleted" as const : row.status as "completed" | "archived",
        deletedAt: row.deleted_at as string | null,
      })),
  };
}

export async function loadInternalAccess(
  client: SupabaseClient,
  organizationId: string,
): Promise<InternalAccessSnapshot> {
  const result = await client.rpc("list_internal_access", { p_organization_id: organizationId });
  fail(result.error);
  const data = result.data as Partial<InternalAccessSnapshot> | null;
  return {
    roles: Array.isArray(data?.roles) ? data.roles : [],
    members: Array.isArray(data?.members) ? data.members : [],
  };
}

export async function setInternalUserAccessStatus(
  client: SupabaseClient,
  organizationId: string,
  userId: string,
  nextStatus: "active" | "suspended" | "revoked",
  reason: string,
) {
  const result = await client.rpc("set_internal_user_access_status", {
    p_organization_id: organizationId,
    p_user_id: userId,
    p_next_status: nextStatus,
    p_reason: reason,
  });
  fail(result.error);
  return result.data;
}

export async function setUserProjectRole(
  client: SupabaseClient,
  input: { organizationId: string; userId: string; projectId: string; roleCode: string; reason: string },
) {
  const result = await client.rpc("set_user_project_role", {
    p_organization_id: input.organizationId,
    p_user_id: input.userId,
    p_project_id: input.projectId,
    p_role_code: input.roleCode,
    p_reason: input.reason,
  });
  if (rpcSignatureMissing(result.error, "set_user_project_role")) {
    const response = await fetch("/api/admin/project-role", {
      method: "POST",
      headers: {
        authorization: `Bearer ${await validAccessToken(client)}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(input),
    });
    const body = await response.json().catch(() => null) as { error?: string; result?: unknown } | null;
    if (!response.ok) throw new Error(body?.error ?? "De projectrechten konden niet worden aangepast.");
    return body?.result;
  }
  fail(result.error);
  return result.data;
}

/** Gives somebody who already has an account a role in one more project of the organisation. */
export async function addMemberToProject(
  client: SupabaseClient,
  input: { organizationId: string; userId: string; displayName: string; projectId: string; roleCode: string },
) {
  // The function wakes a suspended or revoked account and puts a second role next to an existing one, so an old list on
  // screen may not decide: read the access again first.
  const member = (await loadInternalAccess(client, input.organizationId)).members.find((item) => item.userId === input.userId);
  if (member?.membershipStatus !== "active" || member.projectRoles.some((role) => role.projectId === input.projectId)) {
    throw new Error("The access of this person was changed in the meantime. Reload the page and try again");
  }
  const result = await client.rpc("provision_internal_user", {
    p_organization_id: input.organizationId,
    p_user_id: input.userId,
    p_display_name: member.displayName || input.displayName,
    p_role_code: input.roleCode,
    p_project_id: input.projectId,
  });
  fail(result.error);
}

export async function inviteInternalUser(
  client: SupabaseClient,
  input: InternalUserInviteAnswers,
) {
  const accessToken = await validAccessToken(client);
  const response = await fetch("/api/admin/users", {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const data = await response.json().catch(() => null) as { error?: string; invitation?: unknown } | null;
  if (!response.ok) throw new Error(data?.error ?? "De uitnodiging kon niet worden verzonden.");
  return data?.invitation;
}

/** Everything that happened to one action, newest first. */
export async function loadActionUpdates(client: SupabaseClient, actionId: string) {
  const result = await client
    .from("action_updates")
    .select("id,action_id,update_type,message,from_status,to_status,created_by,created_at")
    .eq("action_id", actionId)
    .order("created_at", { ascending: false });
  fail(result.error);
  return (result.data ?? []) as ActionUpdate[];
}

export async function loadProjectDay(
  client: SupabaseClient,
  projectId: string,
  reportDate = reportDateInSuriname(),
): Promise<ProjectDaySnapshot> {
  // V5-02: the Workforce Record ID (<PROJECT>-WF-<YYYY>-<NNNN>) lives on the day report; older databases lack it.
  const reportQuery = (columns: string) => client.from("day_reports").select(columns).eq("project_id", projectId).eq("report_date", reportDate).maybeSingle();
  const reportColumns = "id,organization_id,project_id,report_date,report_number,status,completeness_percent,created_at,updated_at";
  const [firstReportResult, partyResult, actionResult, prefixResult] = await Promise.all([
    reportQuery(`${reportColumns},workforce_number`),
    client.from("parties").select("id,name,party_type").eq("project_id", projectId).eq("active", true).order("name"),
    pageAll((from, to) => client
      .from("actions")
      .select("id,action_number,title,description,due_at,priority,status,building_id,location_node_id,owner_user_id,owner_party_id,closure_reason,created_at,updated_at,action_category,source_type")
      .eq("project_id", projectId)
      .order("due_at", { ascending: true, nullsFirst: false }).order("id").range(from, to)),
    client.from("project_settings").select("report_prefix").eq("project_id", projectId).maybeSingle(),
  ]);
  // Only the number shown before a report exists depends on it; the server numbers the report itself.
  const reportPrefix = String(prefixResult.data?.report_prefix || "DR");
  const compatibleActionResult = schemaColumnMissing(actionResult.error, "location_node_id") || schemaColumnMissing(actionResult.error, "action_category")
    ? await pageAll((from, to) => client
        .from("actions")
        .select("id,action_number,title,description,due_at,priority,status,building_id,owner_user_id,owner_party_id,closure_reason,created_at,updated_at")
        .eq("project_id", projectId)
        .order("due_at", { ascending: true, nullsFirst: false }).order("id").range(from, to))
    : actionResult;
  const reportResult = schemaColumnMissing(firstReportResult.error, "workforce_number") ? await reportQuery(reportColumns) : firstReportResult;
  fail(reportResult.error);
  fail(partyResult.error);
  fail(compatibleActionResult.error);
  const actionRows = (compatibleActionResult.data ?? []).map((action) => ({
    ...action,
    location_node_id: "location_node_id" in action ? action.location_node_id : null,
  })) as ProjectAction[];
  const actionUpdateResult = actionRows.length
    ? await pageAll((from, to) => client
        .from("action_updates")
        .select("id,action_id,update_type,message,from_status,to_status,created_by,created_at")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false }).order("id").range(from, to))
    : { data: [], error: null };
  fail(actionUpdateResult.error);

  const report = reportResult.data as Record<string, unknown> | null;
  if (!report) {
    return {
      report: null,
      reportPrefix,
      startChecks: [],
      closeouts: [],
      registrations: [],
      attendance: [],
      parties: (partyResult.data ?? []).map((party) => ({ id: party.id as string, name: String(party.name), type: String(party.party_type) })),
      actions: actionRows,
      actionUpdates: (actionUpdateResult.data ?? []) as ActionUpdate[],
    };
  }

  const reportId = report.id as string;
  const [startResult, closeoutResult, registrationResult, attendanceResult] = await Promise.all([
    client.from("day_start_checks").select("*").eq("day_report_id", reportId),
    client.from("day_closeouts").select("*").eq("day_report_id", reportId),
    client
      .from("site_registrations")
      .select("id,registration_type,title,description,priority,occurred_at,status,building_id,location_node_id,created_by")
      .eq("day_report_id", reportId)
      .order("occurred_at", { ascending: false })
      .limit(100),
    client
      .from("attendance_entries")
      .select("id,party_id,discipline,shift_start,shift_end,headcount,building_id,entry_type,crew,visitor_name,notes,spec")
      .eq("day_report_id", reportId)
      .gt("headcount", 0)
      .order("created_at"),
  ]);
  const compatibleRegistrationResult = schemaColumnMissing(registrationResult.error, "location_node_id")
    ? await client
        .from("site_registrations")
        .select("id,registration_type,title,description,priority,occurred_at,status,building_id,created_by")
        .eq("day_report_id", reportId)
        .order("occurred_at", { ascending: false })
        .limit(100)
    : registrationResult;
  // Crew, visitors and the entry type arrive with a later migration. Before it has run the
  // day must still open, so the day falls back to the columns that were always there.
  const compatibleAttendanceResult = ["entry_type", "crew", "visitor_name", "spec"].some((column) => schemaColumnMissing(attendanceResult.error, column))
    ? await client
        .from("attendance_entries")
        .select("id,party_id,discipline,shift_start,shift_end,headcount,building_id,notes")
        .eq("day_report_id", reportId)
        .gt("headcount", 0)
        .order("created_at")
    : attendanceResult;
  fail(startResult.error);
  fail(closeoutResult.error);
  fail(compatibleRegistrationResult.error);
  fail(compatibleAttendanceResult.error);

  return {
    report,
    startChecks: (startResult.data ?? []) as Array<Record<string, unknown>>,
    closeouts: (closeoutResult.data ?? []) as Array<Record<string, unknown>>,
    registrations: (compatibleRegistrationResult.data ?? []).map((registration) => ({
      ...registration,
      location_node_id: "location_node_id" in registration ? registration.location_node_id : null,
    })) as Array<Record<string, unknown>>,
    attendance: (compatibleAttendanceResult.data ?? []) as Array<Record<string, unknown>>,
    parties: (partyResult.data ?? []).map((party) => ({ id: party.id as string, name: String(party.name), type: String(party.party_type) })),
    actions: actionRows,
    actionUpdates: (actionUpdateResult.data ?? []) as ActionUpdate[],
  };
}

export async function bootstrapOrganization(
  client: SupabaseClient,
  input: { name: string; slug: string; displayName: string },
) {
  const result = await client.rpc("bootstrap_organization", {
    p_name: input.name,
    p_slug: input.slug,
    p_display_name: input.displayName,
  });
  fail(result.error);
  return result.data;
}

export async function createProjectWorkspace(
  client: SupabaseClient,
  input: {
    organizationId: string;
    code: string;
    name: string;
    location: string;
    clientName: string;
    buildingCode: string;
    buildingName: string;
    additionalBuildings: string;
    locationLevels: string;
    contractorName: string;
    defaultLanguage: "en" | "nl";
    shiftStart: string;
    shiftEnd: string;
    reportPrefix: string;
    requiredLocationDepth: "building" | "floor" | "room" | "element";
    disciplines: string;
    lowDeadlineDays: number;
    mediumDeadlineDays: number;
    highDeadlineDays: number;
    criticalDeadlineDays: number;
    notificationLeadHours: number;
    reportHeader: string;
    reportFooter: string;
    enableWorkforce: boolean;
    enableInspections: boolean;
    enableQuality: boolean;
    enableHse: boolean;
    enableDocuments: boolean;
    enableVisualEvidence: boolean;
  },
) {
  const result = await client.rpc("create_project_workspace", {
    p_organization_id: input.organizationId,
    p_code: input.code,
    p_name: input.name,
    p_location: input.location,
    p_client_name: input.clientName,
    p_building_code: input.buildingCode,
    p_building_name: input.buildingName,
    p_contractor_name: input.contractorName,
  });
  fail(result.error);
  const workspace = result.data as { project_id: string; building_id: string; created: boolean };
  if (!workspace.created) {
    const existing = await client.from("project_settings").select("configuration_status,version,projects!inner(status)").eq("project_id", workspace.project_id).in("projects.status", ["draft", "active", "on_hold"]).maybeSingle();
    fail(existing.error);
    // A finished or archived project does not come back in the row: its code is in use as well.
    if (projectCodeInUse(workspace.created, existing.data)) throw new Error("A project with this code already exists. Use another code");
  }
  const user = await currentUser(client);
  const disciplines = input.disciplines.split("\n").map((value) => value.trim()).filter(Boolean);
  const settingsResult = await client
    .from("project_settings")
    .update({
      configuration_status: "setup",
      report_prefix: input.reportPrefix.trim().toUpperCase(),
      default_language: input.defaultLanguage,
      default_shift_start: input.shiftStart,
      default_shift_end: input.shiftEnd,
      notification_lead_hours: input.notificationLeadHours,
      disciplines,
      required_location_depth: input.requiredLocationDepth,
      finding_deadlines: {
        low: input.lowDeadlineDays,
        medium: input.mediumDeadlineDays,
        high: input.highDeadlineDays,
        critical: input.criticalDeadlineDays,
      },
      report_header: input.reportHeader.trim() || null,
      report_footer: input.reportFooter.trim() || null,
      modules: {
        attendance: input.enableWorkforce,
        inspections: input.enableInspections,
        quality: input.enableQuality,
        hse: input.enableHse,
        actions: true,
        documents: input.enableDocuments,
        visual_evidence: input.enableVisualEvidence,
      },
    })
    .eq("project_id", workspace.project_id);
  fail(settingsResult.error);

  const buildingRows: Array<{ id: string; code: string }> = [
    { id: workspace.building_id, code: input.buildingCode.trim().toUpperCase() },
  ];
  const existingBuildings = await client
    .from("buildings")
    .select("id,code")
    .eq("project_id", workspace.project_id);
  fail(existingBuildings.error);
  const existingByCode = new Map((existingBuildings.data ?? []).map((building) => [String(building.code).toUpperCase(), String(building.id)]));
  const includedBuildingIds = new Set(buildingRows.map((building) => building.id));
  for (const line of input.additionalBuildings.split("\n").map((value) => value.trim()).filter(Boolean)) {
    const [rawCode, ...nameParts] = line.split("|");
    const code = rawCode?.trim().toUpperCase();
    const name = nameParts.join("|").trim();
    if (!code || name.length < 2) continue;
    const existingId = existingByCode.get(code);
    const building = existingId
      ? { id: existingId }
      : await createBuilding(client, { projectId: workspace.project_id, code, name });
    existingByCode.set(code, building.id);
    if (!includedBuildingIds.has(building.id)) {
      buildingRows.push({ id: building.id, code });
      includedBuildingIds.add(building.id);
    }
  }

  const locationDefinitions = input.locationLevels.split("\n").map((line) => {
    const [type, code, name, parentCode] = line.split("|").map((value) => value.trim());
    return { type, code: code?.toUpperCase(), name, parentCode: parentCode?.toUpperCase() };
  }).filter((item) => ["zone", "floor", "room", "element", "work_package"].includes(item.type) && item.code && item.name?.length >= 2);

  for (const building of buildingRows) {
    const existingLocations = await client
      .from("location_nodes")
      .select("id,code")
      .eq("project_id", workspace.project_id)
      .eq("building_id", building.id);
    fail(existingLocations.error);
    const idsByCode = new Map((existingLocations.data ?? []).map((location) => [String(location.code).toUpperCase(), String(location.id)]));
    for (const [index, definition] of locationDefinitions.entries()) {
      if (idsByCode.has(definition.code)) continue;
      const inserted = await client.from("location_nodes").insert({
        organization_id: input.organizationId,
        project_id: workspace.project_id,
        building_id: building.id,
        parent_id: definition.parentCode ? idsByCode.get(definition.parentCode) ?? null : null,
        node_type: definition.type,
        code: definition.code,
        name: definition.name,
        sort_order: (index + 1) * 10,
        created_by: user.id,
      }).select("id").single();
      fail(inserted.error);
      if (!inserted.data) throw new Error("De projectlocatie kon niet worden aangemaakt.");
      idsByCode.set(definition.code, String(inserted.data.id));
    }
  }
  const activation = await client
    .from("project_settings")
    .update({ configuration_status: "active" })
    .eq("project_id", workspace.project_id);
  fail(activation.error);
  return workspace;
}

export async function createBuilding(
  client: SupabaseClient,
  input: { projectId: string; code: string; name: string; description?: string },
) {
  const result = await client.rpc("create_building", {
    p_project_id: input.projectId,
    p_code: input.code,
    p_name: input.name,
    p_description: input.description || null,
  });
  fail(result.error);
  return result.data as NewBuilding;
}

/** Gives a building the floors of another one. One insert: all of them or none. */
export async function copyFloors(client: SupabaseClient, input: { organizationId: string; projectId: string; buildingId: string; floors: Array<{ code: string; name: string }> }) {
  const user = await currentUser(client);
  const result = await client.from("location_nodes").insert(input.floors.map((floor, index) => ({
    organization_id: input.organizationId,
    project_id: input.projectId,
    building_id: input.buildingId,
    node_type: "floor",
    code: floor.code,
    name: floor.name,
    sort_order: (index + 1) * 10,
    created_by: user.id,
  })));
  fail(result.error);
}

/**
 * The colleagues work can be assigned to, for whoever may not read the company's member list. The same rule as
 * is_company_project_employee in the database: company staff, or one of CODECO's four project roles.
 */
export async function loadProjectEmployees(client: SupabaseClient, projectId: string): Promise<InternalMember[]> {
  const [people, roles] = await Promise.all([
    client.rpc("list_project_people", { p_project_id: projectId }),
    client.from("roles").select("name").eq("scope", "project").in("code", ["supervisor", "lead_supervisor", "project_manager", "quality_hse_manager"]),
  ]);
  fail(people.error);
  fail(roles.error);
  const employeeRoles = new Set((roles.data ?? []).map((role) => String(role.name)));
  return ((people.data ?? []) as Array<{ user_id: string; display_name: string; role_name: string | null; company_staff: boolean }>)
    .map((person) => ({ ...person, roleNames: (person.role_name ?? "").split(", ").filter(Boolean) }))
    .filter((person) => person.company_staff || person.roleNames.some((name) => employeeRoles.has(name)))
    .map((person) => ({
      userId: person.user_id,
      email: "",
      displayName: person.display_name,
      membershipStatus: "active",
      accessStatus: "active",
      organizationRoles: person.roleNames.map((name) => ({ code: "", name })),
      projectRoles: [],
    }));
}

export type PreviousWorkdayAttendance = {
  reportDate: string;
  rows: Array<{
    partyId: string;
    discipline: string;
    headcount: number;
    shiftStart: string;
    shiftEnd: string;
    crew?: string;
    spec?: Record<string, string>;
  }>;
};

/**
 * The crew of the last workday that actually had one, so the supervisor does not retype the
 * same twelve trades every morning. Days before it are walked back one by one: a project with
 * a public holiday or a rained-off day still has a sensible day to copy from.
 */
export async function loadPreviousWorkdayAttendance(
  client: SupabaseClient,
  projectId: string,
  beforeDate: string,
  buildingId?: string,
): Promise<PreviousWorkdayAttendance | null> {
  const reportResult = await client
    .from("day_reports")
    .select("id,report_date")
    .eq("project_id", projectId)
    .lt("report_date", beforeDate)
    .order("report_date", { ascending: false })
    .limit(14);
  fail(reportResult.error);
  for (const report of reportResult.data ?? []) {
    const read = (columns: string, includeType = true) => {
      const query = client
        .from("attendance_entries")
        .select(columns)
        .eq("day_report_id", report.id as string)
        .gt("headcount", 0);
      if (buildingId) query.eq("building_id", buildingId);
      if (includeType) query.eq("entry_type", "workforce");
      return query;
    };
    const withSpec = await read("party_id,discipline,shift_start,shift_end,headcount,crew,spec");
    const withCrew = schemaColumnMissing(withSpec.error, "spec")
      ? await read("party_id,discipline,shift_start,shift_end,headcount,crew")
      : withSpec;
    // Before the crew migration has run, yesterday can still be copied without its gangs.
    const attendanceResult = ["crew", "entry_type"].some((column) => schemaColumnMissing(withCrew.error, column))
      ? await read("party_id,discipline,shift_start,shift_end,headcount", false)
      : withCrew;
    fail(attendanceResult.error);
    const rows = ((attendanceResult.data ?? []) as unknown as Array<Record<string, unknown>>).map((row) => ({
      partyId: String(row.party_id),
      discipline: String(row.discipline),
      headcount: Number(row.headcount),
      shiftStart: String(row.shift_start).slice(0, 5),
      shiftEnd: String(row.shift_end).slice(0, 5),
      crew: row.crew ? String(row.crew) : undefined,
      spec: row.spec && typeof row.spec === "object" ? row.spec as Record<string, string> : undefined,
    }));
    if (rows.length) return { reportDate: String(report.report_date), rows };
  }
  return null;
}

export async function createOrGetReport(client: SupabaseClient, projectId: string, reportDate: string) {
  const result = await client.rpc("create_day_report", {
    p_project_id: projectId,
    p_report_date: reportDate,
    p_idempotency_key: `report:${projectId}:${reportDate}`,
  });
  fail(result.error);
  return result.data as Record<string, unknown>;
}

export async function saveProjectStart(
  client: SupabaseClient,
  input: {
    projectId: string;
    buildingId: string;
    locationNodeId?: string;
    answers: ProjectStartAnswers;
    reportDate?: string;
  },
) {
  const user = await currentUser(client);
  const reportDate = input.reportDate ?? reportDateInSuriname();
  let report = await createOrGetReport(client, input.projectId, reportDate);
  if (dayReportFixed(report.status)) throw new Error(dayReportFixedMessage);
  const reportId = report.id as string;
  const payload = {
    organization_id: report.organization_id,
    project_id: input.projectId,
    building_id: input.buildingId,
    day_report_id: reportId,
    weather_condition: input.answers.weatherCondition,
    temperature_c: input.answers.temperatureC,
    wind_condition: input.answers.windCondition,
    shift_start: input.answers.shiftStart,
    shift_end: input.answers.shiftEnd,
    planned_work: input.answers.plannedWork,
    expected_workers: input.answers.expectedWorkers,
    inspection_planned: input.answers.inspectionPlanned === "yes",
    high_risk_work: input.answers.highRiskWork === "yes",
    concrete_work: input.answers.concreteWork === "yes",
    work_permit_status: input.answers.workPermit,
    drawing_status: input.answers.drawingStatus,
    drawing_issue_reported: input.answers.drawingIssueReported,
    risk_notes: input.answers.riskNotes || null,
    automation_rules_snapshot: getProjectStartAutomation(input.answers),
  };
  const existing = await client.from("day_start_checks").select("id").eq("day_report_id", reportId).eq("building_id", input.buildingId).maybeSingle();
  fail(existing.error);
  if (existing.data) {
    const update = await client.from("day_start_checks").update(payload).eq("id", existing.data.id).select("id").single();
    fail(update.error);
  } else {
    const insert = await client.from("day_start_checks").insert({
      ...payload,
      idempotency_key: `start:${reportId}:${input.buildingId}`,
      created_by: user.id,
    });
    fail(insert.error);
  }

  if (report.status === "draft" || report.status === "returned") {
    const update = await client
      .from("day_reports")
      .update({ status: "in_progress", completeness_percent: 35 })
      .eq("id", reportId)
      .select("id,organization_id,project_id,report_number,status,completeness_percent")
      .single();
    fail(update.error);
    report = update.data as Record<string, unknown>;
  }
  return report;
}

export async function saveDailyCloseout(
  client: SupabaseClient,
  input: {
    report: Record<string, unknown>;
    projectId: string;
    buildingId: string;
    answers: DailyCloseoutAnswers;
    /**
     * A focused entry (Works ongoing is one text box) only knows these columns. When the
     * building's closeout already exists, only they are written; everything else it says
     * stays as it was. Without this, saving one line for two buildings overwrote the other
     * building's own answers with the first building's.
     */
    onlyColumns?: readonly string[];
  },
) {
  if (dayReportFixed(input.report.status)) throw new Error(dayReportFixedMessage);
  const user = await currentUser(client);
  const reportId = input.report.id as string;
  const payload = {
    organization_id: input.report.organization_id,
    project_id: input.projectId,
    building_id: input.buildingId,
    day_report_id: reportId,
    day_summary: input.answers.daySummary,
    weather_summary: input.answers.weatherSummary,
    work_ongoing: input.answers.workOngoing || null,
    work_performed: input.answers.workPerformed,
    progress_percent: input.answers.progressPercent,
    inspection_result: input.answers.inspectionResult,
    quality_issues: input.answers.qualityIssues === "yes",
    quality_details: input.answers.qualityDetails || null,
    hse_event: input.answers.hseEvent,
    hse_details: input.answers.hseDetails || null,
    equipment_status: input.answers.equipmentStatus || null,
    deliveries: input.answers.deliveries || null,
    tests_measurements: input.answers.testsMeasurements || null,
    variation_work_status: input.answers.variationWork,
    delay_cause: input.answers.delayCause,
    delay_hours: input.answers.delayHours,
    delay_reason: input.answers.delayReason || null,
    contractor_company: input.answers.contractorCompany || null,
    signed_by: input.answers.signedBy || null,
    signed_at: input.answers.signedAt || null,
    signature_image: input.answers.signatureImage || null,
    contractor_signed_by: input.answers.contractorSignedBy || null,
    contractor_signed_at: input.answers.contractorSignedAt || null,
    contractor_signature_image: input.answers.contractorSignatureImage || null,
    communication: input.answers.communication || null,
    risks: input.answers.risks || null,
    tomorrow_plan: input.answers.tomorrowPlan,
    photo_count: input.answers.photoCount,
    attachments_confirmed: input.answers.attachmentsConfirmed,
  };
  const existing = await client.from("day_closeouts").select("*").eq("day_report_id", reportId).eq("building_id", input.buildingId).maybeSingle();
  fail(existing.error);
  // The signature columns arrive with a migration. On a database that has not run it the
  // day itself must still be saveable, so the write steps back to the same closeout
  // without them rather than refusing the whole day.
  const signatureColumns = ["signed_by", "signed_at", "signature_image"];
  const withoutSignature = (values: Record<string, unknown>) => Object.fromEntries(
    Object.entries(values).filter(([column]) => !signatureColumns.includes(column)),
  );
  if (existing.data) {
    const onlyColumns = input.onlyColumns;
    const updateValues: Record<string, unknown> = onlyColumns
      ? Object.fromEntries(Object.entries(payload).filter(([column]) => onlyColumns.includes(column)))
      : payload;
    // A signature does not stay under a text it was not written for.
    const saved = existing.data as Record<string, unknown>;
    if (onlyColumns && saved.signed_at && ["day_summary", "work_ongoing", "work_performed", "tomorrow_plan"]
      .some((column) => column in updateValues && (updateValues[column] || null) !== (saved[column] || null))) {
      for (const column of signatureColumns) updateValues[column] = null;
    }
    // The row is asked back: who may read the day but not change it matches no row, and that is no error by itself.
    let update = await client.from("day_closeouts").update(updateValues).eq("id", existing.data.id).select("id").single();
    if (schemaColumnMissing(update.error, "signed_by") || schemaColumnMissing(update.error, "signature_image")) {
      update = await client.from("day_closeouts").update(withoutSignature(updateValues)).eq("id", existing.data.id).select("id").single();
    }
    fail(update.error);
  } else {
    const identity = {
      idempotency_key: `closeout:${reportId}:${input.buildingId}`,
      created_by: user.id,
    };
    let insert = await client.from("day_closeouts").insert({ ...payload, ...identity });
    if (schemaColumnMissing(insert.error, "signed_by") || schemaColumnMissing(insert.error, "signature_image")) {
      insert = await client.from("day_closeouts").insert({ ...withoutSignature(payload), ...identity });
    }
    fail(insert.error);
  }
  // A one-line entry does not make the day 90% complete.
  if (input.onlyColumns) return;
  const reportUpdate = await client.from("day_reports").update({ completeness_percent: 90 }).eq("id", reportId);
  fail(reportUpdate.error);
}

export async function saveSiteRegistration(
  client: SupabaseClient,
  input: {
    projectId: string;
    buildingId: string;
    locationNodeId?: string;
    type: string;
    title: string;
    description: string;
    priority: string;
  },
) {
  let result = await client.rpc("create_site_registration", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId,
    p_report_date: reportDateInSuriname(),
    p_registration_type: input.type,
    p_title: input.title,
    p_description: input.description,
    p_priority: input.priority,
    p_occurred_at: new Date().toISOString(),
    p_idempotency_key: `registration:${crypto.randomUUID()}`,
    p_location_node_id: input.locationNodeId || null,
  });
  if (rpcSignatureMissing(result.error, "create_site_registration")) {
    result = await client.rpc("create_site_registration", {
      p_project_id: input.projectId,
      p_building_id: input.buildingId,
      p_report_date: reportDateInSuriname(),
      p_registration_type: input.type,
      p_title: input.title,
      p_description: input.description,
      p_priority: input.priority,
      p_occurred_at: new Date().toISOString(),
      p_idempotency_key: `registration:${crypto.randomUUID()}`,
    });
  }
  fail(result.error);
  return result.data;
}

export async function saveAttendance(
  client: SupabaseClient,
  input: {
    report: Record<string, unknown>;
    projectId: string;
    buildingId: string;
    rows: AttendanceInput[];
    /** The supervisor who counted the crew, signed on the workforce register itself. */
    signature?: { name: string; signedAt: string; image: string } | null;
    /** Stored lines taken off the form: counted as 0, which every reader treats as absent. */
    removed?: Array<{ partyId: string; discipline: string }>;
  },
) {
  const user = await currentUser(client);
  const reportId = input.report.id as string;
  const existingResult = await client
    .from("attendance_entries")
    .select("id,party_id,discipline")
    .eq("day_report_id", reportId)
    .eq("building_id", input.buildingId);
  fail(existingResult.error);
  const existing = new Map((existingResult.data ?? []).map((row) => [`${row.party_id}:${row.discipline}`, row.id as string]));

  for (const row of input.rows) {
    const key = `${row.partyId}:${row.discipline}`;
    const core = {
      organization_id: input.report.organization_id,
      project_id: input.projectId,
      building_id: input.buildingId,
      day_report_id: reportId,
      party_id: row.partyId,
      discipline: row.discipline,
      shift_start: row.shiftStart,
      shift_end: row.shiftEnd,
      headcount: row.count,
      notes: row.notes?.trim() || null,
    };
    // Crew, visitors and the entry type arrived with a later migration. Until it has run the
    // count itself must still reach the report, so the row is written without them.
    const payload = {
      ...core,
      entry_type: row.entryType ?? "workforce",
      crew: row.crew?.trim() || null,
      visitor_name: row.visitorName?.trim() || null,
      signed_by: input.signature?.name || null,
      signed_at: input.signature?.signedAt || null,
      signature_image: input.signature?.image || null,
    };
    const existingId = existing.get(key);
    const write = async (body: Record<string, unknown>) => existingId
      ? client.from("attendance_entries").update(body).eq("id", existingId).select("id").single()
      : client.from("attendance_entries").insert({
          ...body,
          idempotency_key: `attendance:${reportId}:${input.buildingId}:${row.partyId}:${row.discipline}`.slice(0, 200),
          created_by: user.id,
        });
    const rowSpec = Object.fromEntries(Object.entries(row.spec ?? {}).filter(([, value]) => value));
    let result = await write(Object.keys(rowSpec).length ? { ...payload, spec: rowSpec } : payload);
    // A database without the specification column keeps the count and the signature.
    if (schemaColumnMissing(result.error, "spec")) result = await write(payload);
    // The signature arrives with a later migration than crew and visitors, so the write
    // steps back one column set at a time rather than losing the headcount itself.
    const signatureMissing = ["signed_by", "signed_at", "signature_image"].some((column) => schemaColumnMissing(result.error, column));
    const withoutSignature = { ...core, entry_type: row.entryType ?? "workforce", crew: row.crew?.trim() || null, visitor_name: row.visitorName?.trim() || null };
    const afterSignature = signatureMissing ? await write(withoutSignature) : result;
    const missing = ["entry_type", "crew", "visitor_name"].find((column) => schemaColumnMissing(afterSignature.error, column));
    fail(missing ? (await write(core)).error : afterSignature.error);
  }

  const removedIds = (input.removed ?? []).flatMap((row) => existing.get(`${row.partyId}:${row.discipline}`) ?? []);
  if (removedIds.length) {
    const removed = await client.from("attendance_entries").update({ headcount: 0 }).in("id", removedIds).select("id");
    fail(removed.error);
    if ((removed.data ?? []).length < removedIds.length) fail({ message: "Attendance entry not found", code: "P0002" });
  }
}

export async function submitReportForReview(client: SupabaseClient, reportId: string) {
  const result = await client.rpc("submit_day_report_for_review", { p_day_report_id: reportId });
  fail(result.error);
  return result.data as Record<string, unknown>;
}

export async function createProjectAction(
  client: SupabaseClient,
  input: {
    projectId: string;
    buildingId: string;
    locationNodeId?: string;
    ownerPartyId: string;
    /** Empty or missing: the action belongs to its party until a manager assigns it. */
    ownerUserId?: string;
    title: string;
    description: string;
    dueAt: string;
    priority: ProjectAction["priority"];
    /** Stable across retries, so a registration written offline is never created twice. */
    idempotencyKey?: string;
  },
) {
  const idempotencyKey = input.idempotencyKey ?? `action:${crypto.randomUUID()}`;
  const result = await client.rpc("create_project_action", {
    p_project_id: input.projectId,
    p_building_id: input.buildingId,
    p_owner_party_id: input.ownerPartyId,
    p_owner_user_id: input.ownerUserId || null,
    p_title: input.title,
    p_description: input.description,
    p_due_at: surinameLocalDateTimeToIso(input.dueAt),
    p_priority: input.priority,
    p_idempotency_key: idempotencyKey,
    p_location_node_id: input.locationNodeId || null,
  });
  if (rpcSignatureMissing(result.error, "create_project_action")) {
    const compatible = await client.rpc("create_project_action", {
      p_project_id: input.projectId,
      p_building_id: input.buildingId,
      p_owner_party_id: input.ownerPartyId,
      p_title: input.title,
      p_description: input.description,
      p_due_at: surinameLocalDateTimeToIso(input.dueAt),
      p_priority: input.priority,
      p_idempotency_key: idempotencyKey,
    });
    fail(compatible.error);
    const action = compatible.data as ProjectAction & { organization_id?: string; project_id?: string };
    if (!input.ownerUserId) return action as ProjectAction;
    const assigned = await client.from("actions").update({ owner_user_id: input.ownerUserId }).eq("id", action.id).select("*").single();
    fail(assigned.error);
    if (action.organization_id && action.project_id) {
      const user = await currentUser(client);
      const history = await client.from("action_updates").insert({
        organization_id: action.organization_id,
        project_id: action.project_id,
        action_id: action.id,
        update_type: "comment",
        message: "Actie toegewezen aan bedrijfsmedewerker.",
        created_by: user.id,
      });
      fail(history.error);
    }
    return assigned.data as ProjectAction;
  }
  fail(result.error);
  return result.data as ProjectAction;
}

export async function assignProjectAction(
  client: SupabaseClient,
  input: { actionId: string; ownerUserId: string; note: string },
) {
  const result = await client.rpc("assign_project_action", {
    p_action_id: input.actionId,
    p_owner_user_id: input.ownerUserId,
    p_note: input.note,
  });
  if (rpcSignatureMissing(result.error, "assign_project_action")) {
    const existing = await client.from("actions").select("id,organization_id,project_id").eq("id", input.actionId).single();
    fail(existing.error);
    if (!existing.data) throw new Error("De projecttaak bestaat niet meer.");
    const assigned = await client.from("actions").update({ owner_user_id: input.ownerUserId }).eq("id", input.actionId).select("*").single();
    fail(assigned.error);
    const user = await currentUser(client);
    const history = await client.from("action_updates").insert({
      organization_id: existing.data.organization_id,
      project_id: existing.data.project_id,
      action_id: input.actionId,
      update_type: "comment",
      message: input.note,
      created_by: user.id,
    });
    fail(history.error);
    return assigned.data as ProjectAction;
  }
  fail(result.error);
  return result.data as ProjectAction;
}

export async function transitionProjectAction(
  client: SupabaseClient,
  input: { actionId: string; nextStatus: ProjectAction["status"]; note: string },
) {
  const result = await client.rpc("transition_project_action", {
    p_action_id: input.actionId,
    p_next_status: input.nextStatus,
    p_note: input.note,
  });
  fail(result.error);
  return result.data as ProjectAction;
}

export const notificationColumns = "id,notification_type,title,body,source_type,source_id,due_at,read_at,email_status,email_sent_at,push_status,push_sent_at,created_at";

export async function loadProjectNotifications(client: SupabaseClient, projectId: string) {
  const refresh = await client.rpc("refresh_project_notifications", { p_project_id: projectId });
  fail(refresh.error);
  const result = await client
    .from("notifications")
    .select(notificationColumns)
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(100);
  fail(result.error);
  return (result.data ?? []) as ProjectNotification[];
}

export async function markNotificationRead(client: SupabaseClient, notificationId: string) {
  const result = await client.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", notificationId);
  fail(result.error);
}

/** The trades a project can record attendance for, when the project itself names none. */
export { constructionDisciplines } from "@/lib/forms/disciplines";
import { constructionDisciplines } from "@/lib/forms/disciplines";

export type ProjectConfiguration = {
  disciplines: string[];
  default_shift_start: string;
  default_shift_end: string;
  modules: Record<string, boolean>;
  required_location_depth: "building" | "floor" | "room" | "element";
};

export type ProjectLocationNode = {
  id: string;
  building_id: string;
  parent_id: string | null;
  node_type: string;
  code: string;
  name: string;
  status: string;
};

export type ProjectDrawingOption = { id: string; name: string; buildingId: string | null };

/**
 * The settings of one project. Kept here instead of inside a screen so the offline sync can
 * fetch exactly what the screen will later ask for.
 */
export async function loadProjectConfiguration(client: SupabaseClient, projectId: string): Promise<ProjectConfiguration> {
  const result = await client
    .from("project_settings")
    .select("disciplines,default_shift_start,default_shift_end,modules,required_location_depth")
    .eq("project_id", projectId)
    .single();
  if (!result.error) return result.data as ProjectConfiguration;
  if (!result.error.message.includes("does not exist")) throw result.error;
  const compatible = await client
    .from("project_settings")
    .select("modules")
    .eq("project_id", projectId)
    .single();
  if (compatible.error) throw compatible.error;
  return {
    disciplines: [...constructionDisciplines],
    default_shift_start: "07:00",
    default_shift_end: "16:00",
    modules: (compatible.data?.modules ?? {}) as Record<string, boolean>,
    required_location_depth: "building",
  };
}

export async function loadProjectLocations(client: SupabaseClient, projectId: string): Promise<ProjectLocationNode[]> {
  const result = await client
    .from("location_nodes")
    .select("id,building_id,parent_id,node_type,code,name,status")
    .eq("project_id", projectId)
    .eq("status", "active")
    .order("sort_order");
  fail(result.error);
  return (result.data ?? []) as ProjectLocationNode[];
}

/**
 * The drawings of this project, so a record can name the plan it belongs to instead of only
 * a floor or a room. Reading `files` directly keeps this cheap next to the full project
 * snapshot the workspace loads.
 */
export async function loadProjectDrawings(client: SupabaseClient, projectId: string): Promise<ProjectDrawingOption[]> {
  const result = await pageAll((from, to) => client
    .from("files")
    .select("id,building_id,original_name,created_at")
    .eq("project_id", projectId)
    .eq("category", "drawing")
    .eq("status", "available")
    .order("created_at", { ascending: false }).order("id").range(from, to));
  fail(result.error);
  return (result.data as Array<{ id: string; building_id: string | null; original_name: string }> ?? [])
    .map((file) => ({ id: file.id, name: file.original_name, buildingId: file.building_id }));
}

export type ProjectRecentPhoto = {
  id: string;
  fileId: string;
  title: string;
  buildingId: string | null;
  capturedAt: string;
};

/**
 * The newest pictures in the project, for the dashboard panel that used to show four
 * empty "photo position available" tiles while the library held nineteen photos. It reads
 * the files themselves, so photos that predate visual_captures are included.
 */
export async function loadProjectRecentPhotos(client: SupabaseClient, projectId: string, limit = 8): Promise<ProjectRecentPhoto[]> {
  const result = await client
    .from("files")
    .select("id,building_id,original_name,created_at,mime_type")
    .eq("project_id", projectId)
    .eq("status", "available")
    .like("mime_type", "image/%")
    .order("created_at", { ascending: false })
    .limit(limit);
  fail(result.error);
  return ((result.data ?? []) as Array<{ id: string; building_id: string | null; original_name: string; created_at: string }>)
    .map((file) => ({
      id: file.id,
      fileId: file.id,
      title: file.original_name,
      buildingId: file.building_id,
      capturedAt: file.created_at,
    }));
}

export async function getSession(client: SupabaseClient): Promise<Session | null> {
  const { data, error } = await client.auth.getSession();
  fail(error);
  return data.session;
}
