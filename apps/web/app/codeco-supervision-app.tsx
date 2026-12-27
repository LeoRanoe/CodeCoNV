"use client";

import { notificationBody, notificationTitle } from "@/lib/notification-text.mjs";
import { isOnSiteWorkforce } from "@/lib/forms/workforce.mjs";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  HardHat,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  CloudSun,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  HardDrive,
  Images,
  Home,
  KeyRound,
  Mail,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Share,
  ShieldCheck,
  Trash2,
  Users,
  UserPlus,
  X,
  Ban,
  Pencil,
  RotateCcw,
  Save,
  PauseCircle,
  type LucideIcon,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { autoActionRows } from "@/lib/actions/auto-list.mjs";
import { dayEntries } from "@/lib/records/today-entries.mjs";
import { projectStartTargets } from "@/lib/forms/project-start-targets.mjs";
import { createRecordFollowUpAction, loadProjectOperations, loadProjectPeople } from "@/lib/supabase/operations";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import NextImage from "next/image";
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type BaseSyntheticEvent } from "react";
import { type DefaultValues, type FieldErrors, Controller, useForm, useWatch } from "react-hook-form";
import { NotificationHistory, useNotificationCounts } from "@/app/older-notifications";
import { SecondStepReset } from "@/app/second-step-reset";
import { TimeField } from "@/app/time-field";
import { ALL_BUILDINGS, BuildingPicker, resolveDefaultBuildingId, type BuildingOption } from "@/app/building-picker";
import { actionStatusLabels as canonicalActionStatusLabels, labelMap, priorityText, statusText, typeText } from "@/lib/status-labels";
import { screenFromSearch, useBackToClose, useScreenHistory, type AppScreen } from "@/lib/navigation/app-history";
import { owesSecondStep } from "@/lib/auth/second-step.mjs";
import { notificationRecordScreen } from "@/lib/notifications/record-link.mjs";
import { DictateButton, appendDictation } from "@/app/dictate-button";
import { photoTitle, photoUploadDescription, samePhotoFile, toPhotoEvidence, type PhotoEvidence, photoSpecFromDetails } from "@/app/photo-evidence";
import { ClientDashboard, type SearchDestination } from "@/app/client-dashboard";
import { PortalApp } from "@/app/portal-app";
import { PinSignIn } from "@/app/pin-sign-in";
import { PinAccountPanel } from "@/app/pin-account-panel";
import { isPinAccountEmail, portalPinRoles } from "@/lib/forms/pin-accounts";
import { ViewAsPortal } from "@/app/view-as-portal";
import { PortalSharePanel } from "@/app/portal-share-panel";
import { ActionCategoryField, RecordVerifications, type VerifyPlace } from "@/app/verification-queue";
import { OverviewPanels } from "@/app/overview-panels";
import { portalModeFor } from "@/lib/portal/portal-model.mjs";
import { askConfirm } from "@/app/ask-dialog";
import { DailyLogForm } from "@/app/daily-log-modal";
import { closeoutFromToday } from "@/lib/forms/closeout-from-today";
import { dayReportFixed } from "@/lib/forms/day-log-rules";
import { LiveWeatherChip } from "@/app/live-weather-chip";
import { LocationPicker, locationBreadcrumb, type ProjectLocationOption } from "@/app/location-picker";
import { FieldGuide } from "@/app/field-guide";
import { OperationalWorkspace, type DailyFormRenderers } from "@/app/operational-workspace";
import { ProjectMenu, PutAwayProjects, type ProjectOutcome } from "@/app/project-archive";
import type { WorkspaceSearch } from "@/app/project-workspace-home";
import type { RecordsView } from "@/app/records-archive";
import type { ActionCenterView, ActionsPlace } from "@/app/project-action-center";
import { ReportDownloadButtons } from "@/app/report-download-buttons";
import { ensureDailyBackup } from "@/lib/backups/client";
import { constructionDisciplines, workerDisciplines } from "@/lib/forms/disciplines";
import { LanguageSwitcher, useLanguage } from "@/lib/i18n";
import { ProjectPermissionsProvider, useProjectPermissionsQuery } from "@/lib/permissions/project-permissions";
import { photoAccept, photoRefusalMessage, prepareCameraPhotos } from "@/lib/images/normalize-image";
import { WorkforceForm } from "@/app/workforce-register";
import { requestProjectNotificationDispatch } from "@/lib/notifications/client";
import { currentPushState, enablePushNotifications, type PushState } from "@/lib/notifications/push-client";
import { prepareEvidencePhoto, forceSyncOfflineUploads, queueOfflineUpload, syncOfflineUploads } from "@/lib/offline/upload-queue";
import { FORM_DRAFTS_CHANGED, formDraftKey, loadFormDraft, saveFormDraft } from "@/lib/offline/form-drafts";
import { useFormAutosave } from "@/lib/offline/use-form-autosave";
import { DraftNotice } from "@/app/forms/draft-notice";
import { cacheProjectDay, cacheProjectRights, cacheWorkspace, getCachedProjectDay, getCachedWorkspace } from "@/lib/offline/workspace-cache";
import { loadWithOfflineCache } from "@/lib/offline/query-cache";
import { isPendingRecordId, listOfflineRecords, saveRecordOnlineOrQueue, syncOfflineRecords } from "@/lib/offline/record-queue";
import { withPendingActions, withPendingRecords } from "@/lib/offline/pending-records";
import { cacheProjectSnapshot, getCachedProjectSnapshot } from "@/lib/offline/project-cache";
import { offlineQueryKeys } from "@/lib/offline/query-keys";
import { getSessionWithOfflineFallback, storedSessionOnThisDevice } from "@/lib/supabase/offline-session";
import { isSessionRejected } from "@/lib/supabase/session-rejection.mjs";
import { OfflineManagerModal } from "@/app/offline-manager";
import {
  discardUnsentWork,
  prepareOfflineStorageForUser,
  releaseOfflineStorageOnSignOut,
  unsentWorkCount,
} from "@/lib/offline/account-isolation";
import { setActiveOfflineUser, WAITING_WORK_CHANGED } from "@/lib/offline/idb";
import { loadWaitingWork, type WaitingProject } from "@/lib/offline/waiting-work";
import { waitingTotal } from "@/lib/offline/waiting-work.mjs";
import { LoadError } from "@/app/load-error";
import { userFacingError } from "@/lib/user-facing-error";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { validAccessToken } from "@/lib/supabase/access-token";
import {
  createProjectStartSchema,
  getProjectStartAutomation,
  type DailyCloseoutAnswers,
  type ProjectStartAnswers,
} from "@/lib/forms/daily-report";
import {
  createAuthSchema,
  createOrganizationSetupSchema,
  createPasswordSetupSchema,
  createProjectSetupSchema,
  type AuthAnswers,
  type OrganizationSetupAnswers,
  type PasswordSetupAnswers,
  type ProjectSetupAnswers,
} from "@/lib/forms/workspace";
import {
  createInternalUserInviteSchema,
  type InternalUserInviteAnswers,
} from "@/lib/forms/users";
import {
  createActionTransitionSchema,
  createProjectActionSchema,
  type ActionTransitionAnswers,
  type ProjectActionAnswers,
} from "@/lib/forms/actions";
import {
  bootstrapOrganization,
  copyFloors,
  createBuilding,
  createProjectAction,
  createOrGetReport,
  createProjectWorkspace,
  inviteInternalUser,
  loadInternalAccess,
  loadProjectConfiguration,
  loadProjectRecentPhotos,
  loadProjectLocations,
  loadProjectNotifications,
  notificationColumns,
  loadActionUpdates,
  loadProjectDay,
  loadProjectEmployees,
  loadWorkspace,
  markNotificationRead,
  reportDateInSuriname,
  loadPreviousWorkdayAttendance,
  saveAttendance,
  saveDailyCloseout,
  saveProjectStart,
  setInternalUserAccessStatus,
  addMemberToProject,
  setUserProjectRole,
  submitReportForReview,
  transitionProjectAction,
  type ActionUpdate,
  type InternalAccessSnapshot,
  type InternalMember,
  type ProjectAction,
  type ProjectDaySnapshot,
  type ProjectParty,
  type ProjectNotification,
  type WorkspaceBuilding,
  type WorkspaceProject,
  type PutAwayProject,
} from "@/lib/supabase/data";
import type { DailyReportPdfSnapshot, FormalReportSnapshot } from "@/lib/reports/daily-report-pdf";
import type { CurrentProjectWeather } from "@/lib/weather";
import { accessInLanguage, roleAccess, roleName } from "@/lib/role-names";

function CompanyLogo({ subtitle }: { subtitle?: string }) {
  return (
    <span className="company-lockup">
      <NextImage
        className="company-logo"
        src="/codeco-logo.png"
        alt="CODECO Construction Designers & Consultants N.V."
        width={2651}
        height={1248}
        sizes="(max-width: 620px) 150px, 190px"
        priority
      />
      {subtitle ? <small className="company-logo-context">{subtitle}</small> : null}
    </span>
  );
}

type NavKey = "vandaag" | "project" | "acties" | "projectdocs" | "records" | "punchlist" | "verify" | "rapporten" | "contractorportal" | "clientportal" | "meer";

type ProjectTabKey = "home" | "inspections" | "findings" | "ncr" | "hse" | "daily" | "workforce" | "documents" | "registers" | "visual" | "drawings" | "tools" | "files" | "assets";
const navKeys: NavKey[] = ["vandaag", "project", "acties", "projectdocs", "records", "punchlist", "verify", "rapporten", "contractorportal", "clientportal", "meer"];
const projectTabKeys: ProjectTabKey[] = ["home", "inspections", "findings", "ncr", "hse", "daily", "workforce", "documents", "registers", "visual", "drawings", "tools", "files", "assets"];
type ModalKey = "action_create" | "action_detail" | "report" | "project_start" | "user_admin" | "notifications" | "manage_buildings" | "switch_project" | "offline" | null;
/** The dialogs a back press or an address may reopen: those that need no record in hand. */
const restorableModals: Array<Exclude<ModalKey, null>> = ["action_create", "report", "project_start", "user_admin", "notifications", "manage_buildings", "switch_project", "offline"];
type WorkspaceStage = "projects" | "cockpit";
type EntryKind =
  | "activity"
  | "inspection"
  | "finding"
  | "photo"
  | "action"
  | "note";

type TimelineEntry = {
  id: string;
  recordId: string;
  /** The workspace module the record opens in. */
  tab: SearchDestination;
  time: string;
  kind: EntryKind;
  title: string;
  detail: string;
  location: string;
  person: string;
  badgeTone?: "green" | "red";
};

type ProjectContext = WorkspaceProject;
type BuildingContext = WorkspaceBuilding;

const constructionWorkOptions = [
  { en: "Site preparation", nl: "Bouwplaatsinrichting" },
  { en: "Excavation and earthwork", nl: "Ontgraving en grondwerk" },
  { en: "Install formwork", nl: "Bekisting plaatsen" },
  { en: "Reinforcement inspection", nl: "Wapening controleren" },
  { en: "Concrete pour", nl: "Beton storten" },
  { en: "Perform masonry work", nl: "Metselwerk uitvoeren" },
  { en: "Steel construction", nl: "Staalconstructie" },
  { en: "Perform roofing work", nl: "Dakwerk uitvoeren" },
  { en: "Electrical installation", nl: "Elektrotechnische installatie" },
  { en: "Plumbing installation", nl: "Sanitaire installatie" },
  { en: "Perform finishing work", nl: "Afwerking uitvoeren" },
  { en: "Testing and inspection", nl: "Testen en inspecteren" },
];

type AttendanceRow = {
  id: string;
  partyId: string;
  party: string;
  discipline: string;
  count: number;
  shiftStart: string;
  shiftEnd: string;
  crew?: string;
};

const navigation: { id: NavKey; label: string; icon: LucideIcon; badge?: string }[] = [
  { id: "vandaag", label: "Overzicht", icon: Home },
  { id: "project", label: "Werkruimte", icon: LayoutDashboard },
  { id: "acties", label: "Acties", icon: ClipboardCheck },
  { id: "verify", label: "Rapid Verify", icon: Search },
  /* The client's menu (requirements FINAL, 20-11-2026) puts Project Documents and Records &
     Photos in the main menu. Issues stays a workspace module. */
  { id: "projectdocs", label: "Project Documents", icon: FolderOpen },
  { id: "records", label: "Records & Photos", icon: Images },
  { id: "rapporten", label: "Rapporten", icon: FileText },
  /* Supervision sees every portal of its projects, read-only ("View as"; Word v2.0, section 3). */
  { id: "contractorportal", label: "Contractor Portal", icon: HardHat },
  { id: "clientportal", label: "Client Portal", icon: Building2 },
  { id: "meer", label: "Beheer", icon: Settings },
];

const actionStatusLabels = labelMap(canonicalActionStatusLabels, "nl") as Record<ProjectAction["status"], string>;
const actionStatusLabelsEnglish = labelMap(canonicalActionStatusLabels, "en") as Record<ProjectAction["status"], string>;

const nextActionStatus: Partial<Record<ProjectAction["status"], ProjectAction["status"]>> = {
  open: "accepted",
  accepted: "in_progress",
  in_progress: "ready_for_verification",
  ready_for_verification: "verified",
};

function defaultActionDeadline() {
  return actionDeadlineFromToday(1);
}

function actionDeadlineFromToday(days: number) {
  const [year, month, day] = reportDateInSuriname().split("-").map(Number);
  const deadline = new Date(Date.UTC(year, month - 1, day + days));
  return `${deadline.getUTCFullYear()}-${String(deadline.getUTCMonth() + 1).padStart(2, "0")}-${String(deadline.getUTCDate()).padStart(2, "0")}T16:00`;
}

function currentDateLabel(locale = "en-GB", date = new Date()) {
  const value = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Paramaribo",
  }).format(date);
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "CO";
}

function projectStartFromRow(row: Record<string, unknown> | null): ProjectStartAnswers | null {
  if (!row) return null;
  return {
    weatherCondition: row.weather_condition as ProjectStartAnswers["weatherCondition"],
    temperatureC: Number(row.temperature_c),
    windCondition: row.wind_condition as ProjectStartAnswers["windCondition"],
    shiftStart: String(row.shift_start).slice(0, 5),
    shiftEnd: String(row.shift_end).slice(0, 5),
    plannedWork: String(row.planned_work),
    expectedWorkers: row.expected_workers === null || row.expected_workers === undefined ? null : Number(row.expected_workers),
    inspectionPlanned: row.inspection_planned ? "yes" : "no",
    highRiskWork: row.high_risk_work ? "yes" : "no",
    concreteWork: row.concrete_work ? "yes" : "no",
    workPermit: row.work_permit_status as ProjectStartAnswers["workPermit"],
    drawingStatus: row.drawing_status as ProjectStartAnswers["drawingStatus"],
    drawingIssueReported: Boolean(row.drawing_issue_reported),
    riskNotes: String(row.risk_notes ?? ""),
  };
}

function closeoutFromRow(row: Record<string, unknown> | null): DailyCloseoutAnswers | null {
  if (!row) return null;
  return {
    daySummary: String(row.day_summary),
    weatherSummary: String(row.weather_summary),
    workOngoing: String(row.work_ongoing ?? ""),
    workPerformed: String(row.work_performed),
    progressPercent: row.progress_percent === null || row.progress_percent === undefined ? null : Number(row.progress_percent),
    inspectionResult: row.inspection_result as DailyCloseoutAnswers["inspectionResult"],
    qualityIssues: row.quality_issues ? "yes" : "no",
    qualityDetails: String(row.quality_details ?? ""),
    hseEvent: row.hse_event as DailyCloseoutAnswers["hseEvent"],
    hseDetails: String(row.hse_details ?? ""),
    equipmentStatus: String(row.equipment_status ?? ""),
    deliveries: String(row.deliveries ?? ""),
    testsMeasurements: String(row.tests_measurements ?? ""),
    variationWork: row.variation_work_status as DailyCloseoutAnswers["variationWork"],
    delayCause: row.delay_cause as DailyCloseoutAnswers["delayCause"],
    delayHours: Number(row.delay_hours),
    delayReason: String(row.delay_reason ?? ""),
    contractorCompany: String(row.contractor_company ?? ""),
    contractorSignedBy: String(row.contractor_signed_by ?? ""),
    contractorSignedAt: String(row.contractor_signed_at ?? ""),
    contractorSignatureImage: String(row.contractor_signature_image ?? ""),
    signedBy: String(row.signed_by ?? ""),
    signedAt: String(row.signed_at ?? ""),
    signatureImage: String(row.signature_image ?? ""),
    communication: String(row.communication ?? ""),
    risks: String(row.risks ?? ""),
    tomorrowPlan: String(row.tomorrow_plan),
    photoCount: Number(row.photo_count),
    attachmentsConfirmed: Boolean(row.attachments_confirmed),
  };
}

function disciplineForParty(type: string) {
  const labels: Record<string, string> = {
    supervisor: "Supervisie",
    client: "Opdrachtgever",
    contractor: "Uitvoering",
    subcontractor: "Onderaannemer",
    supplier: "Leverancier",
    consultant: "Advies",
  };
  return labels[type] ?? "Algemeen";
}

function attendanceRowsForBuilding(
  day: Pick<ProjectDaySnapshot, "attendance" | "parties">,
  buildingId: string,
  unknownPartyLabel: string,
  defaultShiftStart = "07:00",
  defaultShiftEnd = "16:00",
): AttendanceRow[] {
  const partyById = new Map(day.parties.map((party) => [party.id, party]));
  // A visitor is on site but is not manning the work, so it never joins the counted crew.
  const buildingAttendance = day.attendance.filter((row) => row.building_id === buildingId
    && (row.entry_type ?? "workforce") === "workforce");
  if (buildingAttendance.length) {
    return buildingAttendance.map((row) => {
      const party = partyById.get(String(row.party_id));
      return {
        id: String(row.id),
        partyId: String(row.party_id),
        party: party?.name ?? unknownPartyLabel,
        discipline: String(row.discipline),
        count: Number(row.headcount),
        shiftStart: String(row.shift_start).slice(0, 5),
        shiftEnd: String(row.shift_end).slice(0, 5),
        crew: row.crew ? String(row.crew) : undefined,
        spec: row.spec && typeof row.spec === "object" ? row.spec as Record<string, string> : undefined,
      };
    });
  }
  return day.parties.map((party) => ({
    id: `party:${party.id}`,
    partyId: party.id,
    party: party.name,
    discipline: disciplineForParty(party.type),
    count: 0,
    shiftStart: defaultShiftStart,
    shiftEnd: defaultShiftEnd,
  }));
}

export function CodecoSupervisionApp() {
  const { language, locale, text } = useLanguage();
  const supabase = getSupabaseBrowserClient();
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  /** Said once on the project list after a password was changed. */
  const [accountNotice, setAccountNotice] = useState<{ message: string; tone: "success" | "error" } | null>(null);
  const [passwordRecovery, setPasswordRecovery] = useState(
    () => typeof window !== "undefined" && window.location.hash.includes("type=recovery"),
  );
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [syncState, setSyncState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [isOnline, setIsOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const [workspaceStage, setWorkspaceStage] = useState<WorkspaceStage>("projects");
  const [selectedProject, setSelectedProject] = useState<ProjectContext | null>(null);
  const [selectedBuilding, setSelectedBuilding] = useState<BuildingContext | null>(null);
  const [contextBuildingId, setContextBuildingId] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<NavKey>("vandaag");
  const [modal, setModal] = useState<ModalKey>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [initialProjectTab, setInitialProjectTab] = useState<ProjectTabKey>("home");
  /** Which block the daily log opens on: the whole day, or the delay it was asked for. */
  /** Which record a shortcut promised, so the module opens on it and not on the last one. */
  const [projectTabPreset, setProjectTabPreset] = useState<{ registerType?: string; hseEventType?: string; dailyWorkView?: "works_ongoing" | "works_completed" | "delays" | "day" } | undefined>(undefined);
  const quickCameraInputRef = useRef<HTMLInputElement>(null);
  const dailyBackupCheckRef = useRef("");
  const dailyBackupFailedAtRef = useRef(0);
  const [pendingQuickPhotos, setPendingQuickPhotos] = useState<File[]>([]);
  /** Day-log photos already in the upload queue, so retrying a save never files them twice. */
  const queuedDailyLogPhotos = useRef(new Set<string>());
  /** The form that "Fill in" of the report check opened; saving that form brings the check back. */
  const returnToCheck = useRef<"start" | "log" | null>(null);
  const [externalSubmissionIntent, setExternalSubmissionIntent] = useState(false);
  /** Which view the action centre opens on; the deadline tile asks for the deadlines. */
  const [actionCenterView, setActionCenterView] = useState<ActionCenterView>("work");
  /** A figure on the Overview asks for the records it counts, not for an empty form. */
  const [openAsList, setOpenAsList] = useState(false);
  /**
   * The record a workspace link sent the user to.
   */
  const [focusRecordId, setFocusRecordId] = useState("");
  /** The Workspace search while one of its results is open, so the way back leads to the same list. */
  const [workspaceSearch, setWorkspaceSearch] = useState<WorkspaceSearch | null>(null);
  /** The same for Records & Photos: the list a record was opened from, and whether that is where "back" leads. */
  const [recordsView, setRecordsView] = useState<RecordsView | null>(null);
  const [fromRecords, setFromRecords] = useState(false);
  /** The same for Actions and Rapid Verify; opening them from the menu starts clean. */
  const [actionsPlace, setActionsPlace] = useState<ActionsPlace | null>(null);
  const [verifyPlace, setVerifyPlace] = useState<VerifyPlace | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [projectStartAnswers, setProjectStartAnswers] = useState<ProjectStartAnswers | null>(null);
  const [dailyCloseoutAnswers, setDailyCloseoutAnswers] = useState<DailyCloseoutAnswers | null>(null);
  /**
   * Set once the day of the open project has been read into the screen. The day log and the
   * workforce form wait for it: a form that opened a moment earlier started empty, and saving
   * it would have overwritten the day that was already recorded.
   */
  const [dayHydrated, setDayHydrated] = useState(false);
  const [selectedAction, setSelectedAction] = useState<ProjectAction | null>(null);
  /** The portal item a new action follows from; null for an action of its own. The key keeps a repeated save one action. */
  const [actionSource, setActionSource] = useState<{ key: string; shareId: string; title: string; description: string; recordType: string; recordId: string } | null>(null);
  const [toast, setToastState] = useState<ToastMessage | null>(null);
  const setToast = useCallback((message: string, tone: ToastMessage["tone"] = "success") => setToastState({ message, tone }), []);
  /** Set while the user is deciding what happens to work that has not been sent yet. */
  const [signOutPrompt, setSignOutPrompt] = useState<{ unsent: number } | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const reportDate = reportDateInSuriname();

  const workspaceQuery = useQuery({
    queryKey: ["workspace", session?.user.id],
    queryFn: async () => {
      try {
        const data = await loadWorkspace(supabase as SupabaseClient);
        await cacheWorkspace(session!.user.id, data).catch(() => undefined);
        void cacheProjectRights(supabase as SupabaseClient, session!.user.id, data.projects);
        return data;
      } catch (error) {
        // The copy on the device is for a server that cannot be reached. A server that answered
        // and refused the session (account removed or suspended, session revoked) ends it:
        // showing that account's projects as live would be the opposite of what the refusal says.
        if (isSessionRejected(error)) {
          await supabase?.auth.signOut({ scope: "local" }).catch(() => undefined);
          throw error;
        }
        const cached = await getCachedWorkspace(session!.user.id).catch(() => null);
        if (cached) return cached;
        throw error;
      }
    },
    enabled: Boolean(supabase && session),
  });

  // The organisation of the open project: an account in several organisations otherwise managed
  // the users of whichever organisation happened to come first.
  const activeOrganizationId = selectedProject?.organizationId ?? workspaceQuery.data?.organizations[0]?.id;
  const canManageMembers = Boolean(
    activeOrganizationId
    && workspaceQuery.data?.manageableOrganizationIds.includes(activeOrganizationId),
  );

  useEffect(() => {
    if (!supabase || !session || !activeOrganizationId || !canManageMembers || !isOnline) return;
    const checkKey = `${activeOrganizationId}:${reportDate}`;
    if (dailyBackupCheckRef.current === checkKey) return;
    // A failed check is tried again later, not on every change of session or connection; each
    // refusal showed up as an unexplained error in the console.
    if (Date.now() - dailyBackupFailedAtRef.current < 10 * 60 * 1000) return;
    dailyBackupCheckRef.current = checkKey;
    void ensureDailyBackup(supabase, activeOrganizationId)
      .then(() => queryClient.invalidateQueries({ queryKey: ["project-operations"] }))
      .catch(() => {
        dailyBackupCheckRef.current = "";
        dailyBackupFailedAtRef.current = Date.now();
      });
  }, [activeOrganizationId, canManageMembers, isOnline, queryClient, reportDate, session, supabase]);

  const syncUserId = session?.user.id;
  const syncProjectId = selectedProject?.id;
  useEffect(() => {
    if (!supabase || !syncUserId || !syncProjectId || !isOnline) return;
    const projectId = syncProjectId;
    let active = true;
    let running = false;
    // `retry` is the quiet run on the interval: the header already shows what still waits, so
    // a failure that was reported once is not reported again every minute.
    const send = async (retry: boolean) => {
      if (running) return;
      running = true;
      try {
        // The registrations go first: a photo that belongs to one of them can only be
        // linked once that record has a real number.
        const records = await syncOfflineRecords(supabase, projectId).catch(() => null);
        if (!active) return;
        if (records && (records.synced > 0 || records.failed > 0)) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["offline-records", projectId] }),
            ...(records.synced > 0 ? [
              queryClient.invalidateQueries({ queryKey: ["project-operations", projectId] }),
              queryClient.invalidateQueries({ queryKey: ["project-day", projectId] }),
            ] : []),
          ]);
        }
        if (records?.synced) setToast(text(`${records.synced} record(s) sent.`, `${records.synced} registratie(s) verzonden.`));
        if (records?.unpinned) setToast(text(`${records.unpinned} pin(s) could not be placed on the drawing. Open the record and place the pin again.`, `${records.unpinned} pin(s) ${records.unpinned === 1 ? "kon" : "konden"} niet op de tekening worden geplaatst. Open de registratie en plaats de pin opnieuw.`), "error");
        if (records?.failed && !retry) setToast(text(
          `${records.failed} record(s) not sent. They are still on this device. Open the connection status and tap Send now.`,
          `${records.failed} registratie(s) niet verzonden. Ze staan nog op dit apparaat. Open de verbindingsstatus en tik op Nu verzenden.`,
        ), "error");
        const uploads = await syncOfflineUploads(supabase, projectId).catch(() => null);
        if (!active) return;
        if (uploads?.synced) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["project-operations", projectId] }),
            queryClient.invalidateQueries({ queryKey: ["workspace"] }),
          ]);
        }
        if (retry) return;
        if (!uploads) setToast(text(
          "Queued field photos remain safely on this device.",
          "Wachtende veldfoto’s blijven veilig op dit apparaat.",
        ), "error");
        else if (uploads.failed) setToast(text(
          `${uploads.failed} photo(s) not sent. Tap the connection status to see why.`,
          `${uploads.failed} foto('s) niet verstuurd. Tik op de verbindingsstatus om te zien waarom.`,
        ), "error");
      } finally {
        running = false;
      }
    };
    const timer = window.setTimeout(() => void send(false), 350);
    // Both queues return at once when nothing waits, so an empty device costs no request.
    const interval = window.setInterval(() => void send(true), 60_000);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [isOnline, queryClient, setToast, supabase, syncProjectId, syncUserId, text]);

  const internalAccessQuery = useQuery({
    queryKey: ["internal-access", activeOrganizationId],
    queryFn: () => loadWithOfflineCache(
      offlineQueryKeys.internalAccess(activeOrganizationId!),
      () => loadInternalAccess(supabase as SupabaseClient, activeOrganizationId!),
    ),
    enabled: Boolean(
      supabase
      && session
      && activeOrganizationId
      && canManageMembers
      && (modal === "user_admin" || modal === "action_create" || activeNav === "meer" || activeNav === "rapporten"),
    ),
  });
  const internalAccess = useMemo(
    () => internalAccessQuery.data ? accessInLanguage(internalAccessQuery.data, language) : null,
    [internalAccessQuery.data, language],
  );
  const permissions = useProjectPermissionsQuery(supabase as SupabaseClient | null, session?.user.id, selectedProject?.id);
  const projectEmployeesQuery = useQuery({
    queryKey: ["project-employees", selectedProject?.id],
    queryFn: () => loadProjectEmployees(supabase as SupabaseClient, selectedProject!.id),
    enabled: Boolean(supabase && session && selectedProject && !internalAccess && permissions.known && !portalModeFor(permissions)),
    staleTime: 5 * 60_000,
  });
  const companyEmployees = useMemo(() => {
    // The company's member list is only there for its administrators; everyone else assigns from the project's own people.
    if (!internalAccess) return (projectEmployeesQuery.data ?? []).map((member) => ({ ...member, organizationRoles: member.organizationRoles.map((role) => ({ ...role, name: roleName(role.name, language) })) }));
    const employeeProjectRoles = new Set(["supervisor", "lead_supervisor", "project_manager", "quality_hse_manager"]);
    return internalAccess.members.filter((member) => (
      member.membershipStatus === "active"
      && member.accessStatus === "active"
      && (
        member.organizationRoles.length > 0
        || member.projectRoles.some((role) => role.projectId === selectedProject?.id && employeeProjectRoles.has(role.roleCode))
      )
    ));
  }, [internalAccess, language, projectEmployeesQuery.data, selectedProject?.id]);

  /** The project this visit knows the account as a supervisor of; a later refusal does not close the screen it is working in. */
  const [supervisorOf, setSupervisorOf] = useState("");
  const accountInProject = session && selectedProject ? `${session.user.id}:${selectedProject.id}` : "";
  if (accountInProject && permissions.known && !portalModeFor(permissions) && supervisorOf !== accountInProject) setSupervisorOf(accountInProject);

  const dayQuery = useQuery({
    queryKey: ["project-day", selectedProject?.id, reportDate],
    queryFn: async () => {
      try {
        const data = await loadProjectDay(supabase as SupabaseClient, selectedProject!.id, reportDate);
        await cacheProjectDay(selectedProject!.id, reportDate, data).catch(() => undefined);
        return data;
      } catch (error) {
        const cached = await getCachedProjectDay(selectedProject!.id, reportDate).catch(() => null);
        if (cached) return cached;
        throw error;
      }
    },
    enabled: Boolean(supabase && session && selectedProject),
  });

  /**
   * The explanation already given today for a deviating manning level. It is written on every
   * attendance line of the day, so the first line that carries one is the answer.
   */
  const attendanceNote = String((dayQuery.data?.attendance ?? [])
    .find((row) => String(row.building_id) === selectedBuilding?.id && row.notes)?.notes ?? "");
  /** The site visits already recorded today, kept apart from the counted crew. */
  const attendanceVisitors = (dayQuery.data?.attendance ?? [])
    .filter((row) => String(row.building_id) === selectedBuilding?.id && row.entry_type === "visitor")
    .map((row) => ({
      partyId: String(row.party_id),
      party: (dayQuery.data?.parties ?? []).find((party) => party.id === String(row.party_id))?.name ?? "",
      visitorName: String(row.visitor_name ?? ""),
      count: Number(row.headcount) || 1,
      shiftStart: String(row.shift_start).slice(0, 5),
      shiftEnd: String(row.shift_end).slice(0, 5),
    }));

  const projectConfigurationQuery = useQuery({
    queryKey: ["project-configuration", selectedProject?.id],
    queryFn: () => loadWithOfflineCache(
      offlineQueryKeys.projectConfiguration(selectedProject!.id),
      () => loadProjectConfiguration(supabase as SupabaseClient, selectedProject!.id),
    ),
    // A portal account does not read the project settings.
    enabled: Boolean(supabase && session && selectedProject && permissions.known && !portalModeFor(permissions)),
  });
  const configuredDisciplines = projectConfigurationQuery.data?.disciplines?.length
    ? projectConfigurationQuery.data.disciplines
    : [...constructionDisciplines];
  // Workforce (v5.0): the 72 predefined worker disciplines, then the ones this project added itself.
  const workforceDisciplines = [...workerDisciplines, ...configuredDisciplines.filter((item) => !(constructionDisciplines as readonly string[]).includes(item) && !(workerDisciplines as readonly string[]).includes(item))];
  const configuredShiftStart = projectConfigurationQuery.data?.default_shift_start?.slice(0, 5) ?? "07:00";
  const configuredShiftEnd = projectConfigurationQuery.data?.default_shift_end?.slice(0, 5) ?? "16:00";
  const projectLocationsQuery = useQuery({
    queryKey: ["project-locations", selectedProject?.id],
    queryFn: () => loadWithOfflineCache(
      offlineQueryKeys.projectLocations(selectedProject!.id),
      () => loadProjectLocations(supabase as SupabaseClient, selectedProject!.id) as Promise<ProjectLocationOption[]>,
    ),
    enabled: Boolean(supabase && session && selectedProject),
  });

  /* The dashboard's photo panel reads the project's own pictures, not the day's timeline:
     a project full of photos showed four empty placeholders because no photo had been
     filed as a field registration today. */
  const recentPhotosQuery = useQuery({
    queryKey: ["project-recent-photos", selectedProject?.id],
    queryFn: () => loadWithOfflineCache(
      offlineQueryKeys.projectRecentPhotos(selectedProject!.id),
      () => loadProjectRecentPhotos(supabase as SupabaseClient, selectedProject!.id),
    ),
    enabled: Boolean(supabase && session && selectedProject),
    staleTime: 60_000,
  });

  const notificationQuery = useQuery({
    queryKey: ["project-notifications", selectedProject?.id],
    queryFn: () => loadWithOfflineCache(
      offlineQueryKeys.projectNotifications(selectedProject!.id),
      () => loadProjectNotifications(supabase as SupabaseClient, selectedProject!.id),
    ),
    enabled: Boolean(supabase && session && selectedProject),
    staleTime: 60_000,
  });
  const notificationCounts = useNotificationCounts(supabase, selectedProject?.id, "project-notifications", Boolean(session));
  const unreadNotificationCount = notificationCounts?.unread ?? (notificationQuery.data ?? []).filter((notification) => !notification.read_at).length;

  const currentUserName = workspaceQuery.data?.profileName
    ?? String(session?.user.user_metadata?.display_name ?? session?.user.email?.split("@")[0] ?? text("CODECO user", "CODECO-gebruiker"));
  const onlineStorageStatus = syncState === "saving"
    ? text("Saving…", "Opslaan…")
    : syncState === "error"
      ? text("Not saved", "Niet opgeslagen")
      : syncState === "saved"
        ? text("Saved", "Opgeslagen")
        : text("Everything is up to date", "Alles is bijgewerkt");
  // One copy of the project's records for the Actions badge (Word 9: "Counts per form are shown as badges in
  // the left menu"), today's lines on the Overview and the report check. It shares the cache of the workspace,
  // so nothing loads twice.
  const badgeReportId = dayQuery.data?.report?.id ? String(dayQuery.data.report.id) : null;
  const projectRecordsQuery = useQuery({
    queryKey: ["project-operations", selectedProject?.id, badgeReportId],
    // Only after the day has loaded: the key then holds the final report id (one fetch, not two) and the
    // overview paints its own data first instead of competing with this one. A portal account has its own screen.
    enabled: Boolean(supabase && session && selectedProject && activeOrganizationId && dayQuery.isFetched && permissions.known && !portalModeFor(permissions)),
    staleTime: 30_000,
    queryFn: async () => {
      try {
        const snapshot = await loadProjectOperations(supabase!, selectedProject!.id, activeOrganizationId!, badgeReportId);
        await cacheProjectSnapshot(selectedProject!.id, badgeReportId, snapshot).catch(() => undefined);
        return snapshot;
      } catch (error) {
        const cached = await getCachedProjectSnapshot(selectedProject!.id, badgeReportId).catch(() => null);
        if (cached) return cached;
        throw error;
      }
    },
  });
  const projectRecords = projectRecordsQuery.data;
  const followUpBadge = useMemo(
    () => projectRecords ? (autoActionRows(projectRecords as unknown as Record<string, unknown>, { now: reportDate }) as unknown[]).length : 0,
    [projectRecords, reportDate],
  );
  // A module whose records the user may not read would only ever be an empty page.
  const navAllowed = (id: NavKey) => id === "acties" ? permissions.canAny("actions.read", "actions.create")
    : id === "projectdocs" ? permissions.canAny("documents.read", "files.read")
    : id === "records" ? permissions.can("records.read")
    // Rapid Verify and "View as" of the portals are Supervision's (Word 2 and 2.1): an account that cannot record
    // (the legacy client role) does not get them (OPUS-F24).
    : id === "verify" ? permissions.can("files.read") && (!permissions.known || permissions.can("records.create"))
      : id === "punchlist" ? permissions.can("findings.read")
        : id === "rapporten" ? permissions.canAny("reports.read", "reports.readapproved")
          : id === "contractorportal" || id === "clientportal" ? permissions.can("records.read") && (!permissions.known || permissions.can("records.create"))
          : true;
  const localizedNavigation = navigation.filter((item) => navAllowed(item.id)).map((item) => ({
    ...item,
    badge: item.id === "acties" && followUpBadge > 0 ? String(followUpBadge) : undefined,
    label: ({
      vandaag: text("Overview", "Overzicht"),
      project: text("Workspace", "Werkruimte"),
      acties: text("Actions", "Acties"),
      projectdocs: text("Project Documents", "Projectdocumenten"),
      records: text("Records & Photos", "Registraties & foto's"),
      punchlist: "Issues",
      verify: "Rapid Verify",
      rapporten: text("Reports", "Rapporten"),
      contractorportal: text("Contractor Portal", "Aannemersportaal"),
      clientportal: text("Client Portal", "Opdrachtgeversportaal"),
      // One name for the screen, whoever opens it; what is on it follows the role.
      meer: text("Management", "Beheer"),
    } satisfies Record<NavKey, string>)[item.id],
  }));

  // A screen the role has no right to open (a typed address, an old link) is not shown empty: it
  // leads back to the overview and says why.
  useEffect(() => {
    if (!permissions.known || navAllowed(activeNav)) return;
    const timer = window.setTimeout(() => {
      setToast(text("Your role has no access to that screen.", "Je rol heeft geen toegang tot dat scherm."));
      setActiveNav("vandaag");
    }, 0);
    return () => window.clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissions.known, activeNav]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const authTimeout = window.setTimeout(() => {
      if (active) setAuthReady(true);
    }, 8_000);
    // Offline the library cannot refresh an expired access token, so it answers "no
    // session". The session written to this device is used instead: without it an
    // installed app opened in the field showed the login screen with all its data sitting
    // unreachable on the phone.
    // Device storage is scoped to the account before anything cached can be shown: on a
    // shared device the previous account's readable copy is removed first.
    const scopeOfflineStorage = async (nextSession: Session | null) => {
      if (!nextSession) {
        setActiveOfflineUser(null);
        return;
      }
      await prepareOfflineStorageForUser(nextSession.user.id).catch(() => setActiveOfflineUser(nextSession.user.id));
    };
    void getSessionWithOfflineFallback(supabase).then(async (nextSession) => {
      await scopeOfflineStorage(nextSession);
      if (active) {
        setSession(nextSession);
        setAuthReady(true);
      }
    }).catch(() => {
      if (active) setAuthReady(true);
    }).finally(() => {
      window.clearTimeout(authTimeout);
    });
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") setPasswordRecovery(true);
      // Losing the session while there is no connection is not a sign-out: it is a refresh
      // that could not reach the server. Signing out on purpose clears the stored session,
      // so a real sign-out still ends here.
      if (!nextSession && !navigator.onLine && storedSessionOnThisDevice()) return;
      void scopeOfflineStorage(nextSession).then(() => {
        if (!active) return;
        setSession(nextSession);
        setAuthReady(true);
        if (!nextSession) {
          setPasswordRecovery(false);
          setSelectedProject(null);
          setSelectedBuilding(null);
          setFocusRecordId("");
          setWorkspaceStage("projects");
        }
      });
    });
    return () => {
      active = false;
      window.clearTimeout(authTimeout);
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  /**
   * Signing out hands the device to whoever signs in next. The readable project copy is
   * removed first; unsent work stays on the device for this account unless the user chose to
   * discard it. The page is reloaded afterwards so nothing of this account survives in memory.
   */
  const performSignOut = useCallback(async (options: { discardUnsent: boolean }) => {
    if (!supabase) return;
    setSigningOut(true);
    const userId = session?.user.id;
    try {
      if (options.discardUnsent && userId) await discardUnsentWork(userId);
      await releaseOfflineStorageOnSignOut();
    } catch {
      // A storage failure must not keep someone signed in on a device they are handing over.
    }
    queryClient.clear();
    const result = await supabase.auth.signOut().catch((error: unknown) => ({ error }));
    // Without a connection the server cannot revoke the session; the local copy still goes.
    if (result.error) await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    window.location.replace(window.location.pathname);
  }, [queryClient, session, supabase]);

  const requestSignOut = useCallback(async () => {
    const unsent = session ? await unsentWorkCount(session.user.id).catch(() => 0) : 0;
    if (unsent > 0) {
      setSignOutPrompt({ unsent });
      return;
    }
    await performSignOut({ discardUnsent: false });
  }, [performSignOut, session]);

  // A screen reader hears the connection change; the sync chip alone is only text on a button.
  const [connectivityNote, setConnectivityNote] = useState("");
  // Only a change of the connection is announced; a change of language is not "back online".
  const connectivitySeen = useRef<boolean | null>(null);
  useEffect(() => {
    const previous = connectivitySeen.current;
    connectivitySeen.current = isOnline;
    if (previous === null || previous === isOnline) return;
    setConnectivityNote(isOnline
      ? (language === "en" ? "Back online." : "Weer online.")
      : (language === "en" ? "No connection. Work is saved on this device." : "Geen verbinding. Werk wordt op dit apparaat bewaard."));
  }, [isOnline, language]);

  useEffect(() => {
    const online = () => setIsOnline(true);
    const offline = () => setIsOnline(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);

  useEffect(() => {
    // A confirmation goes by itself; an error stays until it has been read and closed.
    if (toast?.tone !== "success") return;
    const timeout = window.setTimeout(() => setToastState(null), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    const day = dayQuery.data;
    if (!day || !selectedBuilding) return;
    const hydration = window.setTimeout(() => {
      const start = projectStartFromRow(day.startChecks.find((row) => row.building_id === selectedBuilding.id) ?? null);
      const closeout = closeoutFromRow(day.closeouts.find((row) => row.building_id === selectedBuilding.id) ?? null);
      setProjectStartAnswers(start);
      setDailyCloseoutAnswers(closeout);
      setDayHydrated(true);

      setAttendance(attendanceRowsForBuilding(day, selectedBuilding.id, text("Unknown party", "Onbekende partij"), configuredShiftStart, configuredShiftEnd));
    }, 0);
    return () => window.clearTimeout(hydration);
  }, [configuredShiftEnd, configuredShiftStart, dayQuery.data, selectedBuilding, text]);

  useEffect(() => {
    if (!supabase || !session || !selectedProject) return;
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: ["project-day", selectedProject.id, reportDate] });
      void queryClient.invalidateQueries({ queryKey: ["workspace", session.user.id] });
      void queryClient.invalidateQueries({ queryKey: ["project-operations", selectedProject.id] });
      void queryClient.invalidateQueries({ queryKey: ["project-notifications", selectedProject.id] });
    };
    const channel = supabase
      .channel(`project-live:${selectedProject.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "actions", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "action_updates", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "site_registrations", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "day_reports", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "inspections", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "findings", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "hse_events", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "visual_captures", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "visual_annotations", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "drawing_pins", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "drawing_markups", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `project_id=eq.${selectedProject.id}` }, refresh)
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, reportDate, selectedProject, session, supabase]);

  const projectAttendanceTotal = useMemo(
    () => (dayQuery.data?.attendance ?? []).filter((row) => isOnSiteWorkforce(typeof row.entry_type === "string" ? row.entry_type : null, row.spec)).reduce((total, row) => total + Number(row.headcount ?? 0), 0),
    [dayQuery.data],
  );
  const reportNumber = String(dayQuery.data?.report?.report_number ?? `${dayQuery.data?.reportPrefix ?? "DR"}-${reportDate.replaceAll("-", "")}`);
  /**
   * The actions of today, with the ones that are still waiting on this device in front of
   * them. An action written without a connection has to be visible in the action centre,
   * otherwise it looks like it was never saved.
   */
  const pendingRecordsQuery = useQuery({
    queryKey: ["offline-records", selectedProject?.id],
    queryFn: () => listOfflineRecords(selectedProject!.id),
    networkMode: "always",
    refetchInterval: 20_000,
    enabled: Boolean(selectedProject),
  });
  const dayActions = withPendingActions(dayQuery.data?.actions ?? [], pendingRecordsQuery.data ?? []);
  /** What was recorded today, from the records themselves; null while they are not known yet. */
  const entries = useMemo<TimelineEntry[] | null>(() => {
    if (!projectRecords) return null;
    const time = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Paramaribo" });
    return dayEntries(withPendingRecords(projectRecords, pendingRecordsQuery.data ?? []), reportDate, selectedProject?.buildings ?? []).map((row) => {
      const label = row.type === "day_log" ? text("Day log", "Daglog") : row.type === "workforce" ? text("Workforce", "Workforce") : typeText(row.type, text);
      return {
        id: row.id,
        recordId: row.recordId,
        tab: row.tab as SearchDestination,
        time: row.at ? time.format(new Date(row.at)) : "",
        kind: row.kind as EntryKind,
        title: row.title || label,
        detail: row.headcount !== undefined
          ? `${row.headcount} ${row.headcount === 1 ? text("person", "persoon") : text("people", "personen")}`
          : row.note || [row.number, row.title ? label : ""].filter(Boolean).join(" · "),
        location: row.location,
        person: row.person,
        badgeTone: row.critical ? "red" : "green",
      };
    });
  }, [locale, pendingRecordsQuery.data, projectRecords, reportDate, selectedProject?.buildings, text]);
  /**
   * The header says what is true: records, photos and drawing pins that are still on this device
   * are counted here for every project, with and without a connection. While the count is not known,
   * it does not say that everything is up to date.
   */
  const waitingQuery = useQuery({
    queryKey: ["offline-waiting", session?.user.id],
    queryFn: loadWaitingWork,
    networkMode: "always",
    refetchInterval: 20_000,
    enabled: Boolean(session),
  });
  useEffect(() => {
    let timer = 0;
    const changed = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: ["offline-waiting"] }), 250);
    };
    window.addEventListener(WAITING_WORK_CHANGED, changed);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(WAITING_WORK_CHANGED, changed);
    };
  }, [queryClient]);
  // The page loads itself again after a new version (app/providers.tsx); once a screen with messages is open, it says why.
  const screenOpen = workspaceStage === "cockpit" && Boolean(selectedBuilding);
  useEffect(() => {
    if (!screenOpen) return;
    const timer = window.setTimeout(() => {
      try {
        if (!window.sessionStorage.getItem("codeco-updated")) return;
        window.sessionStorage.removeItem("codeco-updated");
      } catch { return; }
      setToast(text("The app has been updated.", "De app is bijgewerkt."));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [screenOpen, setToast, text]);
  const waitingOnDevice = waitingTotal(waitingQuery.data ?? []);
  const settled = isOnline && (syncState === "idle" || syncState === "saved");
  const waitingOnline = settled && waitingOnDevice > 0;
  const waitingUnknown = settled && !waitingOnline && (waitingQuery.isError || !waitingQuery.data);
  const waitingWords = text(`${waitingOnDevice} waiting on this device`, `${waitingOnDevice} ${waitingOnDevice === 1 ? "item wacht" : "items wachten"} op dit apparaat`);
  const storageStatus = waitingOnline
    ? waitingWords
    : waitingUnknown
    ? waitingQuery.isError
      ? text("Could not check this device for unsent work", "Kon niet nagaan of er nog werk op dit apparaat wacht")
      : text("Checking this device…", "Dit apparaat controleren…")
    : isOnline
    ? onlineStorageStatus
    : waitingOnDevice
      ? `${text("No connection", "Geen verbinding")} · ${waitingWords}`
      : text("No connection · working from this device", "Geen verbinding · je werkt vanaf dit apparaat");

  /** The words of the last refused save, for forms that show the reason next to the field. */
  const lastSaveErrorRef = useRef("");

  const runSynced = async <T,>(
    operation: () => Promise<T>,
    successMessage: string,
    // A registration that can wait on the device is allowed to run without a connection;
    // everything that changes an existing central record is not.
    options: { offlineCapable?: boolean } = {},
  ): Promise<T | null> => {
    if (!isOnline && !options.offlineCapable) {
      setSyncState("error");
      lastSaveErrorRef.current = text("No connection. Your input stays in this form.", "Geen verbinding. Je invoer blijft in dit formulier.");
      setToast(lastSaveErrorRef.current, "error");
      return null;
    }
    const countWaiting = async () => waitingTotal(await loadWaitingWork().catch(() => []));
    const queuedBefore = await countWaiting();
    setSyncState("saving");
    try {
      const result = await operation();
      if (selectedProject && supabase && isOnline) await requestProjectNotificationDispatch(supabase, selectedProject.id).catch(() => false);
      const queuedAfter = await countWaiting();
      // Show what now waits on this device straight away. The list also polls, but a record
      // that only appears twenty seconds after "Save" reads as a record that was lost.
      if (queuedAfter !== queuedBefore) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["offline-records"] }),
          queryClient.invalidateQueries({ queryKey: ["offline-waiting"] }),
        ]);
      }
      setSyncState(queuedAfter > queuedBefore ? "idle" : "saved");
      setToast(queuedAfter > queuedBefore
        ? text("Saved on this device. Sent when you're online.", "Opgeslagen op dit apparaat. Wordt verstuurd zodra je online bent.")
        : successMessage);
      // Callers test the result for truth to know the save succeeded; an operation that
      // returns nothing (Promise<void>) must not read as a failure, or the dialog stays open
      // after a successful save — which is exactly what the daily questions did.
      return (result === undefined ? true : result) as T;
    } catch (error) {
      setSyncState("error");
      lastSaveErrorRef.current = userFacingError(error, text);
      setToast(lastSaveErrorRef.current, "error");
      return null;
    }
  };

  // A refused save is explained by the message; the chip does not stay red for the rest of the visit.
  useEffect(() => {
    if (syncState !== "error") return;
    const timer = window.setTimeout(() => setSyncState("idle"), 8000);
    return () => window.clearTimeout(timer);
  }, [syncState]);

  const openQuickAdd = () => {
    // Nothing may come between the tap and the camera. Asking for the compass here showed
    // iOS's motion permission dialog first, which used up the tap: the camera never opened
    // (client, 01-11-2026). The direction is read from the photo itself.
    quickCameraInputRef.current?.click();
  };

  const receiveQuickCameraPhoto = async (files: FileList | null) => {
    // Judged by the bytes: a camera that labels a JPEG "image/jpg" or not at all still counts.
    // A photo that cannot be used is named, never dropped without a word.
    const { photos: captured, refused } = await prepareCameraPhotos(files);
    if (!captured.length) {
      if (refused.length) setToast(photoRefusalMessage(refused, text), "error");
      return;
    }
    if (!selectedProject || !selectedBuilding) {
      setToast(text("Choose a project and building first.", "Kies eerst een project en gebouw."), "error");
      return;
    }
    // The camera button and the Photos tile are one way of taking photos: the photo lands in
    // the photo library, next to any photo taken before it that is not saved yet, instead of
    // replacing it. It is written to the device first: until the library has opened (offline
    // without a project copy it cannot) the photo was only in memory, and a reload lost it.
    const draftKey = formDraftKey("library-photos", selectedProject.id);
    const waiting = await loadFormDraft<PhotoEvidence[]>(draftKey);
    const kept = Array.isArray(waiting?.value) ? waiting.value : [];
    const fresh = captured.filter((file) => !kept.some((photo) => photo?.original instanceof File && samePhotoFile(photo.original, file)));
    await saveFormDraft(draftKey, [...kept, ...fresh.map((file) => toPhotoEvidence(file))]);
    setPendingQuickPhotos(captured);
    setToast(refused.length
      ? `${text("Photo added. Describe it and save.", "Foto toegevoegd. Omschrijf en sla op.")} ${photoRefusalMessage(refused, text)}`
      : text("Photo added. Describe it and save.", "Foto toegevoegd. Omschrijf en sla op."), refused.length ? "error" : "success");
    openWorkspaceModule("files");
    setModal(null);
  };

  useEffect(() => {
    const listener = (event: Event) => {
      if ((event as CustomEvent<boolean>).detail) setToast(text("Your draft is saved.", "Je concept is bewaard."));
      else setToast(text("Draft not saved: this device has no room for it.", "Concept niet bewaard: dit apparaat heeft er geen ruimte voor."), "error");
    };
    window.addEventListener("codeco:draft-saved", listener);
    return () => window.removeEventListener("codeco:draft-saved", listener);
  }, [setToast, text]);

  const navigateRef = useRef<((next: NavKey) => void) | null>(null);
  // The Workspace asks for another main menu item (for example "Open log" → Records & Photos).
  useEffect(() => {
    const listener = (event: Event) => {
      const target = (event as CustomEvent<string>).detail;
      if (navKeys.includes(target as NavKey)) navigateRef.current?.(target as NavKey);
    };
    window.addEventListener("codeco:open-nav", listener);
    return () => window.removeEventListener("codeco:open-nav", listener);
  }, []);

  const navigate = (next: NavKey) => {
    if (next === "project") {
      setInitialProjectTab("home");
      setWorkspaceSearch(null);
    }
    if (next === "records") setRecordsView(null);
    if (next === "acties") setActionsPlace(null);
    if (next === "verify") setVerifyPlace(null);
    setFromRecords(false);
    // Project Docs and Punchlist are the workspace with one module already open.
    if (next === "projectdocs") setInitialProjectTab("documents");
    if (next === "punchlist") setInitialProjectTab("findings");
    // Reaching the action centre from the bar means the worklist; only the deadline
    // tile of the workspace asks for the deadline view.
    setActionCenterView("work");
    // A new destination is a new screen: the record the action centre pointed at is done.
    setFocusRecordId("");
    setOpenAsList(false);
    // Any deliberate navigation ends the Management submission hand-off, so the
    // workspace never stays unlocked for contractor document types.
    setExternalSubmissionIntent(false);
    returnToCheck.current = null;
    setMobileMenuOpen(false);
    setActiveNav(next);
    window.scrollTo({ top: 0 });
  };
  useEffect(() => { navigateRef.current = navigate; });
  /** The main menu: asks first when Management holds typed settings that are not saved. */
  const [settingsUnsaved, noteSettingsUnsaved] = useState(false);
  const openFromMenu = async (next: NavKey) => {
    if (settingsUnsaved && next !== "meer" && !(await askConfirm({ title: text("Leave without saving?", "Weggaan zonder opslaan?"), action: text("Leave", "Weggaan"), danger: true }))) return;
    navigate(next);
  };

  /**
   * Every route into a workspace module runs through here. Setting the tab and the
   * destination by hand skipped what navigate does — closing the mobile menu, dropping the
   * record the previous screen pointed at, and starting at the top — so the same module
   * opened differently depending on which tile, menu row or dialog asked for it.
   */
  const openWorkspaceModule = (tab: ProjectTabKey) => {
    navigate("project");
    setInitialProjectTab(tab);
  };
  const openModuleRecords = (tab: ProjectTabKey) => {
    openWorkspaceModule(tab);
    setOpenAsList(true);
  };

  /**
   * Everything the screen is holding that belongs to one project: the day it mirrors, the
   * record that is being written, the action that is open, the photos still waiting on the
   * device. It is wiped the moment another project becomes the active one, so no line of
   * one project can ever be read under the name of another while its own day is loading.
   */
  const resetProjectScopedState = useCallback(() => {
    setAttendance([]);
    setProjectStartAnswers(null);
    setDailyCloseoutAnswers(null);
    setDayHydrated(false);
    setSelectedAction(null);
    setContextBuildingId(null);
    setProjectTabPreset(undefined);
    setExternalSubmissionIntent(false);
    setActionCenterView("work");
    setPendingQuickPhotos([]);
    setWorkspaceSearch(null);
    setRecordsView(null);
    setFromRecords(false);
    setActionsPlace(null);
    setVerifyPlace(null);
  }, []);

  const chooseProject = (project: ProjectContext) => {
    if (project.id !== selectedProject?.id) resetProjectScopedState();
    setFocusRecordId("");
    setModal(null);
    setMobileMenuOpen(false);
    setSelectedProject(project);
    setSelectedBuilding(project.buildings[0] ?? null);
    setWorkspaceStage("cockpit");
    setActiveNav("vandaag");
    setInitialProjectTab("home");
    window.scrollTo({ top: 0 });
  };

  /**
   * The safety net under every other way the active project can change: the back button,
   * a restored address, a sign-out. Whichever route was taken, the screen never keeps the
   * previous project's records around.
   */
  const hydratedProjectRef = useRef<string | null>(null);
  useEffect(() => {
    const projectId = selectedProject?.id ?? null;
    if (hydratedProjectRef.current === projectId) return;
    hydratedProjectRef.current = projectId;
    resetProjectScopedState();
  }, [resetProjectScopedState, selectedProject?.id]);

  /**
   * Photos that were taken but never saved, found back when the project opens: the photo
   * library's pending photos, or the one staged on the photo screen. Either way the bar
   * leads back to them.
   */
  const [unsavedPhotos, setUnsavedPhotos] = useState<{ count: number; tab: "files" | "visual"; files: File[] } | null>(null);
  useEffect(() => {
    const projectId = selectedProject?.id;
    if (!projectId) return;
    let cancelled = false;
    const refresh = (raise: boolean) => {
      void Promise.all([
        loadFormDraft<Array<{ file?: Blob }>>(formDraftKey("library-photos", projectId)),
        loadFormDraft<File[]>(formDraftKey("quick-photo", projectId)),
      ]).then(([library, staged]) => {
        if (cancelled) return;
        const libraryCount = Array.isArray(library?.value) ? library.value.filter((photo) => photo?.file instanceof Blob).length : 0;
        const stagedFiles = Array.isArray(staged?.value) ? staged.value.filter((file) => file instanceof Blob) : [];
        const next = libraryCount
          ? { count: libraryCount, tab: "files" as const, files: [] }
          : stagedFiles.length ? { count: stagedFiles.length, tab: "visual" as const, files: stagedFiles } : null;
        // The bar is raised for photos left behind at start-up; later it only goes away, so it
        // does not appear over the very form the photos are being added in.
        setUnsavedPhotos((current) => raise || !next ? next : current);
      });
    };
    refresh(true);
    // Saving or discarding the photos clears the draft; the bar goes with it, without a reload.
    const onChange = () => refresh(false);
    window.addEventListener(FORM_DRAFTS_CHANGED, onChange);
    return () => { cancelled = true; window.removeEventListener(FORM_DRAFTS_CHANGED, onChange); };
  }, [selectedProject?.id]);

  /**
   * The screen the app is showing, in the few things a user would call a page: the
   * project, the destination in the bar, the open module and any full-screen dialog.
   * Everything else is detail inside a screen and stays out of the history.
   */
  const screen: AppScreen = useMemo(() => ({
    project: workspaceStage === "cockpit" && selectedProject ? selectedProject.id : null,
    nav: activeNav,
    tab: initialProjectTab,
    modal: modal ?? null,
    menu: mobileMenuOpen,
    record: focusRecordId,
  }), [activeNav, focusRecordId, initialProjectTab, mobileMenuOpen, modal, selectedProject, workspaceStage]);

  /** Puts the app back on a screen the back button handed to us. */
  const applyScreen = useCallback((restored: AppScreen) => {
    const projects = workspaceQuery.data?.projects ?? [];
    if (!restored.project) {
      setWorkspaceStage("projects");
    } else {
      const project = projects.find((candidate) => candidate.id === restored.project);
      if (project) {
        setSelectedProject((current) => current?.id === project.id ? current : project);
        setSelectedBuilding((current) => current && project.buildings.some((building) => building.id === current.id)
          ? current
          : project.buildings[0] ?? null);
      }
      setWorkspaceStage("cockpit");
    }
    setActiveNav(navKeys.includes(restored.nav as NavKey) ? restored.nav as NavKey : "vandaag");
    // Project Documents and the punch list are the workspace with one module open: an address that names only them opens that module.
    const entryTab: ProjectTabKey = restored.nav === "projectdocs" ? "documents" : restored.nav === "punchlist" ? "findings" : "home";
    setInitialProjectTab(projectTabKeys.includes(restored.tab as ProjectTabKey) ? restored.tab as ProjectTabKey : entryTab);
    setFocusRecordId(restored.record ?? "");
    setFromRecords(false);
    setSelectedAction(null);
    // A dialog that only makes sense with a record in hand is not restored from an
    // entry; the screen behind it is what the user asked to go back to.
    // Only a dialog that still exists comes back: an older address can name one that became a
    // workspace page, such as the day log or the workforce register.
    const contextFreeModal = restored.modal && restorableModals.includes(restored.modal as Exclude<ModalKey, null>)
      ? restored.modal as ModalKey
      : null;
    setModal(contextFreeModal);
    setMobileMenuOpen(restored.menu);
    // A restored screen is a fresh screen: never keep the previous one's scroll.
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [workspaceQuery.data?.projects]);

  // A reload, a shared link or a phone that reopens the installed app lands on the
  // screen the address bar describes instead of at the beginning.
  const restoredFromUrlRef = useRef(false);
  // Read once, before the history hook's first replaceState rewrites the address bar to
  // the project-less start screen; reading it later found an empty query and every reload
  // dropped the user back on project selection.
  const [initialSearch] = useState(() => (typeof window === "undefined" ? "" : window.location.search));
  const [deliveryLink, setDeliveryLink] = useState(() => {
    const query = new URLSearchParams(initialSearch);
    const id = query.get("notification");
    const project = query.get("project");
    return id && project ? { id, project } : null;
  });
  // G09: a record link (from a report, a mail or a shared address) waits in the address bar until it has been opened.
  // While the sign-in is in front, or the projects are still loading, the history hook would otherwise replace it with
  // the start screen, and a reload or a second sign-in attempt lost the destination.
  const [urlScreenPending, setUrlScreenPending] = useState(() => Boolean(screenFromSearch(initialSearch).project));
  useScreenHistory(screen, applyScreen, Boolean(deliveryLink) || urlScreenPending);
  // The projects arrive from the server, so the screen in the address bar can only be
  // restored once they are there. That is exactly what an effect is for.
  useEffect(() => {
    if (restoredFromUrlRef.current) return;
    const projects = workspaceQuery.data?.projects;
    if (!projects?.length) return;
    restoredFromUrlRef.current = true;
    const fromUrl = screenFromSearch(initialSearch);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address bar can only be restored once the projects have loaded
    setUrlScreenPending(false);
    if (!fromUrl.project) {
      // A contractor or client signing in with name and PIN opens their one project instead of a list of one.
      if (projects.length === 1 && isPinAccountEmail(session?.user.email ?? "")) applyScreen(screenFromSearch(`?project=${projects[0].id}`));
      return;
    }
    const project = projects.find((candidate) => candidate.id === fromUrl.project);
    if (!project) {
      // A link to a project this account cannot open (or that no longer exists) says so,
      // instead of landing on the project list as if nothing had been asked.
      setAccountNotice({ message: text("That project is not available to this account. Choose one from the list.", "Dat project is niet beschikbaar voor dit account. Kies een project uit de lijst."), tone: "error" });
      return;
    }
    applyScreen(fromUrl);
  }, [applyScreen, initialSearch, text, workspaceQuery.data?.projects, session?.user.email]);

  const openNotificationRecord = (notification: Pick<ProjectNotification, "source_id" | "source_type">) => {
    const record = notification.source_id;
    if (!selectedProject || !record) return;
    void notificationSourceType(supabase, notification.source_type, record)
      .then((sourceType) => applyScreen(notificationRecordScreen(selectedProject.id, sourceType, record, Boolean(portalModeFor(permissions)))));
  };

  const notificationPortalMode = Boolean(portalModeFor(permissions));
  // A portal account opens the portal's screen: the link waits until the account's permissions are known.
  const notificationPermissionsKnown = permissions.known;
  const notificationProjectId = selectedProject?.id;
  const notificationUserId = session?.user.id;
  useEffect(() => {
    if (!deliveryLink || !supabase || !notificationUserId || !workspaceQuery.data) return;
    if (!workspaceQuery.data.projects.some((project) => project.id === deliveryLink.project)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- an unavailable project has no link to resolve
      setDeliveryLink(null);
      return;
    }
    if (notificationProjectId !== deliveryLink.project || !notificationPermissionsKnown) return;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.from("notifications").select("source_type,source_id")
        .eq("project_id", deliveryLink.project).eq("recipient_user_id", notificationUserId)
        .eq("id", deliveryLink.id).maybeSingle();
      const sourceType = data?.source_id ? await notificationSourceType(supabase, data.source_type, data.source_id) : null;
      if (cancelled) return;
      if (data?.source_id) applyScreen(notificationRecordScreen(deliveryLink.project, sourceType, data.source_id, notificationPortalMode));
      else setToast(text("This notification is unavailable to this account.", "Deze melding is niet beschikbaar voor dit account."), "error");
      setDeliveryLink(null);
    })();
    return () => { cancelled = true; };
  }, [applyScreen, deliveryLink, notificationPermissionsKnown, notificationPortalMode, notificationProjectId, notificationUserId, setToast, supabase, text, workspaceQuery.data]);

  const focusedAction = useQuery({
    queryKey: ["notification-action", notificationProjectId, focusRecordId, notificationUserId],
    enabled: Boolean(supabase && notificationUserId && notificationProjectId && focusRecordId && activeNav === "acties"),
    queryFn: async () => {
      const result = await supabase!.from("actions").select("*").eq("project_id", notificationProjectId!).eq("id", focusRecordId).maybeSingle();
      if (result.error) throw result.error;
      return result.data as ProjectAction | null;
    },
  });
  const actionDetail = modal === "action_detail" ? selectedAction : activeNav === "acties" && focusRecordId ? focusedAction.data : null;
  // The same request as the lists of the workspace, so the window names the person the list names.
  const actionPeople = useQuery({
    queryKey: ["project-people", selectedProject?.id],
    enabled: Boolean(supabase && selectedProject && actionDetail?.owner_user_id),
    queryFn: () => loadProjectPeople(supabase!, selectedProject!.id),
    staleTime: 5 * 60_000,
    networkMode: "always",
  });
  const actionOwner = actionDetail ? [
    companyEmployees.find((member) => member.userId === actionDetail.owner_user_id)?.displayName?.trim() || actionPeople.data?.find((person) => person.id === actionDetail.owner_user_id)?.name,
    dayQuery.data?.parties.find((party) => party.id === actionDetail.owner_party_id)?.name,
  ].filter(Boolean).join(" · ") : "";

  const openProjectAction = (actionId: string) => {
    const action = dayActions.find((item) => item.id === actionId);
    if (!action) {
      setToast(text("This action is no longer in the list. Open Actions to find it.", "Deze actie staat niet meer in de lijst. Open Acties om hem te vinden."), "error");
      return;
    }
    // An action that is still waiting on the device has no central record to
    // update yet; opening its detail would offer buttons that cannot work.
    if (isPendingRecordId(action.id)) {
      setToast(text("Not sent yet. It opens after sending.", "Nog niet verzonden. Opent na verzending."), "error");
      return;
    }
    setSelectedAction(action);
    setModal("action_detail");
  };

  const openProjectStartForAllBuildings = () => {
    setContextBuildingId(ALL_BUILDINGS);
    setModal("project_start");
  };

  /**
   * The day closeout has one form: the day log. A second, four-step "daily questions" form
   * wrote the same record and asked again for deliveries, agreements, change orders and the
   * photo count, which each have their own register in the workspace.
   */
  const openDayLog = () => {
    setModal(null);
    openWorkspaceModule("daily");
    setProjectTabPreset({ dailyWorkView: "day" });
  };

  const addBuilding = async (input: { code: string; name: string; description: string }) => {
    if (!selectedProject || !supabase) return false;
    lastSaveErrorRef.current = "";
    const created = await runSynced(
      async () => {
        const building = await createBuilding(supabase, { projectId: selectedProject.id, code: input.code, name: input.name, description: input.description });
        // The database answers a code that is already in use with the building that owns it
        // instead of an error. That is not a new building: say so, and add nothing to the count.
        if (selectedProject.buildings.some((existing) => existing.id === building.id)) {
          throw new Error(text(
            `A building with code ${input.code.toUpperCase()} already exists in this project. Use another code.`,
            `Er bestaat al een gebouw met code ${input.code.toUpperCase()} in dit project. Gebruik een andere code.`,
          ));
        }
        return building;
      },
      text("Building added to the project.", "Gebouw aan het project toegevoegd."),
    );
    if (!created) return lastSaveErrorRef.current || false;
    const newBuilding: BuildingContext = {
      id: created.id,
      code: created.code,
      name: created.name,
      description: created.description ?? "",
      progress: 0,
      openIssues: 0,
      issueCount: 0,
      ncrCount: 0,
      inspectionCount: 0,
      technicalInstructionCount: 0,
      changeOrderCount: 0,
      agreementCount: 0,
      photoCount: 0,
      todayPlannedWork: [],
    };
    setSelectedProject((current) => current ? { ...current, buildings: [...current.buildings, newBuilding] } : current);
    if (!selectedBuilding) {
      // The first building: the project can be opened now.
      setSelectedBuilding(newBuilding);
      setModal(null);
    }
    await queryClient.invalidateQueries({ queryKey: ["workspace", session?.user.id] });
    return true;
  };

  const addFloors = async (buildingId: string, floors: ProjectLocationOption[]) => {
    if (!selectedProject || !supabase || !activeOrganizationId) return false;
    lastSaveErrorRef.current = "";
    const copied = await runSynced(
      async () => { await copyFloors(supabase, { organizationId: activeOrganizationId, projectId: selectedProject.id, buildingId, floors }); return true; },
      text("Levels added.", "Verdiepingen toegevoegd."),
    );
    if (!copied) return lastSaveErrorRef.current || false;
    await Promise.all(["project-locations", "project-operations"].map((name) => queryClient.invalidateQueries({ queryKey: [name, selectedProject.id] })));
    return true;
  };

  /** A change in Manage team: true, or the reason it was refused. The toast stands behind that window. */
  const saveAccess = async (operation: () => Promise<unknown>, successMessage: string): Promise<true | string> => {
    lastSaveErrorRef.current = "";
    if (!(await runSynced(operation, successMessage))) {
      // The list can be what was out of date. Not awaited: without a connection the reason must not wait for it.
      void internalAccessQuery.refetch();
      return lastSaveErrorRef.current;
    }
    await internalAccessQuery.refetch();
    return true;
  };

  const startProject = async (buildings: BuildingContext[], answers: ProjectStartAnswers) => {
    if (!supabase || !selectedProject || !buildings.length) return false;
    const saved = await runSynced(
      async () => {
        const results = await Promise.allSettled(buildings.map((building) => saveProjectStart(supabase, {
          projectId: selectedProject.id,
          buildingId: building.id,
          answers,
          reportDate,
        })));
        const refused = results.flatMap((result, index) => result.status === "rejected" ? [{ building: buildings[index], reason: result.reason as unknown }] : []);
        if (refused.length === buildings.length) throw refused[0].reason;
        return { refused };
      },
      text("Workday started. Next: day log.", "Werkdag gestart. Hierna: daglog."),
    );
    // Also after a refusal: another building can be saved, and the screen has to show that.
    const refreshed = Promise.all([
      queryClient.invalidateQueries({ queryKey: ["project-day", selectedProject.id, reportDate] }),
      queryClient.invalidateQueries({ queryKey: ["workspace", session?.user.id] }),
    ]);
    if (!saved) return false;
    const refusedBuildings = saved.refused.map((item) => item.building);
    if (buildings.some((building) => building.id === selectedBuilding?.id && !refusedBuildings.includes(building))) setProjectStartAnswers(answers);
    if (refusedBuildings.length) {
      const started = buildings.filter((building) => !refusedBuildings.includes(building)).map((building) => building.name).join(", ");
      const notSaved = refusedBuildings.map((building) => building.name).join(", ");
      const reason = userFacingError(saved.refused[0].reason, text);
      setSyncState("error");
      setToast(text(`Started for ${started}. Not saved for ${notSaved}: ${reason}`, `Gestart voor ${started}. Niet opgeslagen voor ${notSaved}: ${reason}`), "error");
      return false;
    }
    // Back to where the start was asked for: the report check, the overview, or the day log that
    // needed the weather. Jumping to the overview left a half-written day log behind.
    if (returnToCheck.current === "start") {
      returnToCheck.current = null;
      await refreshed;
      setModal("report");
      return true;
    }
    setModal(null);
    await refreshed;
    return true;
  };

  if (!isSupabaseConfigured || !supabase) {
    return <AppStateScreen title={text("Workspace configuration is missing", "Werkruimteconfiguratie ontbreekt")} copy={text("Not configured yet. Ask your CODECO administrator.", "Nog niet geconfigureerd. Vraag het aan je CODECO-beheerder.")} />;
  }

  if (!authReady) {
    return <AppStateScreen title={text("Opening the app", "App openen")} copy={text("Checking access…", "Toegang controleren…")} loading />;
  }

  if (!session) {
    return <AuthScreen client={supabase} />;
  }

  // Without a connection no code can be checked; only what this device already holds is shown then.
  if (isOnline && owesSecondStep(session)) {
    return <SecondStepScreen client={supabase} signOut={() => void performSignOut({ discardUnsent: false })} />;
  }

  if (passwordRecovery || session.user.user_metadata?.must_set_password === true) {
    return (
      <PasswordSetupScreen
        mode={passwordRecovery ? "recovery" : "invitation"}
        email={session.user.email ?? ""}
        save={async (answers) => {
          const result = await supabase.auth.updateUser({
            password: answers.password,
            data: { must_set_password: false },
          });
          if (result.error) throw result.error;
          setPasswordRecovery(false);
          setAccountNotice({ message: text("Password changed.", "Wachtwoord gewijzigd."), tone: "success" });
          if (!deliveryLink) window.history.replaceState(null, "", window.location.pathname);
          setSession((current) => current ? { ...current, user: result.data.user } : current);
        }}
        signOut={() => void performSignOut({ discardUnsent: false })}
      />
    );
  }

  if (workspaceQuery.isLoading) {
    return (
      <AppStateScreen
        title={text("Loading CODECO workspace", "CODECO-werkruimte laden")}
        copy={text("Loading projects…", "Projecten laden…")}
        loading
        steps={[
          text("Session verified", "Sessie geverifieerd"),
          text("Loading projects and buildings", "Projecten en gebouwen laden"),
          text("Applying your project permissions", "Je projectrechten toepassen"),
        ]}
      />
    );
  }

  if (workspaceQuery.isError || !workspaceQuery.data) {
    return <AppStateScreen title={text("Workspace unavailable", "Werkruimte niet beschikbaar")} copy={userFacingError(workspaceQuery.error, text, text("The central data could not be loaded.", "De centrale gegevens konden niet worden geladen."))} action={() => void workspaceQuery.refetch()} signOut={() => void performSignOut({ discardUnsent: false })} />;
  }

  if (workspaceQuery.data.organizations.length === 0) {
    if (!workspaceQuery.data.canBootstrapOrganization) {
      return (
        <AccessPendingScreen
          email={session.user.email ?? ""}
          checking={workspaceQuery.isFetching}
          checkAgain={() => void workspaceQuery.refetch()}
          signOut={() => void performSignOut({ discardUnsent: false })}
        />
      );
    }
    return (
      <OrganizationSetupScreen
        userEmail={session.user.email ?? ""}
        defaultDisplayName={currentUserName}
        save={async (answers) => {
          const saved = await runSynced(
            () => bootstrapOrganization(supabase, {
              name: answers.organizationName,
              slug: answers.organizationSlug,
              displayName: answers.displayName,
            }),
            text("The CODECO workspace has been created.", "De CODECO-werkruimte is aangemaakt."),
          );
          if (saved) await queryClient.invalidateQueries({ queryKey: ["workspace", session.user.id] });
          return Boolean(saved);
        }}
        signOut={() => void performSignOut({ discardUnsent: false })}
      />
    );
  }

  if (workspaceQuery.data.projects.length === 0 && !workspaceQuery.data.putAwayProjects?.length) {
    // Only someone who may create projects can finish the setup; the database refuses anyone else.
    if (!workspaceQuery.data.manageableOrganizationIds.includes(workspaceQuery.data.organizations[0].id)) {
      return <AccessPendingScreen email={session.user.email ?? ""} checking={workspaceQuery.isFetching} checkAgain={() => void workspaceQuery.refetch()} signOut={() => void performSignOut({ discardUnsent: false })} />;
    }
    return (
      <ProjectSetupScreen
        organizationName={workspaceQuery.data.organizations[0].name}
        save={async (answers) => {
          const saved = await runSynced(
            () => createProjectWorkspace(supabase, {
              organizationId: workspaceQuery.data.organizations[0].id,
              ...answers,
            }),
            text("Project created.", "Project aangemaakt."),
          );
          if (saved) await queryClient.invalidateQueries({ queryKey: ["workspace", session.user.id] });
          return saved ? true : (lastSaveErrorRef.current || false);
        }}
        signOut={() => void performSignOut({ discardUnsent: false })}
      />
    );
  }

  if (workspaceStage !== "cockpit" || !workspaceQuery.data.projects.length) {
    return (
      <ContextSelection
        client={supabase}
        putAwayProjects={workspaceQuery.data.putAwayProjects ?? []}
        reloadProjects={() => queryClient.invalidateQueries({ queryKey: ["workspace", session.user.id] })}
        projects={workspaceQuery.data.projects}
        chooseProject={chooseProject}
        organizationName={workspaceQuery.data.organizations[0].name}
        createProject={async (answers) => {
          const saved = await runSynced(
            () => createProjectWorkspace(supabase, {
              organizationId: workspaceQuery.data!.organizations[0].id,
              ...answers,
            }),
            text("Project created.", "Project aangemaakt."),
          );
          if (saved) await queryClient.invalidateQueries({ queryKey: ["workspace", session.user.id] });
          return saved ? true : (lastSaveErrorRef.current || false);
        }}
        notice={accountNotice}
        canCreateProject={Boolean(workspaceQuery.data.manageableOrganizationIds.includes(workspaceQuery.data.organizations[0].id))}
        currentUserName={currentUserName}
        storageStatus={storageStatus}
        waiting={waitingQuery.data ?? []}
        isOnline={isOnline}
        offlineCached={Boolean(workspaceQuery.data._offlineCached)}
        signOut={() => void requestSignOut()}
        signOutDialog={signOutPrompt ? (
          <SignOutDialog
            unsent={signOutPrompt.unsent}
            busy={signingOut}
            close={() => setSignOutPrompt(null)}
            signOut={(discardUnsent) => void performSignOut({ discardUnsent })}
          />
        ) : null}
      />
    );
  }

  // Until the first answer it is not known whether this is a portal account, which must never see the supervisor's screen.
  if (permissions.loading) {
    return <AppStateScreen title={text("Opening project", "Project openen")} copy={text("Loading your access…", "Je toegang laden…")} loading />;
  }
  // Someone already known here as a supervisor keeps the screen with a form in it, read-only until the rights are confirmed.
  if (selectedProject && !permissions.known && supervisorOf !== accountInProject) {
    return (
      <AppStateScreen
        title={text("Your access could not be loaded", "Je toegang kon niet worden geladen")}
        copy={text("Check the connection and try again.", "Controleer de verbinding en probeer het opnieuw.")}
        action={() => void queryClient.invalidateQueries({ queryKey: ["project-permissions"] })}
        back={() => setWorkspaceStage("projects")}
        signOut={() => void performSignOut({ discardUnsent: false })}
      />
    );
  }

  if (selectedProject && !selectedBuilding) {
    const canAddBuilding = permissions.can("project.configure");
    return (
      <div className="access-shell">
        <section className="access-card state-card">
          <div className="setup-top"><div className="access-brand"><CompanyLogo subtitle={text("Construction supervision", "Bouwsupervisie")} /></div><LanguageSwitcher /></div>
          <span className="state-icon"><AlertTriangle size={26} /></span>
          <h1>{text("This project has no building yet", "Dit project heeft nog geen gebouw")}</h1>
          <p>{canAddBuilding
            ? text("Add a first building to continue.", "Voeg een eerste gebouw toe om verder te gaan.")
            : text("Ask your administrator to add the first building.", "Vraag je beheerder om het eerste gebouw toe te voegen.")}</p>
          <div className="system-actions">
            {canAddBuilding ? <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={() => setModal("manage_buildings")}><Plus size={15} aria-hidden="true" /> {text("Add building", "Gebouw toevoegen")}</button> : null}
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => setWorkspaceStage("projects")}><ArrowLeft size={15} aria-hidden="true" /> {text("Back to projects", "Terug naar projecten")}</button>
          </div>
        </section>
        {modal === "manage_buildings" ? (
          <ManageBuildingsModal buildings={selectedProject.buildings} close={() => setModal(null)} canAddBuilding={canAddBuilding} addBuilding={addBuilding} />
        ) : null}
        <Toast toast={toast} close={() => setToastState(null)} />
      </div>
    );
  }

  // Taking a photo files a record and a file; a reader (the client) does neither.
  const canRecord = permissions.canAny("records.create", "files.manage");
  const projectName = selectedProject?.name ?? "Project";
  const availableProjects = workspaceQuery.data.projects;
  const projectCount = availableProjects.length;
  const buildingName = selectedBuilding?.name ?? text("Building", "Gebouw");
  const overviewPanelProps = {
    client: supabase!,
    projectId: selectedProject?.id ?? "",
    organizationId: activeOrganizationId ?? "",
    reportId: dayQuery.data?.report?.id ? String(dayQuery.data.report.id) : null,
    parties: dayQuery.data?.parties ?? [],
    actions: dayActions,
    openModule: openModuleRecords,
    openNav: (nav: "acties" | "verify" | "meer" | "rapporten") => navigate(nav),
    openOverdue: () => { navigate("acties"); setActionCenterView("deadlines"); },
    openShare: (shareId: string) => { if (selectedProject) applyScreen(notificationRecordScreen(selectedProject.id, "portal_share", shareId)); },
  };
  const buildingCount = selectedProject?.buildings.length ?? 0;
  const buildingContextLabel = buildingCount > 1
    ? text(`${buildingCount} buildings`, `${buildingCount} gebouwen`)
    : buildingName;
  const contextIsAllBuildings = contextBuildingId === ALL_BUILDINGS;
  const contextBuilding = contextIsAllBuildings
    ? null
    : selectedProject?.buildings.find((building) => building.id === contextBuildingId) ?? selectedBuilding;
  const projectStartFor = (buildingId: string | undefined) => buildingId === ALL_BUILDINGS
    ? null
    : buildingId === selectedBuilding?.id
      ? projectStartAnswers
      : projectStartFromRow(dayQuery.data?.startChecks.find((row) => row.building_id === buildingId) ?? null);
  const allStartTargets: BuildingContext[] = projectStartTargets(selectedProject?.buildings ?? [], dayQuery.data?.startChecks ?? []);

  /**
   * The working report is built by the server from the rows as they are now, the same way the
   * frozen version is, so the draft and the final document have the same tables.
   */
  const buildDraftReportSnapshot = async (): Promise<DailyReportPdfSnapshot | null> => {
    const reportId = dayQuery.data?.report?.id;
    if (!supabase || !reportId) return null;
    const result = await supabase.rpc("build_day_report_snapshot", { p_day_report_id: String(reportId) });
    if (result.error || !result.data) throw result.error ?? new Error("The report could not be prepared.");
    const { draftDailySnapshot } = await import("@/lib/reports/daily-report-pdf");
    return draftDailySnapshot(result.data as FormalReportSnapshot);
  };

  /**
   * The day log and the workforce register are workspace pages, like every other record form.
   * They write the day report itself, so their save lives here; the workspace places them.
   * Until the day has loaded they wait, so a form never opens empty and stays empty.
   */
  const dailyForms: DailyFormRenderers = {
    renderDayLog: ({ focus, todayFor, close, openModule, openWorkforce }) => {
      if (!selectedProject || !selectedBuilding) return null;
      if (!dayQuery.data || !dayHydrated) return <p className="form-helper" role="status"><Loader2 className="spin" size={15} /> {text("Loading today…", "Vandaag laden…")}</p>;
      return (
      <DailyLogForm
        // A day that turns out to be saved already opens again with what was saved.
        key={`${selectedBuilding.id}:${focus ?? "day"}:${dailyCloseoutAnswers ? "saved" : "new"}`}
        focus={focus}
        todayFor={todayFor}
        openModule={openModule}
        buildings={selectedProject.buildings}
        defaultBuildingId={selectedBuilding.id}
        buildingName={buildingName}
        projectStartAnswers={projectStartAnswers}
        initialCloseout={dailyCloseoutAnswers}
        closeoutFor={(logBuildingId) => closeoutFromRow(dayQuery.data?.closeouts.find((row) => row.building_id === logBuildingId) ?? null)}
        locked={dayReportFixed(dayQuery.data?.report?.status)}
        attendanceTotal={projectAttendanceTotal}
        parties={dayQuery.data?.parties ?? []}
        busy={syncState === "saving"}
        draftKey={formDraftKey("daily-log", selectedProject.id, reportDate)}
        close={() => { returnToCheck.current = null; close(); }}
        openProjectStart={openProjectStartForAllBuildings}
        // The draft keeps the log while the crew is counted in its own register.
        openWorkforce={openWorkforce}
        save={async ({ buildingIds: logBuildingIds, answers, photos }) => {
          const targetBuildingIds = logBuildingIds.length ? logBuildingIds : [selectedBuilding.id];
          const primaryBuildingId = targetBuildingIds[0];
          let photosUnconfirmed = "";
          const saved = await runSynced(async () => {
            const report = dayQuery.data?.report ?? await createOrGetReport(supabase, selectedProject.id, reportDate);
            // The day log is the client's own daily record, so it writes the real
            // closeout instead of a loose note. Reports and Daily work stay in sync.
            // One day can cover several buildings; each one gets its own closeout. The crew
            // is not written here: the Workforce register owns it.
            for (const logBuildingId of targetBuildingIds) {
              await saveDailyCloseout(supabase, {
                report,
                projectId: selectedProject.id,
                buildingId: logBuildingId,
                // The quality and safety lines are the building's own, also when one log covers several.
                answers: { ...answers, ...closeoutFromToday(todayFor(logBuildingId)) },
                // Works ongoing is one text box: it must not overwrite what the same building's
                // closeout already says about everything else.
                // Works completed likewise writes only what was finished and the plan for tomorrow.
                onlyColumns: focus === "works_ongoing" ? ["day_summary", "work_ongoing"] : focus === "works_completed" ? ["work_performed", "tomorrow_plan", "photo_count", "attachments_confirmed"] : undefined,
              });
            }
            if (photos.length) {
              const reportId = String(report.id);
              const logBuildingName = selectedProject.buildings.find((building) => building.id === primaryBuildingId)?.name ?? buildingName;
              for (const photo of photos) {
                // A retry after a failed send must not file the same photo twice.
                if (queuedDailyLogPhotos.current.has(photo.id)) continue;
                const prepared = prepareEvidencePhoto(photo.file);
                await queueOfflineUpload({
                  projectId: selectedProject.id,
                  buildingId: primaryBuildingId,
                  reportId,
                  folderId: null,
                  folderName: text("Daily progress", "Dagvoortgang"),
                  kind: "photo",
                  sourcePhoto: photo.untouched ?? (photo.file !== photo.original ? photo.original : undefined),
                  file: prepared.blob,
                  fileName: prepared.fileName,
                  mimeType: prepared.mimeType,
                  // The words the supervisor gave the photo are what the report shows.
                  title: photoTitle(photo).slice(0, 120) || text("Field photo", "Veldfoto"),
                  description: photoUploadDescription(photo, "", language),
                  locationLabel: logBuildingName,
                  locationNodeId: photo.details.locationNodeId || null,
                  spec: photoSpecFromDetails(photo.details),
                  capturedAt: new Date(photo.file.lastModified || Date.now()).toISOString(),
                  originalSize: photo.original.size,
                  queuedSize: prepared.blob.size,
                  compressed: prepared.compressed,
                });
                queuedDailyLogPhotos.current.add(photo.id);
              }
              // The photos are safe in the device queue from here on. A send that does not go
              // through is reported, but it no longer turns a saved day into a failed save —
              // that is what made supervisors take the same photos again.
              if (navigator.onLine) {
                try {
                  await forceSyncOfflineUploads(supabase, selectedProject.id, {
                    paused: text("Day log saved. Connection lost before the photos were confirmed. They are still on this device. Open the connection status and tap Send now.", "Daglog opgeslagen. Verbinding verbroken vóór bevestiging van de foto's. Ze staan nog op dit apparaat. Open de verbindingsstatus en tik op Nu verzenden."),
                    failed: (pendingCount) => text(`Day log saved. ${pendingCount} photo upload(s) not confirmed. They are still on this device. Open the connection status and tap Send now.`, `Daglog opgeslagen. ${pendingCount} foto-upload(s) niet bevestigd. Ze staan nog op dit apparaat. Open de verbindingsstatus en tik op Nu verzenden.`),
                  });
                } catch (error) {
                  photosUnconfirmed = error instanceof Error ? error.message : "";
                }
              }
            }
            return true;
          }, focus
            ? text("Saved in today's day log.", "Opgeslagen in het daglog van vandaag.")
            : text("Day log saved. Next: check report.", "Daglog opgeslagen. Hierna: rapport controleren."));
          if (!saved) return false;
          queuedDailyLogPhotos.current.clear();
          if (photosUnconfirmed) setToast(photosUnconfirmed, "error");
          if (targetBuildingIds.includes(selectedBuilding.id)) setDailyCloseoutAnswers(answers);
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["project-day", selectedProject.id, reportDate] }),
            queryClient.invalidateQueries({ queryKey: ["project-operations", selectedProject.id] }),
          ]);
          const backToCheck = !focus && returnToCheck.current === "log";
          returnToCheck.current = null;
          close();
          if (backToCheck) setModal("report");
          return true;
        }}
      />
      );
    },
    renderWorkforce: ({ close }) => {
      if (!selectedProject || !selectedBuilding) return null;
      if (!dayQuery.data || !dayHydrated) return <p className="form-helper" role="status"><Loader2 className="spin" size={15} /> {text("Loading today…", "Vandaag laden…")}</p>;
      return (
      <WorkforceForm
        key={selectedBuilding.id}
        draftKey={formDraftKey("workforce", selectedProject.id, reportDate)}
        initialRows={attendance}
        rowsForBuilding={(nextBuildingId) => dayQuery.data
          ? attendanceRowsForBuilding(dayQuery.data, nextBuildingId, text("Unknown party", "Onbekende partij"), configuredShiftStart, configuredShiftEnd)
          : []}
        parties={dayQuery.data?.parties ?? []}
        disciplines={workforceDisciplines}
        defaultShiftStart={configuredShiftStart}
        defaultShiftEnd={configuredShiftEnd}
        buildings={selectedProject.buildings}
        defaultBuildingId={selectedBuilding.id}
        expectedWorkers={projectStartAnswers?.expectedWorkers ?? null}
        initialNote={attendanceNote}
        initialVisitors={attendanceVisitors}
        currentUserName={currentUserName}
        recordNumber={typeof dayQuery.data?.report?.workforce_number === "string" ? dayQuery.data.report.workforce_number : undefined}
        busy={syncState === "saving"}
        copyPreviousWorkday={async (workforceBuildingId) => {
          const previous = await loadPreviousWorkdayAttendance(supabase, selectedProject.id, reportDate, workforceBuildingId);
          if (!previous) return null;
          const partyName = new Map((dayQuery.data?.parties ?? []).map((party) => [party.id, party.name]));
          return {
            reportDate: previous.reportDate,
            rows: previous.rows.map((row) => ({
              partyId: row.partyId,
              party: partyName.get(row.partyId) ?? text("Unknown party", "Onbekende partij"),
              discipline: row.discipline,
              count: row.headcount,
              shiftStart: row.shiftStart,
              shiftEnd: row.shiftEnd,
              crew: row.crew,
              spec: row.spec,
            })),
          };
        }}
        close={close}
        save={async (perBuilding, note, signature) => {
          const total = perBuilding.reduce((sum, entry) => sum + entry.rows.reduce((rowSum, row) => rowSum + row.count, 0), 0);
          const saved = await runSynced(
            async () => {
              // Counting the crew is often the first thing done on site, before anyone
              // opened the day report. The report is started here rather than sending the
              // supervisor away to press a button somewhere else first.
              const report = dayQuery.data?.report ?? await createOrGetReport(supabase, selectedProject.id, reportDate);
              // One save covers every building that was filled in, so a day across two
              // buildings is not two trips through this screen.
              for (const entry of perBuilding) {
                await saveAttendance(supabase, {
                  report,
                  projectId: selectedProject.id,
                  buildingId: entry.buildingId,
                  // The explanation belongs to the day, so every line of it carries the same
                  // sentence: a report reader sees it whichever line they open.
                  rows: entry.rows.map((row) => ({
                    partyId: row.partyId,
                    discipline: row.discipline,
                    count: row.count,
                    shiftStart: row.shiftStart,
                    shiftEnd: row.shiftEnd,
                    crew: row.crew,
                    notes: note,
                    spec: row.spec,
                  })),
                  signature: signature ? { name: signature.name, signedAt: signature.signedAt, image: signature.image } : null,
                  removed: entry.removed,
                });
                if (entry.visitors.length) {
                  await saveAttendance(supabase, {
                    report,
                    projectId: selectedProject.id,
                    buildingId: entry.buildingId,
                    rows: entry.visitors.map((visitor) => ({
                      partyId: visitor.partyId,
                      // The visitor's own name distinguishes the line from the crew of the
                      // same organisation, which is counted rather than named.
                      discipline: visitor.visitorName.slice(0, 100),
                      visitorName: visitor.visitorName,
                      entryType: "visitor" as const,
                      count: visitor.count,
                      shiftStart: visitor.shiftStart,
                      shiftEnd: visitor.shiftEnd,
                    })),
                  });
                }
              }
            },
            text(`${total} ${total === 1 ? "person" : "people"} recorded for today.`, `${total} ${total === 1 ? "persoon" : "personen"} vastgelegd voor vandaag.`),
          );
          if (!saved) return false;
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["project-day", selectedProject.id, reportDate] }),
            queryClient.invalidateQueries({ queryKey: ["project-operations", selectedProject.id] }),
          ]);
          return true;
        }}
      />
      );
    },
  };

  // A contractor or client account works in its own portal, never in the supervisor workspace
  // (requirements 6 and 21). The database already limits every row to the user's organisation.
  const portalMode = portalModeFor(permissions) as "contractor" | "client" | null;
  if (portalMode && selectedProject) {
    return (
      <ProjectPermissionsProvider value={permissions}>
        <PortalApp
          client={supabase}
          focusShareId={focusRecordId}
          clearFocus={() => setFocusRecordId("")}
          mode={portalMode}
          projectId={selectedProject.id}
          projectName={selectedProject.name}
          projects={workspaceQuery.data.projects.map((project) => ({ id: project.id, name: project.name, code: project.code }))}
          buildings={selectedProject.buildings.map((building) => ({ id: building.id, name: building.name }))}
          userName={currentUserName}
          brand={<CompanyLogo />}
          onSwitchProject={(projectId) => {
            const project = workspaceQuery.data?.projects.find((item) => item.id === projectId);
            if (project) chooseProject(project);
          }}
          onSignOut={() => void requestSignOut()}
        />
        {signOutPrompt ? (
          <SignOutDialog
            unsent={signOutPrompt.unsent}
            busy={signingOut}
            close={() => setSignOutPrompt(null)}
            signOut={(discardUnsent) => void performSignOut({ discardUnsent })}
          />
        ) : null}
        {/* A link that is not this account's says so here too; the portal returns before the shared toast below. */}
        <Toast toast={toast} close={() => setToastState(null)} />
      </ProjectPermissionsProvider>
    );
  }

  return (
    <ProjectPermissionsProvider value={permissions}>
    <div className="app-shell">
      <input
        ref={quickCameraInputRef}
        className="visually-hidden"
        aria-hidden="true"
        tabIndex={-1}
        type="file"
        accept={photoAccept}
        capture="environment"
        onChange={(event) => {
          void receiveQuickCameraPhoto(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <a className="skip-link" href="#main-content">{text("Skip to the content", "Naar de inhoud")}</a>
      <aside className="sidebar" aria-label={text("Main navigation", "Hoofdnavigatie")}>
        <div className="brand">
          <CompanyLogo subtitle={text("Supervision", "Supervisie")} />
        </div>

        <button className="project-context-card" type="button" aria-haspopup="dialog" title={`${projectName} · ${buildingContextLabel} · ${selectedProject?.location ?? ""}`} onClick={() => setModal("switch_project")}>
          <span className="project-context-icon"><Building2 size={17} /></span>
          <span className="project-context-copy">
            <span className="sr-only">{text("Switch project: ", "Van project wisselen: ")}</span>
            <strong>{projectName}</strong>
            <small>{buildingContextLabel} · {selectedProject?.location}</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <nav className="side-nav">
          <span className="nav-label">{text("Workspace", "Werkruimte")}</span>
          {localizedNavigation.map((item) => {
            const Icon = item.icon;
            return (
              <Fragment key={item.id}>
                <button
                  className={`nav-button ${activeNav === item.id ? "active" : ""}`}
                  type="button"
                  onClick={() => void openFromMenu(item.id)}
                  aria-describedby={item.badge ? `nav-badge-${item.id}` : undefined}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  {item.label}
                  {item.badge ? <span className="nav-badge" aria-hidden="true">{item.badge}</span> : null}
                </button>
                {/* Outside the button so the button keeps its name; it is the button's description. */}
                {item.badge ? <span className="sr-only" id={`nav-badge-${item.id}`}>{text(`${item.badge} open follow-ups`, `${item.badge} open in Opvolging per formulier`)}</span> : null}
              </Fragment>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />
        {/* "Take photo" moved to the top bar (OPUS-F01): the sidebar holds the ten menus of Word section 2,
            the project and the account, and fits a 720 px high laptop screen. */}
        <button className="user-card" type="button" onClick={() => void requestSignOut()} title={text("Sign out", "Afmelden")}>
          <span className="avatar" aria-hidden="true">{initials(currentUserName)}</span>
          <span className="user-copy">
            <strong>{currentUserName}</strong>
            {/* The card signs out when tapped (OPUS-F25): it says so, instead of "CODECO user", which was also wrong for a client. */}
            <small>{text("Sign out", "Afmelden")}</small>
          </span>
          <LogOut size={16} color="#7893a1" />
        </button>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          {/* The header is the only project label a phone shows, so it is also the way
              out of this project: the sidebar that used to carry the switcher is hidden
              there, which left a supervisor with two projects stuck in the first one. */}
          <nav className="breadcrumb" aria-label={text("Project context", "Projectcontext")}>
            <button
              className="breadcrumb-step breadcrumb-project"
              type="button"
              aria-haspopup="dialog"
              onClick={() => setModal("switch_project")}
            >
              <span className="sr-only">{text("Switch project. Open project: ", "Van project wisselen. Geopend project: ")}</span>
              <span className="breadcrumb-root">{text("My projects", "Mijn projecten")}</span>
              <ChevronRight className="breadcrumb-arrow" size={13} />
              <span className="breadcrumb-name">{projectName}</span>
              <ChevronDown className="breadcrumb-caret" size={13} />
            </button>
            <ChevronRight className="breadcrumb-divider" size={13} />
            <button
              className="breadcrumb-step breadcrumb-building"
              type="button"
              aria-label={text(`Manage buildings. ${buildingCount} building(s) in this project.`, `Gebouwen beheren. ${buildingCount} gebouw(en) in dit project.`)}
              onClick={() => setModal("manage_buildings")}
            >
              <strong>{buildingContextLabel}</strong>
            </button>
          </nav>
          <div className="top-actions">
            {canRecord ? (
              <button className={`quick-add-side ui-button ui-button--md${activeNav === "vandaag" ? " ui-button--primary" : " ui-button--secondary has-page-primary"}`} type="button" onClick={openQuickAdd}>
                <Camera size={17} strokeWidth={2.2} aria-hidden="true" />
                <span>{text("Take photo", "Foto maken")}</span>
              </button>
            ) : null}
            <FieldGuide
              autoOpen={permissions.known && !portalModeFor(permissions)}
              canManage={canManageMembers}
              onOpenDestination={(destination) => {
                if (destination === "today") { navigate("vandaag"); return; }
                if (destination === "reports") { navigate("rapporten"); return; }
                if (destination === "photo") { openQuickAdd(); return; }
                openWorkspaceModule(destination === "inspection" ? "inspections" : "findings");
              }}
              onNavigateGuide={(target) => {
                // Guide steps only navigate. A form tile is opened, never submitted.
                navigate(target.area as NavKey);
                if (!target.tile) return;
                let tries = 0;
                const openTile = () => {
                  const tile = document.querySelector<HTMLElement>(`[data-workspace-destination='${target.tile}']`);
                  if (tile) { tile.click(); return; }
                  if (++tries < 20) window.setTimeout(openTile, 150);
                };
                window.setTimeout(openTile, 150);
              }}
            />
            <LiveWeatherChip location={selectedProject?.location ?? ""} />
            <LanguageSwitcher compact />
            {/* The connection chip is the way into the offline copy: it is where a
                supervisor already looks when the connection is the question. */}
            <button className={`storage-state ${!isOnline ? "offline" : waitingOnline ? "waiting" : syncState}`} type="button" title={storageStatus} onClick={() => setModal("offline")} aria-label={`${storageStatus}. ${text("Offline availability", "Offline beschikbaarheid")}`}>{syncState === "error" || !isOnline || waitingOnline || waitingQuery.isError ? <AlertTriangle size={14} /> : waitingUnknown ? <Loader2 className="spin" size={14} /> : <CheckCircle2 size={14} />} <span>{storageStatus}</span></button>
            <button className={`icon-button management-button ${activeNav === "meer" ? "active" : ""}`} type="button" aria-label={text("Open management and settings", "Open beheer en instellingen")} title={text("Management and settings", "Beheer en instellingen")} onClick={() => navigate("meer")}><Settings size={17} /></button>
            <button className="icon-button" type="button" aria-label={`${text("Notifications", "Meldingen")}${unreadNotificationCount ? `, ${unreadNotificationCount} ${text("unread", "ongelezen")}` : ""}`} onClick={() => setModal("notifications")}>
              <Bell size={17} />
              {unreadNotificationCount ? <span className="notification-dot" /> : null}
            </button>
          </div>
        </header>

        {/* On a phone and tablet the chip in the header has no words. */}
        {!isOnline || waitingOnline ? (
          <button className={`connection-strip${isOnline ? " is-online" : ""}`} type="button" onClick={() => setModal("offline")}>
            <AlertTriangle size={16} aria-hidden="true" /> <span>{storageStatus}</span> <ChevronRight size={16} aria-hidden="true" />
          </button>
        ) : null}

        {/* Keyed on the project: a module that switches to another project starts over
            instead of carrying the previous project's selection, filters and drafts. */}
        <main id="main-content" tabIndex={-1} className={`main-content${unsavedPhotos ? " has-resume-bar" : ""}`} key={selectedProject?.id ?? "no-project"}>
          {activeNav === "contractorportal" || activeNav === "clientportal" ? (
            <ViewAsPortal
              preview
              key={`${activeNav}:${selectedProject!.id}`}
              client={supabase!}
              focusShareId=""
              clearFocus={() => undefined}
              mode={activeNav === "contractorportal" ? "contractor" : "client"}
              projectId={selectedProject!.id}
              projectName={projectName}
              projects={[]}
              buildings={selectedProject?.buildings.map((building) => ({ id: building.id, name: building.name })) ?? []}
              userName={currentUserName}
              brand={null}
              onSwitchProject={() => undefined}
              onClose={() => navigate("vandaag")}
            />
          ) : activeNav === "vandaag" ? (
            <ClientDashboard
              entries={entries ?? []}
              entriesState={entries ? "ready" : projectRecordsQuery.isError || dayQuery.isError ? "failed" : "loading"}
              retryEntries={() => { if (dayQuery.isError) void dayQuery.refetch(); void projectRecordsQuery.refetch(); }}
              actions={dayActions}
              actionsLoaded={dayQuery.isSuccess || Boolean(dayQuery.data)}
              recentPhotos={recentPhotosQuery.data ?? []}
              client={supabase as SupabaseClient | null}
              projectName={projectName}
              projectLocation={selectedProject?.location ?? "Paramaribo, Suriname"}
              buildingName={buildingName}
              buildingCount={selectedProject?.buildings.length ?? 0}
              weather={projectStartAnswers ? { temperatureC: projectStartAnswers.temperatureC, weatherCondition: projectStartAnswers.weatherCondition } : null}
              organizationId={activeOrganizationId!}
              projectId={selectedProject!.id}
              reportId={dayQuery.data?.report?.id ? String(dayQuery.data.report.id) : null}
              // The Workspace's own list; until those records are in, the project configuration has the same one.
              modules={projectRecords?.settings?.modules ?? projectConfigurationQuery.data?.modules ?? {}}
              openActions={() => { navigate("acties"); setActionCenterView("all"); }}
              openAction={openProjectAction}
              openWorkspace={() => navigate("project")}
              openTasks={navAllowed("acties") ? () => { navigate("acties"); setActionCenterView("mine"); } : undefined}
              takePhoto={openQuickAdd}
              reportProblem={() => openWorkspaceModule("findings")}
              openWorkforce={() => openWorkspaceModule("workforce")}
              openReports={navAllowed("rapporten") ? () => navigate("rapporten") : undefined}
              openDailyQuestions={() => selectedBuilding && openDayLog()}
              openProjectStart={() => selectedBuilding && openProjectStartForAllBuildings()}
              openReportCheck={() => setModal("report")}
              // Unknown until the day has loaded, so a started day never offers Start for a moment.
              dayStarted={Boolean(projectStartAnswers) || Boolean(dayQuery.data?.startChecks.some((row) => row.building_id === selectedBuilding?.id)) || (dayQuery.isLoading ? null : false)}
              // A record found from the overview opens in its own module, on that record —
              // the same route the action centre already uses to point at one.
              openRecord={(tab, recordId) => {
                openModuleRecords(tab);
                setFocusRecordId(recordId);
              }}
              attention={<OverviewPanels part="attention" {...overviewPanelProps} />}
              charts={<><OverviewPanels part="charts" {...overviewPanelProps} /><OverviewPanels part="status" {...overviewPanelProps} /></>}
            />
          ) : (
            <OperationalWorkspace
              mode={activeNav === "acties" ? "actions" : activeNav === "verify" ? "verify" : activeNav === "records" ? "records" : activeNav === "project" || activeNav === "projectdocs" || activeNav === "punchlist" ? "project" : activeNav === "rapporten" ? "reports" : "admin"}
              client={supabase}
              organizationId={activeOrganizationId!}
              projectId={selectedProject!.id}
              projectName={projectName}
              projectCode={selectedProject!.code}
              projectLocation={selectedProject?.location ?? ""}
              buildingId={selectedBuilding!.id}
              buildingName={buildingName}
              buildings={selectedProject?.buildings ?? []}
              reportId={dayQuery.data?.report?.id ? String(dayQuery.data.report.id) : null}
              reportNumber={reportNumber}
              reportStatus={String(dayQuery.data?.report?.status ?? "draft")}
              projectStartAnswers={projectStartAnswers}
              currentUserName={currentUserName}
              currentUserId={session.user.id}
              companyEmployees={companyEmployees}
              parties={dayQuery.data?.parties ?? []}
              canManageOrganization={canManageMembers}
              openUserAdmin={() => setModal("user_admin")}
              openBuildings={() => setModal("manage_buildings")}
              initialProjectTab={initialProjectTab}
              initialRecordPreset={projectTabPreset}
              onRecordPresetConsumed={() => setProjectTabPreset(undefined)}
              onProjectTabChange={(tab) => { setOpenAsList(false); setInitialProjectTab(tab); setFromRecords(false); }}
              externalSubmissionIntent={externalSubmissionIntent}
              actionCenterView={actionCenterView}
              openAsList={openAsList}
              focusRecordId={focusRecordId}
              clearFocusedRecord={() => setFocusRecordId("")}
              initialCameraFiles={pendingQuickPhotos}
              onInitialCameraFilesConsumed={() => setPendingQuickPhotos([])}
              dailyForms={dailyForms}
              projectActions={dayActions}
              openProjectAction={openProjectAction}
              createProjectAction={() => { setActionSource(null); setModal("action_create"); }}
              openShareRecord={(recordType, recordId) => applyScreen(notificationRecordScreen(selectedProject!.id, recordType === "document" ? "project_document" : recordType, recordId))}
              createShareAction={(share, message) => {
                setActionSource({ shareId: share.id, key: `share-action:${share.id}:${crypto.randomUUID()}`, title: share.title, description: message, recordType: share.record_type, recordId: share.record_id });
                setModal("action_create");
              }}
              workspaceSearch={workspaceSearch}
              keepWorkspaceSearch={setWorkspaceSearch}
              recordsView={recordsView}
              keepRecordsView={setRecordsView}
              backToRecords={fromRecords ? () => {
                const view = recordsView;
                navigate("records");
                setRecordsView(view);
              } : undefined}
              openProjectArea={(tab, recordId) => {
                // A day report is read on the Reports screen, on that day.
                if (tab === "reports") {
                  if (!navAllowed("rapporten")) {
                    setToast(text("Your role has no access to that screen.", "Je rol heeft geen toegang tot dat scherm."));
                    return;
                  }
                  navigate("rapporten");
                  setFocusRecordId(recordId ?? "");
                  return;
                }
                const cameFromRecords = activeNav === "records";
                // "submissions" is Management deliberately unlocking the contractor
                // document types; every other destination is a normal workspace module.
                openWorkspaceModule(tab === "submissions" ? "registers" : tab);
                // Both of these are cleared by navigate, so they are set after it.
                setExternalSubmissionIntent(tab === "submissions");
                setFromRecords(cameFromRecords);
                // The action centre points at a record, so the module opens on that record
                // instead of on the list it stands in.
                setFocusRecordId(recordId ?? "");
              }}
              openActionCenter={(view = "work") => { navigate("acties"); setActionCenterView(view); }}
              openRapidVerify={(checkId) => {
                navigate("verify");
                if (checkId) setVerifyPlace({ section: "compliance", search: "", openedId: checkId });
              }}
              actionsPlace={actionsPlace}
              keepActionsPlace={setActionsPlace}
              verifyPlace={verifyPlace}
              keepVerifyPlace={setVerifyPlace}
              noteUnsavedSettings={noteSettingsUnsaved}
              openManagement={() => navigate("meer")}
              openReportCheck={() => setModal("report")}
            />
          )}
        </main>
      </div>

      <nav className={`mobile-bottom-nav${canRecord ? "" : " four"}`} aria-label={text("Mobile main navigation", "Mobiele hoofdnavigatie")}>
        {localizedNavigation.filter((item) => item.id === "vandaag" || item.id === "project").map((item) => {
          const Icon = item.icon;
          return (
            <button className={`mobile-nav-button ${activeNav === item.id ? "active" : ""}`} type="button" onClick={() => void openFromMenu(item.id)} key={item.id}>
              <Icon size={20} />
              {item.label}
            </button>
          );
        })}
        {canRecord ? (
          <button className={`mobile-nav-button quick${activeNav === "vandaag" ? "" : " has-page-primary"}`} type="button" onClick={openQuickAdd} aria-label={text("Photo (quick add)", "Foto (snel toevoegen)")}>
            <span className="mobile-plus"><Camera size={23} /></span>
            {text("Photo", "Foto")}
          </button>
        ) : null}
        {localizedNavigation.filter((item) => item.id === "acties").map((item) => {
          const Icon = item.icon;
          // The follow-up count of the sidebar, also on a phone or tablet.
          return (
            <Fragment key={item.id}>
              <button className={`mobile-nav-button ${activeNav === item.id ? "active" : ""}`} type="button" onClick={() => void openFromMenu(item.id)} aria-describedby={item.badge ? `mobile-nav-badge-${item.id}` : undefined}>
                <Icon size={20} />
                {item.label}
                {item.badge ? <span className="nav-badge" aria-hidden="true">{item.badge}</span> : null}
              </button>
              {item.badge ? <span className="sr-only" id={`mobile-nav-badge-${item.id}`}>{text(`${item.badge} open follow-ups`, `${item.badge} open in Opvolging per formulier`)}</span> : null}
            </Fragment>
          );
        })}
        <button
          className={`mobile-nav-button ${["projectdocs", "records", "punchlist", "verify", "rapporten", "contractorportal", "clientportal", "meer"].includes(activeNav) ? "active" : ""}`}
          type="button"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-module-menu"
          onClick={() => setMobileMenuOpen((open) => !open)}
        >
          <Menu size={20} />
          {text("More", "Meer")}
        </button>
      </nav>

      {mobileMenuOpen ? (
        <div className="mobile-module-sheet-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setMobileMenuOpen(false)}>
          <section className="mobile-module-sheet" id="mobile-module-menu" role="dialog" aria-modal="true" aria-labelledby="mobile-module-title">
            <header>
              <div>
                <span>{projectName}</span>
                <h2 id="mobile-module-title">{text("All project modules", "Alle projectmodules")}</h2>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label={text("Close", "Sluiten")}><X size={19} /></button>
            </header>
            <div className="mobile-module-grid">
              <button
                className="mobile-module-switch"
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setModal("switch_project");
                }}
              >
                <span><LayoutDashboard size={19} /></span>
                <span>
                  <strong>{text("Switch project", "Van project wisselen")}</strong>
                  <small>
                    {projectCount} {projectCount === 1 ? text("project", "project") : text("projects", "projecten")}
                  </small>
                </span>
                <ChevronRight size={17} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setModal("manage_buildings");
                }}
              >
                <span><Building2 size={19} /></span>
                <span>
                  <strong>{text("Buildings", "Gebouwen")}</strong>
                  <small>
                    {text(`${selectedProject?.buildings.length ?? 0} in this project`, `${selectedProject?.buildings.length ?? 0} in dit project`)}
                  </small>
                </span>
                <ChevronRight size={17} />
              </button>
              {localizedNavigation.filter((item) => ["projectdocs", "records", "punchlist", "verify", "rapporten", "contractorportal", "clientportal", "meer"].includes(item.id)).map((item) => {
                const Icon = item.icon;
                return (
                  <button className={activeNav === item.id ? "active" : ""} type="button" onClick={() => void openFromMenu(item.id)} key={item.id}>
                    <span><Icon size={19} /></span>
                    <span><strong>{item.label}</strong></span>
                    <ChevronRight size={17} />
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setModal("offline");
                }}
              >
                <span><CloudUpload size={19} /></span>
                <span><strong>{text("Not sent and offline", "Niet verstuurd en offline")}</strong>{waitingOnDevice ? <small>{waitingWords}</small> : null}</span>
                <ChevronRight size={17} />
              </button>
              <div className="mobile-module-language"><LanguageSwitcher /></div>
              {/* On a phone the sidebar with the account card is hidden; signing out has
                  to stay reachable on a shared field device. */}
              <button
                className="mobile-module-sign-out"
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void requestSignOut();
                }}
              >
                <span><LogOut size={19} /></span>
                <span><strong>{text("Sign out", "Afmelden")}</strong><small>{currentUserName}</small></span>
                <ChevronRight size={17} />
              </button>
            </div>
          </section>
        </div>
      ) : null}

      {modal === "action_create" && selectedProject && selectedBuilding ? (
        <ActionCreateModal
          key={actionSource?.key ?? "new"}
          source={actionSource}
          projectId={selectedProject.id}
          currentUserId={session.user.id}
          parties={dayQuery.data?.parties ?? []}
          employees={companyEmployees}
          projectName={projectName}
          buildingName={buildingName}
          buildings={selectedProject.buildings}
          defaultBuildingId={selectedBuilding.id}
          locationNodes={projectLocationsQuery.data ?? []}
          requiredLocationDepth={projectConfigurationQuery.data?.required_location_depth ?? "building"}
          close={() => setModal(null)}
          save={async (answers, actionBuildingId, locationNodeId) => {
            const targetBuildingIds = actionBuildingId === ALL_BUILDINGS
              ? selectedProject.buildings.map((building) => building.id)
              : [actionBuildingId];
            // The link to the source needs the server, so this action does not wait on the device.
            let linked = true;
            const saveFollowUp = async (buildingId: string) => {
              const idempotencyKey = `${actionSource!.key}:${buildingId}`;
              const location = actionBuildingId === ALL_BUILDINGS ? undefined : locationNodeId;
              const action = await createProjectAction(supabase, { projectId: selectedProject.id, buildingId, locationNodeId: location, ...answers, idempotencyKey });
              const sourceType = ({ finding: "finding", hse: "hse", register_entry: "registration" } as const)[actionSource!.recordType as "finding" | "hse" | "register_entry"];
              if (!sourceType) return action;
              try {
                // Finds the action just made by its key and links it. It takes no priority or location: the first call
                // gives the contractor's portal the right priority, and the location this one clears is put back.
                await createRecordFollowUpAction(supabase, { projectId: selectedProject.id, sourceType, sourceId: actionSource!.recordId, buildingId, ownerPartyId: answers.ownerPartyId, title: answers.title, description: answers.description, dueDate: "", idempotencyKey });
                if (location) {
                  const placed = await supabase.from("actions").update({ location_node_id: location }).eq("id", action.id);
                  if (placed.error) throw placed.error;
                }
              } catch {
                linked = false;
              }
              return action;
            };
            const saved = actionSource ? await runSynced(
              () => Promise.all(targetBuildingIds.map(saveFollowUp)),
              text("Action created.", "Actie aangemaakt."),
            ) : await runSynced(
              () => Promise.all(targetBuildingIds.map((buildingId) => {
                const input = {
                  projectId: selectedProject.id,
                  buildingId,
                  locationNodeId: actionBuildingId === ALL_BUILDINGS ? undefined : locationNodeId,
                  ...answers,
                };
                return saveRecordOnlineOrQueue({
                  kind: "action",
                  projectId: selectedProject.id,
                  input,
                  preview: {
                    title: answers.title,
                    description: answers.description,
                    buildingId,
                    locationNodeId: actionBuildingId === ALL_BUILDINGS ? null : locationNodeId || null,
                    severity: "medium",
                    priority: answers.priority,
                    dueAt: answers.dueAt || null,
                    recordType: "action",
                  },
                  send: (idempotencyKey) => createProjectAction(supabase, { ...input, idempotencyKey }),
                });
              })),
              text("Action created.", "Actie aangemaakt."),
              { offlineCapable: true },
            );
            if (!saved) return false;
            if (!linked) setToast(text("Action created, but the link to its source or its location was not saved. Check the action.", "Actie aangemaakt, maar de koppeling met de bron of de locatie is niet opgeslagen. Controleer de actie."), "error");
            setModal(null);
            navigate("acties");
            // The form drops its draft on this answer; the new list may arrive after it.
            void queryClient.invalidateQueries({ queryKey: ["project-day", selectedProject.id, reportDate] });
            return true;
          }}
        />
      ) : null}
      {signOutPrompt ? (
        <SignOutDialog
          unsent={signOutPrompt.unsent}
          busy={signingOut}
          close={() => setSignOutPrompt(null)}
          signOut={(discardUnsent) => void performSignOut({ discardUnsent })}
        />
      ) : null}
      {modal === "offline" && supabase && session ? (
        <OfflineManagerModal
          client={supabase}
          userId={session.user.id}
          projectId={selectedProject?.id ?? ""}
          projects={availableProjects}
          isOnline={isOnline}
          close={() => setModal(null)}
        />
      ) : null}
      {actionDetail ? (
        <ActionDetailModal
          action={actionDetail}
          canMove={permissions.can("actions.manage") || actionDetail.owner_user_id === session.user.id}
          canVerify={permissions.can("actions.manage")}
          loadUpdates={() => loadActionUpdates(supabase, actionDetail.id)}
          partyName={actionOwner || text("Not assigned", "Niet toegewezen")}
          locationNodes={projectLocationsQuery.data ?? []}
          updates={(dayQuery.data?.actionUpdates ?? []).filter((update) => update.action_id === actionDetail.id)}
          portalPanel={selectedProject ? (
            <>
              <ActionCategoryField client={supabase} actionId={actionDetail.id} value={actionDetail.action_category} changed={() => void queryClient.invalidateQueries({ queryKey: ["project-day", selectedProject.id, reportDate] })} />
              <RecordVerifications client={supabase} projectId={selectedProject.id} recordType="action" recordId={actionDetail.id} />
              <PortalSharePanel client={supabase} projectId={selectedProject.id} recordType="action" recordId={actionDetail.id} recordTitle={actionDetail.title} parties={dayQuery.data?.parties ?? []} />
            </>
          ) : null}
          close={() => {
            setSelectedAction(null);
            setFocusRecordId("");
            setModal(null);
          }}
          transition={async (nextStatus, note) => {
            const saved = await runSynced(
              () => transitionProjectAction(supabase, { actionId: actionDetail.id, nextStatus, note }),
              text(`Action updated to ${actionStatusLabelsEnglish[nextStatus].toLowerCase()}.`, `Actie bijgewerkt naar ${actionStatusLabels[nextStatus].toLowerCase()}.`),
            );
            if (!saved) return false;
            if (modal === "action_detail") setSelectedAction(saved);
            else queryClient.setQueryData(["notification-action", notificationProjectId, focusRecordId, notificationUserId], saved);
            await queryClient.invalidateQueries({ queryKey: ["project-day", selectedProject?.id, reportDate] });
            return true;
          }}
        />
      ) : null}
      {modal === "report" ? (
        <ReportModal
          close={() => setModal(null)}
          entries={entries}
          attendanceTotal={projectAttendanceTotal}
          criticalFindings={selectedProject?.openCriticalFindings}
          reportNumber={reportNumber}
          reportStatus={String(dayQuery.data?.report?.status ?? "draft")}
          dailyCloseoutAnswers={dailyCloseoutAnswers}
          buildings={selectedProject?.buildings ?? []}
          startChecks={dayQuery.data?.startChecks ?? []}
          closeouts={dayQuery.data?.closeouts ?? []}
          currentBuildingName={buildingName}
          openDayLog={() => { openDayLog(); returnToCheck.current = "log"; }}
          openProjectStart={() => { openProjectStartForAllBuildings(); returnToCheck.current = "start"; }}
          onDownload={async () => {
            const snapshot = await buildDraftReportSnapshot().catch((caught) => { setToast(userFacingError(caught, text), "error"); return null; });
            if (!snapshot) return;
            const { downloadDailyReportPdf } = await import("@/lib/reports/daily-report-pdf");
            await downloadDailyReportPdf(snapshot);
            setToast(text("Draft PDF generated.", "Concept-PDF gemaakt."));
          }}
          onDownloadDocx={async () => {
            const snapshot = await buildDraftReportSnapshot().catch((caught) => { setToast(userFacingError(caught, text), "error"); return null; });
            if (!snapshot) return;
            const { downloadDailyReportDocx } = await import("@/lib/reports/daily-report-docx");
            await downloadDailyReportDocx(snapshot);
            setToast(text("Draft Word document generated.", "Concept-Word gemaakt."));
          }}
          onSubmit={async () => {
            const reportId = dayQuery.data?.report?.id;
            if (!reportId) {
              setToast(text("Start the day report before submitting it.", "Start eerst het dagrapport voordat je het indient."), "error");
              return;
            }
            const saved = await runSynced(
              () => submitReportForReview(supabase, String(reportId)),
              text("The day report has been submitted for review.", "Het dagrapport is ter beoordeling ingediend."),
            );
            if (!saved) return;
            setModal(null);
            await queryClient.invalidateQueries({ queryKey: ["project-day", selectedProject?.id, reportDate] });
          }}
        />
      ) : null}
      {modal === "project_start" && selectedProject && (contextBuilding || contextIsAllBuildings) ? (
        <ProjectStartForm
          project={selectedProject}
          buildingId={contextIsAllBuildings ? ALL_BUILDINGS : contextBuilding!.id}
          buildingName={contextIsAllBuildings ? text("All buildings", "Alle gebouwen") : contextBuilding!.name}
          buildings={selectedProject.buildings}
          onChangeBuilding={setContextBuildingId}
          defaultShiftStart={configuredShiftStart}
          defaultShiftEnd={configuredShiftEnd}
          close={() => { setModal(null); setContextBuildingId(null); if (returnToCheck.current === "start") returnToCheck.current = null; }}
          answersFor={projectStartFor}
          targetNames={contextIsAllBuildings && allStartTargets.length < selectedProject.buildings.length ? allStartTargets.map((building) => building.name) : []}
          save={async (answers) => {
            const targetBuildings = contextIsAllBuildings ? allStartTargets : [contextBuilding!];
            if (await startProject(targetBuildings, answers)) setContextBuildingId(null);
          }}
        />
      ) : null}
      {modal === "user_admin" && activeOrganizationId ? (
        <UserAdminModal
          close={() => setModal(null)}
          client={supabase}
          currentProjectId={selectedProject?.id ?? ""}
          organizationId={activeOrganizationId}
          projects={workspaceQuery.data.projects.filter((project) => project.organizationId === activeOrganizationId)}
          access={internalAccess}
          loading={internalAccessQuery.isLoading}
          loadError={internalAccessQuery.error ? userFacingError(internalAccessQuery.error, text, text("The accounts could not be loaded.", "De accounts konden niet worden geladen.")) : ""}
          reload={() => void internalAccessQuery.refetch()}
          currentUserId={session.user.id}
          invite={(answers) => saveAccess(
            () => inviteInternalUser(supabase, answers),
            text(`Invitation sent to ${answers.email}.`, `De uitnodiging is verzonden naar ${answers.email}.`),
          )}
          addToProject={(member, projectId, roleCode, successMessage) => saveAccess(
            () => addMemberToProject(supabase, { organizationId: activeOrganizationId, userId: member.userId, displayName: member.displayName || member.email, projectId, roleCode }),
            successMessage,
          )}
          changeStatus={(userId, nextStatus, reason) => saveAccess(
            () => setInternalUserAccessStatus(supabase, activeOrganizationId, userId, nextStatus, reason),
            nextStatus === "active" ? text("Internal access reactivated.", "Interne toegang opnieuw geactiveerd.") : nextStatus === "suspended" ? text("Internal access suspended.", "Interne toegang tijdelijk opgeschort.") : text("Internal access permanently revoked.", "Interne toegang definitief ingetrokken."),
          )}
          changeProjectRole={(userId, projectId, roleCode, reason) => saveAccess(
            () => setUserProjectRole(supabase, { organizationId: activeOrganizationId, userId, projectId, roleCode, reason }),
            text("Rights changed.", "Rechten gewijzigd."),
          )}
        />
      ) : null}

      {modal === "manage_buildings" && selectedProject ? (
        <ManageBuildingsModal
          buildings={selectedProject.buildings}
          close={() => setModal(null)}
          canAddBuilding={permissions.can("project.configure")}
          addBuilding={addBuilding}
          floors={(projectLocationsQuery.data ?? []).filter((node) => node.node_type === "floor")}
          addFloors={addFloors}
        />
      ) : null}

      {modal === "switch_project" ? (
        <ProjectSwitcherModal
          projects={availableProjects}
          activeProjectId={selectedProject?.id ?? ""}
          close={() => setModal(null)}
          chooseProject={chooseProject}
          openProjectOverview={() => {
            setModal(null);
            setMobileMenuOpen(false);
            setWorkspaceStage("projects");
          }}
        />
      ) : null}

      {modal === "notifications" ? (
        <NotificationsModal
          client={supabase}
          projectId={selectedProject?.id ?? ""}
          unread={unreadNotificationCount}
          notifications={notificationQuery.data ?? []}
          loading={notificationQuery.isLoading}
          failed={notificationQuery.isError && !notificationQuery.data}
          retry={() => void notificationQuery.refetch()}
          close={() => setModal(null)}
          openSource={openNotificationRecord}
          markRead={(notificationId) => markNotificationRead(supabase, notificationId)
            .then(() => queryClient.invalidateQueries({ queryKey: ["project-notifications", selectedProject?.id] }))
            .catch((error) => setToast(userFacingError(error, text, text("The notification could not be marked as read.", "De melding kon niet als gelezen worden gemarkeerd.")), "error"))}
          markAllRead={async () => {
            // The database limits this to the notifications of this account.
            const result = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("project_id", selectedProject!.id).is("read_at", null);
            if (result.error) throw result.error;
            await queryClient.invalidateQueries({ queryKey: ["project-notifications", selectedProject?.id] });
          }}
        />
      ) : null}

      {unsavedPhotos && selectedProject ? (
        <div className="entry-resume-bar" role="status">
          <span><strong>{unsavedPhotos.count === 1 ? text("A photo you took is not saved yet", "Een gemaakte foto is nog niet opgeslagen") : text(`${unsavedPhotos.count} photos you took are not saved yet`, `${unsavedPhotos.count} gemaakte foto's zijn nog niet opgeslagen`)}</strong></span>
          <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={() => {
            // The library puts its own pending photos back; the photo screen is handed its one.
            if (unsavedPhotos.tab === "visual") setPendingQuickPhotos(unsavedPhotos.files);
            openWorkspaceModule(unsavedPhotos.tab);
            setUnsavedPhotos(null);
            setModal(null);
          }}><ArrowLeft size={14} /> {unsavedPhotos.count === 1 ? text("Back to the photo", "Terug naar de foto") : text("Back to the photos", "Terug naar de foto's")}</button>
          <button className="entry-resume-dismiss" type="button" onClick={() => setUnsavedPhotos(null)} aria-label={text("Hide", "Verbergen")}><X size={14} /></button>
        </div>
      ) : null}
      <div className="sr-only" role="status" aria-live="polite">{connectivityNote}</div>
      <Toast toast={toast} close={() => setToastState(null)} />
    </div>
    </ProjectPermissionsProvider>
  );
}

type ToastMessage = { message: string; tone: "success" | "error" };

function Toast({ toast, close }: { toast: ToastMessage | null; close: () => void }) {
  const { text } = useLanguage();
  if (!toast) return null;
  const failed = toast.tone === "error";
  return (
    <div className={`toast${failed ? " error" : ""}`} role={failed ? "alert" : "status"} aria-live={failed ? "assertive" : "polite"}>
      {failed ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />} {toast.message}
      {failed ? <button className="toast-dismiss" type="button" onClick={close} aria-label={text("Close message", "Melding sluiten")}><X size={16} /></button> : null}
    </div>
  );
}

function AppStateScreen({
  title,
  copy,
  loading = false,
  action,
  back,
  signOut,
  steps,
}: {
  title: string;
  copy: string;
  loading?: boolean;
  action?: () => void;
  /** To the project list, so one project that does not open does not close the others. */
  back?: () => void;
  /** Unsent work stays with the account. */
  signOut?: () => void;
  /** What the app is busy with, so the wait shows progress instead of an empty screen. */
  steps?: string[];
}) {
  const { text } = useLanguage();
  return (
    <div className={`access-shell ${loading ? "loading-shell" : ""}`}>
      <section className={`access-card state-card ${loading ? "loading-card" : ""}`}>
        <div className="setup-top"><div className="access-brand"><CompanyLogo subtitle={text("Construction supervision", "Bouwsupervisie")} /></div><LanguageSwitcher /></div>
        <div className="state-body">
          <span className="state-icon">{loading ? <Loader2 className="spin" size={26} /> : <AlertTriangle size={26} />}</span>
          <h1>{title}</h1>
          <p>{copy}</p>
          {loading ? <span className="state-progress" role="progressbar" aria-label={title} aria-busy="true"><span /></span> : null}
          {loading && steps?.length ? (
            <ul className="state-steps">
              {steps.map((step, index) => (
                <li className={index === 0 ? "done" : ""} key={step}>
                  {index === 0 ? <Check size={13} /> : <Loader2 className="spin" size={13} />}
                  {step}
                </li>
              ))}
            </ul>
          ) : null}
          {/* A silhouette of the workspace that is coming, so the wait reads as loading
              rather than as an app that opened on a blank page. */}
          {loading ? (
            <div className="state-skeleton" aria-hidden="true">
              <span className="skeleton-line wide" />
              <span className="skeleton-line" />
              <div className="skeleton-tiles"><span /><span /><span /></div>
            </div>
          ) : null}
          {action || signOut ? <div className="system-actions">
            {action ? <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={action}><RefreshCw size={15} aria-hidden="true" /> {text("Try again", "Opnieuw proberen")}</button> : null}
            {back ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={back}><ArrowLeft size={15} aria-hidden="true" /> {text("Back to projects", "Terug naar projecten")}</button> : null}
            {signOut ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={signOut}><LogOut size={14} aria-hidden="true" /> {text("Sign out", "Afmelden")}</button> : null}
          </div> : null}
        </div>
      </section>
    </div>
  );
}

/**
 * The address as it was when the page loaded. The auth client removes the #error=… part of a used
 * recovery link while it starts, so the screen reads it from here.
 */
const addressHashAtLoad = typeof window !== "undefined" ? window.location.hash : "";

/** A password with a button that shows what is typed; the button is not part of the name of the field. */
function PasswordField({ label, error, errorId, ...input }: { label: string; error?: string; errorId: string } & React.ComponentProps<"input">) {
  const { text } = useLanguage();
  const labelId = useId();
  const [shown, setShown] = useState(false);
  return (
    <label className="form-field">
      <span id={labelId}>{label}</span>
      <span className="password-input">
        <input {...input} type={shown ? "text" : "password"} aria-labelledby={labelId} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} />
        <button type="button" aria-pressed={shown} aria-label={text("Show what I type", "Toon wat ik typ")} title={text("Show what I type", "Toon wat ik typ")} onClick={() => setShown(!shown)}>{shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button>
      </span>
      {error ? <small className="field-error" id={errorId} role="alert">{error}</small> : null}
    </label>
  );
}

/** The way of signing in that worked last on this device. The way only, not the name: phones are shared. */
const signInMethodKey = "codeco-sign-in-method";
function rememberSignInMethod(method: "email" | "pin") {
  try { window.localStorage.setItem(signInMethodKey, method); } catch { /* storage is optional */ }
}

function AuthScreen({ client }: { client: SupabaseClient }) {
  const { language, text } = useLanguage();
  const localizedAuthSchema = useMemo(() => createAuthSchema(language), [language]);
  const [busy, setBusy] = useState(false);
  // A recovery link that was used or has expired comes back as #error_code=otp_expired; say so,
  // and the "Forgot your password?" button below asks for a new one.
  const [error, setError] = useState(() => /error_code=otp_expired|error=access_denied/.test(addressHashAtLoad)
    ? text("This link has expired or was already used. Fill in your email address and press “Forgot your password?”. You then get a new link.", "Deze link is verlopen of al gebruikt. Vul je e-mailadres in en tik op “Wachtwoord vergeten?”. Je krijgt dan een nieuwe link.")
    : "");
  const [resetSent, setResetSent] = useState(false);
  // Contractors and clients sign in with the name and PIN CODECO gave them; staff with email.
  const [method, setMethod] = useState<"email" | "pin">(() => {
    // An expired link from a mail is explained above the email form.
    if (error) return "email";
    try { return window.localStorage.getItem(signInMethodKey) === "pin" ? "pin" : "email"; } catch { return "email"; }
  });
  const { register, handleSubmit, getValues, formState: { errors } } = useForm<AuthAnswers>({
    resolver: zodResolver(localizedAuthSchema),
    defaultValues: { email: "", password: "" },
  });

  const submit = async (answers: AuthAnswers) => {
    setBusy(true);
    setError("");
    try {
      const result = await client.auth.signInWithPassword({ email: answers.email, password: answers.password });
      if (result.error) throw result.error;
      rememberSignInMethod("email");
    } catch (caught) {
      // Only sentences a person can act on: raw provider or browser messages ("Failed to
      // fetch", rate-limit internals) are translated, never shown as they are.
      const raw = caught instanceof Error ? caught.message : "";
      const status = (caught as { status?: number } | null)?.status;
      setError(
        raw.includes("Invalid login credentials")
          ? text("The email address or password is incorrect.", "E-mailadres of wachtwoord is onjuist.")
          : status === 429 || /rate limit|too many/i.test(raw)
            ? text("Too many sign-in attempts. Wait a few minutes and try again.", "Te veel aanmeldpogingen. Wacht een paar minuten en probeer het opnieuw.")
            : /fetch|network|load failed|timeout/i.test(raw) || (typeof navigator !== "undefined" && !navigator.onLine)
              ? text("The server cannot be reached. Check the connection and try again.", "De server is niet bereikbaar. Controleer de verbinding en probeer het opnieuw.")
              : /email not confirmed/i.test(raw)
                ? text("This account has not been activated yet. Use the link in your invitation email.", "Dit account is nog niet geactiveerd. Gebruik de link in je uitnodigingsmail.")
                : text("Signing in did not work. Try again, or ask your CODECO administrator.", "Aanmelden is niet gelukt. Probeer het opnieuw of vraag je CODECO-beheerder."),
      );
    } finally {
      setBusy(false);
    }
  };

  const sendPasswordReset = async () => {
    const email = getValues("email").trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError(text("Enter your email address first.", "Vul eerst je e-mailadres in."));
      return;
    }
    setBusy(true);
    setError("");
    setResetSent(false);
    try {
      const result = await client.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/supervisie` });
      if (result.error) throw result.error;
      setResetSent(true);
    } catch (caught) {
      const raw = caught instanceof Error ? caught.message : "";
      setError(/rate limit/i.test(raw)
        ? text("Too many recovery emails were requested. Try again later.", "Er zijn te veel herstelmails aangevraagd. Probeer het later opnieuw.")
        : text("The recovery email could not be sent. Try again.", "De herstelmail kon niet worden verzonden. Probeer opnieuw."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="access-shell">
      <section className="access-card auth-card">
        <div className="setup-top"><div className="access-brand"><CompanyLogo subtitle={text("Construction supervision", "Bouwsupervisie")} /></div><LanguageSwitcher /></div>
        <div className="auth-heading">
          <h1>{text("Sign in", "Aanmelden")}</h1>
        </div>
        <div className="ui-tabs auth-method-tabs" role="tablist" aria-label={text("Sign-in method", "Aanmeldmethode")}>
          <button type="button" role="tab" aria-selected={method === "email"} onClick={() => setMethod("email")}><Mail size={15} aria-hidden="true" /> {text("With email", "Met e-mail")}</button>
          <button type="button" role="tab" aria-selected={method === "pin"} onClick={() => setMethod("pin")}><KeyRound size={15} aria-hidden="true" /> {text("With PIN", "Met pincode")}</button>
        </div>
        {method === "pin" ? <PinSignIn client={client} signedIn={() => rememberSignInMethod("pin")} /> : <>
        <form className="access-form" onSubmit={handleSubmit(submit)} noValidate>
          <label className="form-field"><span>{text("Email address", "E-mailadres")}</span><input type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "login-email-error" : undefined} {...register("email")} />{errors.email ? <small className="field-error" id="login-email-error" role="alert">{errors.email.message}</small> : null}</label>
          <PasswordField label={text("Password", "Wachtwoord")} autoComplete="current-password" error={errors.password?.message} errorId="login-password-error" {...register("password")} />
          {error ? <p className="access-message error" role="alert">{error}</p> : null}
          {resetSent ? <p className="access-message success" role="status">{text("If the account exists, a recovery link was sent. Check your inbox and spam folder.", "Als het account bestaat, is een herstellink verstuurd. Controleer je inbox en spam.")}</p> : null}
          <button className="ui-button ui-button--primary ui-button--lg access-submit" type="submit" disabled={busy}>{busy ? <Loader2 className="spin" size={16} /> : <LogIn size={16} />}{text("Sign in securely", "Veilig aanmelden")}</button>
          <button className="auth-help-button" type="button" disabled={busy} onClick={() => void sendPasswordReset()}>{text("Forgot your password?", "Wachtwoord vergeten?")}</button>
        </form>
        </>}
        <p className="security-note">{method === "pin"
          ? text("Contractor or client? CODECO gives you your name and PIN.", "Aannemer of opdrachtgever? Je naam en pincode krijg je van CODECO.")
          : text("Got a name and PIN from CODECO? Choose With PIN. No account? Ask your CODECO administrator for a personal invitation.", "Heb je een naam en pincode van CODECO? Kies Met pincode. Geen account? Vraag je CODECO-beheerder om een persoonlijke uitnodiging.")}</p>
      </section>
    </main>
  );
}

/** Two-step verification: the code of the authenticator app, after the password. */
function SecondStepScreen({ client, signOut }: { client: SupabaseClient; signOut: () => void }) {
  const { text } = useLanguage();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const factors = await client.auth.mfa.listFactors();
      if (factors.error) throw factors.error;
      // The session that comes back carries the second step; the app opens by itself.
      const result = await client.auth.mfa.challengeAndVerify({ factorId: factors.data.totp[0]?.id ?? "", code });
      if (result.error) throw result.error;
    } catch (caught) {
      setCode("");
      setError(/invalid|expired/i.test(caught instanceof Error ? caught.message : "")
        ? text("That code is not right or has expired. Enter the newest code.", "Die code klopt niet of is verlopen. Vul de nieuwste code in.")
        : userFacingError(caught, text));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="access-shell">
      <section className="access-card auth-card">
        <div className="setup-top"><div className="access-brand"><CompanyLogo subtitle={text("Construction supervision", "Bouwsupervisie")} /></div><LanguageSwitcher /></div>
        <div className="auth-heading"><h1>{text("Two-step verification", "Tweestapsverificatie")}</h1></div>
        <form className="access-form" onSubmit={(event) => void submit(event)} noValidate>
          <label className="form-field"><span>{text("Code from your authenticator app", "Code uit je authenticator-app")}</span><input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} aria-invalid={Boolean(error)} aria-describedby={error ? "second-step-error" : undefined} /></label>
          {error ? <p className="access-message error" id="second-step-error" role="alert">{error}</p> : null}
          <button className="ui-button ui-button--primary ui-button--lg access-submit" type="submit" disabled={busy || code.length !== 6}>{busy ? <Loader2 className="spin" size={16} /> : <LogIn size={16} />}{text("Sign in securely", "Veilig aanmelden")}</button>
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={signOut}><LogOut size={14} /> {text("Sign out", "Afmelden")}</button>
        </form>
        <p className="security-note">{text("No access to the app any more? Ask your CODECO administrator.", "Geen toegang meer tot de app? Vraag je CODECO-beheerder.")}</p>
      </section>
    </main>
  );
}

function PasswordSetupScreen({
  mode,
  email,
  save,
  signOut,
}: {
  mode: "invitation" | "recovery";
  email: string;
  save: (answers: PasswordSetupAnswers) => Promise<void>;
  signOut: () => void;
}) {
  const { language, text } = useLanguage();
  const localizedPasswordSetupSchema = useMemo(() => createPasswordSetupSchema(language), [language]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors } } = useForm<PasswordSetupAnswers>({
    resolver: zodResolver(localizedPasswordSetupSchema),
    defaultValues: { password: "", passwordConfirmation: "" },
  });
  const submit = async (answers: PasswordSetupAnswers) => {
    setBusy(true);
    setError("");
    try {
      await save(answers);
    } catch (caught) {
      setError(userFacingError(caught, text, text("The password could not be saved.", "Het wachtwoord kon niet worden opgeslagen.")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="access-shell setup-shell">
      <section className="access-card setup-card">
        <div className="setup-top"><div className="access-brand"><CompanyLogo subtitle={mode === "recovery" ? text("Account recovery", "Accountherstel") : text("Invitation", "Uitnodiging")} /></div><LanguageSwitcher /><button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={signOut}><LogOut size={14} /> {text("Sign out", "Afmelden")}</button></div>
        <span className="state-icon"><KeyRound size={26} /></span>
        <h1>{mode === "recovery" ? text("Choose a new password", "Kies een nieuw wachtwoord") : text("Set your password", "Stel je wachtwoord in")}</h1><p>{mode === "recovery" ? <>{text("The recovery link for", "De herstellink voor")} <strong>{email}</strong> {text("has been verified. Choose a new personal password of at least 12 characters.", "is geverifieerd. Kies een nieuw persoonlijk wachtwoord van minimaal 12 tekens.")}</> : <>{text("The invitation for", "De uitnodiging voor")} <strong>{email}</strong> {text("has been verified. Choose a personal password of at least 12 characters.", "is geverifieerd. Kies nu een persoonlijk wachtwoord van minimaal 12 tekens.")}</>}</p>
        <form className="access-form setup-form" onSubmit={handleSubmit(submit)} noValidate>
          <PasswordField label={text("New password", "Nieuw wachtwoord")} autoComplete="new-password" error={errors.password?.message} errorId="new-password-error" {...register("password")} />
          <PasswordField label={text("Repeat password", "Herhaal wachtwoord")} autoComplete="new-password" error={errors.passwordConfirmation?.message} errorId="new-password-confirmation-error" {...register("passwordConfirmation")} />
          {error ? <p className="access-message error" role="alert">{error}</p> : null}
          <button className="ui-button ui-button--primary ui-button--md access-submit" type="submit" disabled={busy}>{busy ? <Loader2 className="spin" size={16} /> : <Save size={16} />}{text("Save password", "Wachtwoord opslaan")}</button>
        </form>
      </section>
    </div>
  );
}

function AccessPendingScreen({ email, checking, checkAgain, signOut }: { email: string; checking: boolean; checkAgain: () => void; signOut: () => void }) {
  const { text } = useLanguage();
  return (
    <div className="access-shell">
      <section className="access-card state-card">
        <div className="setup-top"><div className="access-brand"><CompanyLogo subtitle={text("Construction supervision", "Bouwsupervisie")} /></div><LanguageSwitcher /></div>
        <span className="state-icon"><ShieldCheck size={26} /></span>
        <h1>{text("No project access yet", "Nog geen projecttoegang")}</h1>
        <p>{text("The signed-in account", "Het account")} <strong>{email}</strong> {text("has no organization or project. Ask an administrator for access.", "heeft geen organisatie of project. Vraag een beheerder om toegang.")}</p>
        <div className="system-actions">
          <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={checking} onClick={checkAgain}>{checking ? <Loader2 className="spin" size={15} /> : <RefreshCw size={15} aria-hidden="true" />} {text("Check again", "Opnieuw controleren")}</button>
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={signOut}><LogOut size={14} /> {text("Sign out", "Afmelden")}</button>
        </div>
      </section>
    </div>
  );
}

function OrganizationSetupScreen({
  userEmail,
  defaultDisplayName,
  save,
  signOut,
}: {
  userEmail: string;
  defaultDisplayName: string;
  save: (answers: OrganizationSetupAnswers) => Promise<boolean>;
  signOut: () => void;
}) {
  const { language, text } = useLanguage();
  const localizedOrganizationSetupSchema = useMemo(() => createOrganizationSetupSchema(language), [language]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors } } = useForm<OrganizationSetupAnswers>({
    resolver: zodResolver(localizedOrganizationSetupSchema),
    defaultValues: { displayName: defaultDisplayName, organizationName: "CODECO N.V.", organizationSlug: "codeco-nv" },
  });
  const submit = async (answers: OrganizationSetupAnswers) => {
    setBusy(true);
    setError("");
    const ok = await save(answers);
    if (!ok) setError(text("The organization could not be created. Check whether the slug already exists.", "De organisatie kon niet worden aangemaakt. Controleer of de slug al bestaat."));
    setBusy(false);
  };
  return (
    <div className="access-shell setup-shell">
      <section className="access-card setup-card">
        <div className="setup-top"><div className="access-brand"><CompanyLogo subtitle={text("Initial setup", "Eerste inrichting")} /></div><LanguageSwitcher /><button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={signOut}><LogOut size={14} /> {text("Sign out", "Afmelden")}</button></div>
        <h1>{text("Set up the organization securely", "Organisatie veilig instellen")}</h1><p>{text("Step 1 of 2", "Stap 1 van 2")}</p><p>{text("This creates the central role and permission structure. Your account", "Dit maakt de centrale rollen- en rechtenstructuur. Je account")} <strong>{userEmail}</strong> {text("becomes the first organization administrator.", "wordt de eerste organisatiebeheerder.")}</p>
        <form className="access-form setup-form" onSubmit={handleSubmit(submit)} noValidate>
          <label className="form-field"><span>{text("Your name", "Jouw naam")}</span><input {...register("displayName")} />{errors.displayName ? <small className="field-error">{errors.displayName.message}</small> : null}</label>
          <label className="form-field"><span>{text("Company name", "Bedrijfsnaam")}</span><input {...register("organizationName")} /></label>
          <label className="form-field"><span>{text("Technical organization slug", "Technische organisatieslug")}</span><input {...register("organizationSlug")} />{errors.organizationSlug ? <small className="field-error">{errors.organizationSlug.message}</small> : null}</label>
          {error ? <p className="access-message error" role="alert">{error}</p> : null}
          <button className="ui-button ui-button--primary ui-button--md access-submit" type="submit" disabled={busy}>{busy ? <Loader2 className="spin" size={16} /> : <ArrowRight size={16} />}{text("Set up organization", "Organisatie instellen")}</button>
        </form>
      </section>
    </div>
  );
}

function ProjectSetupScreen({
  organizationName,
  save,
  signOut,
  embedded = false,
  close,
}: {
  organizationName: string;
  save: (answers: ProjectSetupAnswers) => Promise<boolean | string>;
  signOut: () => void;
  embedded?: boolean;
  close?: () => void;
}) {
  const { language, text } = useLanguage();
  const localizedProjectSetupSchema = useMemo(() => createProjectSetupSchema(language), [language]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { register, handleSubmit, control, formState: { errors } } = useForm<ProjectSetupAnswers>({
    resolver: zodResolver(localizedProjectSetupSchema),
    defaultValues: {
      // Nothing here is a real project: a name, code or building that is not typed is not saved.
      code: "",
      name: "",
      location: "",
      clientName: "",
      buildingCode: "",
      buildingName: "",
      additionalBuildings: "",
      locationLevels: "floor|GF|Ground floor\nfloor|L1|First floor\nfloor|L2|Second floor",
      contractorName: "",
      defaultLanguage: "en",
      shiftStart: "07:00",
      shiftEnd: "16:00",
      reportPrefix: "DR",
      requiredLocationDepth: "floor",
      disciplines: constructionDisciplines.join("\n"),
      lowDeadlineDays: 14,
      mediumDeadlineDays: 7,
      highDeadlineDays: 3,
      criticalDeadlineDays: 1,
      notificationLeadHours: 24,
      reportHeader: "CODECO Construction Supervision",
      reportFooter: "",
      enableWorkforce: true,
      enableInspections: true,
      enableQuality: true,
      enableHse: true,
      enableDocuments: true,
      enableVisualEvidence: true,
    },
  });
  const submit = async (answers: ProjectSetupAnswers) => {
    setBusy(true);
    setError("");
    const ok = await save(answers);
    // The reason comes from the save itself: a refused right is not a mistyped project code.
    if (ok !== true) setError(typeof ok === "string" ? ok : text("The project could not be created.", "Het project kon niet worden aangemaakt."));
    setBusy(false);
  };
  /** A refused field can stand in a folded part: that part opens, so the field can be reached. */
  const showRefused = (refused: FieldErrors<ProjectSetupAnswers>, event?: BaseSyntheticEvent) => {
    const form = event?.target as HTMLFormElement | undefined;
    for (const name of Object.keys(refused)) form?.querySelector(`[name="${name}"]`)?.closest("details")?.setAttribute("open", "");
  };
  return (
    <div className={embedded ? "modal-backdrop" : "access-shell setup-shell"} onMouseDown={(event) => embedded && event.target === event.currentTarget && close?.()}>
      <section className={embedded ? "modal setup-card project-setup-card" : "access-card setup-card project-setup-card"} role={embedded ? "dialog" : undefined} aria-modal={embedded ? true : undefined}>
        <div className="setup-top"><div className="access-brand"><CompanyLogo subtitle={`${organizationName} · ${embedded ? text("New project", "Nieuw project") : text("Initial setup", "Eerste inrichting")}`} /></div><LanguageSwitcher />{embedded ? <button className="modal-close" type="button" onClick={close} aria-label={text("Close", "Sluiten")}><X size={18} /></button> : <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={signOut}><LogOut size={14} /> {text("Sign out", "Afmelden")}</button>}</div>
        <h1>{embedded ? text("New project", "Nieuw project") : text("First project and building", "Eerste project en gebouw")}</h1><p>{embedded ? text("Fill in the settings first, then activate the project.", "Vul eerst de instellingen in en activeer daarna het project.") : text("Step 2 of 2", "Stap 2 van 2")}</p>
        <form className="access-form setup-form two-columns" onSubmit={handleSubmit(submit, showRefused)} noValidate>
          <label className="form-field"><span>{text("Project code", "Projectcode")}</span><input {...register("code")} />{errors.code ? <small className="field-error">{errors.code.message}</small> : null}</label>
          <label className="form-field"><span>{text("Project name", "Projectnaam")}</span><input {...register("name")} />{errors.name ? <small className="field-error">{errors.name.message}</small> : null}</label>
          <label className="form-field"><span>{text("Location", "Locatie")}</span><input {...register("location")} />{errors.location ? <small className="field-error">{errors.location.message}</small> : null}</label>
          <label className="form-field"><span>{text("Client", "Opdrachtgever")}</span><input {...register("clientName")} />{errors.clientName ? <small className="field-error">{errors.clientName.message}</small> : null}</label>
          <label className="form-field"><span>{text("Building code", "Gebouwcode")}</span><input {...register("buildingCode")} />{errors.buildingCode ? <small className="field-error">{errors.buildingCode.message}</small> : null}</label>
          <label className="form-field"><span>{text("Building name", "Gebouwnaam")}</span><input {...register("buildingName")} />{errors.buildingName ? <small className="field-error">{errors.buildingName.message}</small> : null}</label>
          <label className="form-field wide"><span>{text("Main contractor", "Hoofdaannemer")}</span><input {...register("contractorName")} />{errors.contractorName ? <small className="field-error">{errors.contractorName.message}</small> : null}</label>
          <details className="optional-text-entry wide">
            <summary>{text("Buildings and exact location structure", "Gebouwen en exacte locatiestructuur")}<small>{text("Optional, can be added later under Project setup.", "Mag later, bij Projectinrichting.")}</small></summary>
            <div className="form-grid two-columns">
              <label className="form-field wide"><span>{text("Additional buildings · CODE|Name · one per line", "Extra gebouwen · CODE|Naam · één per regel")}</span><textarea rows={3} {...register("additionalBuildings")} placeholder={"B2|Building 2\nB3|Building 3"} /></label>
              <label className="form-field wide"><span>{text("Location template · type|code|name|optional parent code", "Locatiesjabloon · type|code|naam|optionele bovenliggende code")}</span><textarea rows={6} {...register("locationLevels")} /><small>{text("Types: zone, floor, room, element, work_package. Applied to every building.", "Typen: zone, floor, room, element, work_package. Geldt voor elk gebouw.")}</small></label>
              <label className="form-field"><span>{text("Required location detail", "Verplicht locatieniveau")}</span><select {...register("requiredLocationDepth")}><option value="building">{text("Building", "Gebouw")}</option><option value="floor">{text("Floor", "Verdieping")}</option><option value="room">{text("Room", "Ruimte")}</option><option value="element">{text("Element", "Element")}</option></select></label>
            </div>
          </details>
          <details className="optional-text-entry wide">
            <summary>{text("Daily work parameters", "Dagelijkse werkparameters")}<small>{text("Optional, can be changed later under Team & rules.", "Mag later, bij Team & regels.")}</small></summary>
            <div className="form-grid two-columns">
              <label className="form-field"><span>{text("Default language", "Standaardtaal")}</span><select {...register("defaultLanguage")}><option value="en">English</option><option value="nl">Nederlands</option></select></label>
              <label className="form-field"><span>{text("Report prefix", "Rapportprefix")}</span><input {...register("reportPrefix")} /></label>
              <label className="form-field"><span>{text("Shift start", "Start werktijd")}</span><Controller control={control} name="shiftStart" render={({ field }) => <TimeField label={text("Shift start", "Start werktijd")} value={field.value ?? ""} onChange={field.onChange} />} /></label>
              <label className="form-field"><span>{text("Shift end", "Einde werktijd")}</span><Controller control={control} name="shiftEnd" render={({ field }) => <TimeField label={text("Shift end", "Einde werktijd")} value={field.value ?? ""} onChange={field.onChange} />} /></label>
              <label className="form-field wide"><span>{text("Workforce disciplines · one per line", "Workforce-disciplines · één per regel")}</span><textarea rows={9} {...register("disciplines")} /></label>
            </div>
          </details>
          <details className="optional-text-entry wide">
            <summary>{text("Deadlines, notifications and reports", "Deadlines, meldingen en rapporten")}</summary>
            <div className="form-grid two-columns">
              <label className="form-field"><span>{text("Low severity · days", "Lage ernst · dagen")}</span><input type="number" {...register("lowDeadlineDays", { valueAsNumber: true })} /></label>
              <label className="form-field"><span>{text("Medium severity · days", "Middelhoge ernst · dagen")}</span><input type="number" {...register("mediumDeadlineDays", { valueAsNumber: true })} /></label>
              <label className="form-field"><span>{text("High severity · days", "Hoge ernst · dagen")}</span><input type="number" {...register("highDeadlineDays", { valueAsNumber: true })} /></label>
              <label className="form-field"><span>{text("Critical severity · days", "Kritieke ernst · dagen")}</span><input type="number" {...register("criticalDeadlineDays", { valueAsNumber: true })} /></label>
              <label className="form-field"><span>{text("Reminder before deadline · hours", "Herinnering vóór deadline · uur")}</span><input type="number" {...register("notificationLeadHours", { valueAsNumber: true })} /></label>
              <label className="form-field"><span>{text("Report header", "Rapportkop")}</span><input {...register("reportHeader")} /></label>
              <label className="form-field wide"><span>{text("Report footer", "Rapportvoettekst")}</span><input {...register("reportFooter")} /></label>
            </div>
          </details>
          <fieldset className="wide configuration-modules">
            <legend>{text("Active modules for this project", "Actieve modules voor dit project")}</legend>
            {[["enableWorkforce", text("Workforce", "Workforce")], ["enableInspections", text("Inspections", "Inspecties")], ["enableQuality", text("Issues & NCR", "Issues & NCR")], ["enableHse", "HSE"], ["enableDocuments", text("Documents and formal registers", "Documenten en formele registers")], ["enableVisualEvidence", text("Photos, 360° and pointers", "Foto's, 360° en pointers")]].map(([field, label]) => <label className="confirmation-check" key={field}><input type="checkbox" {...register(field as "enableInspections" | "enableQuality" | "enableHse" | "enableDocuments" | "enableVisualEvidence")} /><span><strong>{label}</strong></span></label>)}
          </fieldset>
          {error ? <p className="access-message error wide" role="alert">{error}</p> : null}
          <FormErrors className="wide" errors={errors} />
          <button className="ui-button ui-button--primary ui-button--md access-submit wide" type="submit" disabled={busy}>{busy ? <Loader2 className="spin" size={16} /> : <Plus size={16} />}{text("Create project", "Project aanmaken")}</button>
        </form>
      </section>
    </div>
  );
}

function ContextSelection({
  client,
  projects,
  putAwayProjects,
  reloadProjects,
  chooseProject,
  organizationName,
  createProject,
  canCreateProject,
  notice,
  currentUserName,
  storageStatus,
  waiting,
  isOnline,
  offlineCached,
  signOut,
  signOutDialog,
}: {
  client: SupabaseClient;
  projects: ProjectContext[];
  putAwayProjects: PutAwayProject[];
  reloadProjects: () => Promise<void>;
  chooseProject: (project: ProjectContext) => void;
  organizationName: string;
  createProject: (answers: ProjectSetupAnswers) => Promise<boolean | string>;
  /** Only a user who holds projects.create is offered the button; the database refuses anyone else. */
  canCreateProject: boolean;
  /** A one-time confirmation above the list, such as "Password changed." */
  notice: { message: string; tone: "success" | "error" } | null;
  currentUserName: string;
  storageStatus: string;
  /** Work still on this device, per project. */
  waiting: WaitingProject[];
  isOnline: boolean;
  offlineCached: boolean;
  signOut: () => void;
  signOutDialog: React.ReactNode;
}) {
  const { text } = useLanguage();
  const [showProjectSetup, setShowProjectSetup] = useState(false);
  const [outcome, setOutcome] = useState<ProjectOutcome | null>(null);
  const shown = outcome ?? notice;
  const changed = async (result: ProjectOutcome) => {
    setOutcome(result);
    if (result.tone === "success") await reloadProjects();
  };
  return (
    <div className="context-shell">
      {signOutDialog}
      <header className="context-topbar">
        <div className="context-brand">
          <CompanyLogo subtitle={text("Supervision", "Supervisie")} />
        </div>
        <div className="context-user">
          <LanguageSwitcher compact />
          <span className="avatar">{initials(currentUserName)}</span>
          <span className="context-user-name"><strong>{currentUserName}</strong></span>
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={signOut} aria-label={text(`Sign out ${currentUserName}`, `${currentUserName} afmelden`)}><LogOut size={14} /> <span className="context-sign-out-label">{text("Sign out", "Afmelden")}</span></button>
        </div>
      </header>

      <main className="context-content">
        <div className={`data-mode-notice ${isOnline && !waiting.length ? "connected" : "offline"}`} role="status">
          {!isOnline ? <HardDrive size={17} /> : waiting.length ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}
          <span><strong>{isOnline ? text("Online", "Online") : text("Offline", "Offline")}</strong> · {storageStatus}{isOnline ? "" : offlineCached ? ` · ${text("Last synced projects are available.", "Laatst gesynchroniseerde projecten zijn beschikbaar.")}` : ` · ${text("What waits here is not in the office yet.", "Wat hier wacht, is nog niet op kantoor.")}`}</span>
        </div>

        <section className="context-heading">
          <div><h1>{text("My projects", "Mijn projecten")}</h1>{shown ? <p className={`access-message ${shown.tone}`} role="status">{shown.message}</p> : null}</div>
          {canCreateProject ? <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={() => setShowProjectSetup(true)}><Plus size={15} /> {text("New project", "Nieuw project")}</button> : null}
        </section>
        {/* No portfolio counters here: this screen only has to answer "which project am I
            working on today?". The numbers live in the project dashboard, in context. */}
        {projects.length ? null : <p className="record-list-empty">{text("No project is running. Create a new one, or restore one below.", "Er loopt geen project. Maak een nieuw project aan of zet er hieronder een terug.")}</p>}
        <section className="project-selection-grid" hidden={!projects.length}>
          {projects.map((project) => {
            const unsent = waiting.find((item) => item.projectId === project.id)?.count ?? 0;
            return (
            <div className="project-selection-row" key={project.id}>
            <button className="project-selection-card" type="button" onClick={() => chooseProject(project)}>
              <span className="selection-card-top">
                <span className="project-code">{project.code}</span>
              </span>
              <span className="selection-copy">
                <strong>{project.name}</strong>
                <small><MapPin size={12} /> {project.location}</small>
              </span>
              {/* A portal account may not read these numbers: nothing is said instead of 0. */}
              <span className="selection-meta">{project.openIssues || project.issueCount ? <><span>{project.openIssues} {project.openIssues === 1 ? text("open follow-up", "open opvolgpunt") : text("open follow-ups", "open opvolgpunten")}</span><span>{project.issueCount} {text("issues total", "issues totaal")}</span></> : null}</span>
              <span className="selection-action">{text("Open dashboard", "Dashboard openen")} <ArrowRight size={14} /></span>
              {unsent ? <span className="selection-waiting"><AlertTriangle size={14} aria-hidden="true" /> {text(`${unsent} waiting on this device. Open the project to send ${unsent === 1 ? "it" : "them"}.`, `${unsent} ${unsent === 1 ? "wacht" : "wachten"} op dit apparaat. Open het project om ${unsent === 1 ? "het" : "ze"} te versturen.`)}</span> : null}
            </button>
            {canCreateProject && isOnline ? <ProjectMenu client={client} project={project} unsent={unsent} changed={changed} /> : null}
            </div>
            );
          })}
        </section>
        {canCreateProject && putAwayProjects.length ? <PutAwayProjects client={client} projects={putAwayProjects} online={isOnline} changed={changed} /> : null}
      </main>
      {showProjectSetup ? <ProjectSetupScreen organizationName={organizationName} save={async (answers) => {
        const okay = await createProject(answers);
        if (okay === true) setShowProjectSetup(false);
        return okay;
      }} signOut={() => undefined} embedded close={() => setShowProjectSetup(false)} /> : null}
    </div>
  );
}

/** Every refused field in one line above the button, also for a field inside a closed section. */
function FormErrors({ errors, className = "" }: { errors: Record<string, { message?: string } | undefined>; className?: string }) {
  const { text } = useLanguage();
  const messages = Object.values(errors).map((error) => error?.message).filter(Boolean);
  return messages.length ? <p className={`field-error ${className}`.trim()} role="alert">{text("Not complete yet", "Nog niet compleet")}: {messages.join(" · ")}</p> : null;
}

function ProjectStartForm({
  project,
  buildingId,
  buildingName,
  buildings,
  onChangeBuilding,
  defaultShiftStart,
  defaultShiftEnd,
  close,
  save,
  answersFor,
  targetNames,
}: {
  project: ProjectContext;
  buildingId: string;
  buildingName: string;
  buildings: BuildingOption[];
  onChangeBuilding: (buildingId: string) => void;
  defaultShiftStart: string;
  defaultShiftEnd: string;
  close: () => void;
  save: (answers: ProjectStartAnswers) => Promise<void>;
  /** The start check already recorded today for a building, or null. */
  answersFor: (buildingId: string) => ProjectStartAnswers | null;
  /** The buildings that will be written when that is not every building of the project. */
  targetNames: string[];
}) {
  const { language, locale, text } = useLanguage();
  const localizedProjectStartSchema = useMemo(() => createProjectStartSchema(language), [language]);
  const [busy, setBusy] = useState(false);
  /** The recorded answers this form was filled with; null for a new start check. */
  const [initialAnswers, setInitialAnswers] = useState(() => answersFor(buildingId));
  // Nothing is answered in advance: a start check that was never filled in must not read as one that was.
  const emptyAnswers: DefaultValues<ProjectStartAnswers> = {
    shiftStart: defaultShiftStart,
    shiftEnd: defaultShiftEnd,
    plannedWork: "",
    expectedWorkers: null,
    drawingIssueReported: false,
    riskNotes: "",
  };
  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    reset,
    formState: { errors, isDirty, dirtyFields },
  } = useForm<ProjectStartAnswers>({
    resolver: zodResolver(localizedProjectStartSchema),
    mode: "onBlur",
    defaultValues: initialAnswers ?? emptyAnswers,
  });
  const answers = useWatch({ control });
  const [automaticWeather, setAutomaticWeather] = useState<CurrentProjectWeather | null>(null);
  const [weatherLoadState, setWeatherLoadState] = useState<"idle" | "loading" | "ready" | "failed">(
    initialAnswers ? "idle" : "loading",
  );
  /** A reading that arrives after another building was chosen must not overwrite its recorded weather. */
  const weatherRequest = useRef(0);
  const loadAutomaticWeather = useCallback(async () => {
    const request = ++weatherRequest.current;
    setWeatherLoadState("loading");
    try {
      const client = getSupabaseBrowserClient();
      if (!client) throw new Error("weather-unavailable");
      const accessToken = await validAccessToken(client);
      const response = await fetch(`/api/weather/current?location=${encodeURIComponent(project.location)}`, {
        cache: "no-store",
        headers: { authorization: `Bearer ${accessToken}` },
      });
      const payload = await response.json() as CurrentProjectWeather | { error?: string };
      if (!response.ok || !("condition" in payload)) {
        throw new Error("weather-unavailable");
      }
      if (request !== weatherRequest.current) return;
      setAutomaticWeather(payload);
      setValue("weatherCondition", payload.condition, { shouldDirty: true, shouldValidate: true });
      setValue("temperatureC", payload.temperatureC, { shouldDirty: true, shouldValidate: true });
      setValue("windCondition", payload.windCondition, { shouldDirty: true, shouldValidate: true });
      setWeatherLoadState("ready");
    } catch {
      if (request === weatherRequest.current) setWeatherLoadState("failed");
    }
  }, [project.location, setValue]);

  const loadWeatherOnOpen = useRef(!initialAnswers);
  useEffect(() => {
    if (!loadWeatherOnOpen.current) return;
    const timer = window.setTimeout(() => void loadAutomaticWeather(), 0);
    return () => window.clearTimeout(timer);
  }, [loadAutomaticWeather]);

  const changeBuilding = (nextBuildingId: string) => {
    const recorded = answersFor(nextBuildingId);
    if (recorded) {
      weatherRequest.current += 1;
      reset(recorded);
      setWeatherLoadState("idle");
    } else if (initialAnswers && !isDirty) {
      reset(emptyAnswers);
      void loadAutomaticWeather();
    }
    // Otherwise what was typed stays: the new building has nothing recorded that it would replace.
    setInitialAnswers(recorded);
    onChangeBuilding(nextBuildingId);
  };

  const submit = async (answers: ProjectStartAnswers) => {
    setBusy(true);
    await save(answers);
    setBusy(false);
  };

  // There is no draft of this form. Weather that was filled in automatically is not the user's own work.
  const touched = Object.entries(dirtyFields).some(([name, dirty]) => dirty && !(weatherLoadState === "ready" && ["weatherCondition", "temperatureC", "windCondition"].includes(name)));
  const [asking, setAsking] = useState(false);
  const tryClose = async () => {
    if (busy || asking) return;
    if (!touched) { close(); return; }
    setAsking(true);
    if (await askConfirm({ title: text("Close without saving?", "Sluiten zonder opslaan?"), action: text("Close", "Sluiten"), danger: true })) close();
    else setAsking(false);
  };
  // The back button of the phone asks the same question. Not while saving: the form closes by itself then.
  useBackToClose(touched && !asking && !busy, () => void tryClose());

  const automation = getProjectStartAutomation(answers, undefined, language);
  const selectedWork = String(answers.plannedWork ?? "").split("; ").filter(Boolean);
  const toggleWork = (label: string) => {
    const next = selectedWork.includes(label) ? selectedWork.filter((item) => item !== label) : [...selectedWork, label];
    setValue("plannedWork", next.join("; "), { shouldDirty: true, shouldValidate: true });
  };
  const riskOptions = [
    text("Lifting work", "Hijswerk"),
    text("Work at height", "Werk op hoogte"),
    text("Rain or thunder", "Regen of onweer"),
    text("Deliveries and traffic", "Leveringen en verkeer"),
    text("Excavation or groundwater", "Graafwerk of grondwater"),
    text("Electrical work", "Elektrisch werk"),
  ];
  const selectedRisks = String(answers.riskNotes ?? "").split("; ").filter(Boolean);
  const toggleRisk = (label: string) => {
    const next = selectedRisks.includes(label) ? selectedRisks.filter((item) => item !== label) : [...selectedRisks, label];
    setValue("riskNotes", next.join("; "), { shouldDirty: true, shouldValidate: true });
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) void tryClose(); }}>
      <section className="modal project-start-modal" role="dialog" aria-modal="true" aria-labelledby="project-start-title">
        <header className="modal-header">
          <div>
            <h2 id="project-start-title">{text("Start the workday", "Werkdag starten")} · {buildingName}</h2>
            <p>{project.code} · {currentDateLabel(locale)}</p>
          </div>
          <button className="modal-close" type="button" onClick={() => void tryClose()} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>

      <div className="modal-body project-start-layout">
        <form className="project-start-form" onSubmit={handleSubmit(submit, () => {
          // The first refused field can be a screen above the button that was pressed; a press
          // that seems to do nothing is the worst answer, so bring the reason into view.
          window.requestAnimationFrame(() => document.querySelector<HTMLElement>(".project-start-form .field-error")?.scrollIntoView({ block: "center" }));
        })} noValidate>
          <BuildingPicker id="project-start-building" buildings={buildings} value={buildingId} onChange={changeBuilding} allowAll />
          {targetNames.length ? <p className="form-helper" role="status">{text(`Saved for ${targetNames.join(", ")}. The other buildings already have a start check.`, `Wordt opgeslagen voor ${targetNames.join(", ")}. De andere gebouwen hebben al een startcontrole.`)}</p> : null}
          <section className="form-section-card">
            <header><span className="form-section-number">1</span><span><strong>{text("Weather and working hours", "Weer en werktijden")}</strong></span></header>
            <div className={`automatic-weather-status ${weatherLoadState}`}>
              <span className="automatic-weather-icon">{weatherLoadState === "loading" ? <Loader2 className="spin" size={18} /> : weatherLoadState === "ready" ? <CheckCircle2 size={18} /> : <CloudSun size={18} />}</span>
              <span>
                <strong>{weatherLoadState === "loading"
                  ? text("Loading current weather…", "Actueel weer laden…")
                  : weatherLoadState === "ready" && automaticWeather
                    ? text(`Automatically loaded · ${automaticWeather.resolvedLocation}`, `Automatisch geladen · ${automaticWeather.resolvedLocation}`)
                    : initialAnswers
                      ? text("Saved weather for this workday", "Opgeslagen weer voor deze werkdag")
                      : weatherLoadState === "idle"
                      ? text("Weather as filled in below", "Weer zoals hieronder ingevuld")
                      : text("Automatic source unavailable · check the fields below", "Automatische bron niet beschikbaar · controleer de velden hieronder")}</strong>
                <small>{weatherLoadState === "ready" && automaticWeather
                  ? text(`${automaticWeather.source} · wind ${automaticWeather.windSpeedKph} km/h · humidity ${automaticWeather.relativeHumidityPercent}%`, `${automaticWeather.source} · wind ${automaticWeather.windSpeedKph} km/u · luchtvochtigheid ${automaticWeather.relativeHumidityPercent}%`)
                  : ""}</small>
              </span>
              {!initialAnswers ? <button type="button" onClick={() => void loadAutomaticWeather()} disabled={weatherLoadState === "loading"}><RefreshCw size={15} /> {text("Refresh", "Vernieuw")}</button> : null}
            </div>
            <div className="form-grid three-columns">
              <label className="form-field"><span>{text("What is the weather?", "Wat is het weer?")}</span><select {...register("weatherCondition")} defaultValue="" aria-invalid={Boolean(errors.weatherCondition)}><option value="" disabled>{text("Choose", "Kies")}</option><option value="sunny">{text("Sunny", "Zonnig")}</option><option value="partly_cloudy">{text("Partly cloudy", "Licht bewolkt")}</option><option value="cloudy">{text("Cloudy", "Bewolkt")}</option><option value="rain">{text("Rain", "Regen")}</option><option value="heavy_rain">{text("Heavy rain", "Zware regen")}</option></select>{errors.weatherCondition ? <small className="field-error">{errors.weatherCondition.message}</small> : null}</label>
              <label className="form-field"><span>{text("Temperature", "Temperatuur")}</span><span className="input-with-unit"><input type="number" {...register("temperatureC", { valueAsNumber: true })} /><em>°C</em></span>{errors.temperatureC ? <small className="field-error">{errors.temperatureC.message}</small> : null}</label>
              <label className="form-field"><span>{text("Wind", "Wind")}</span><select {...register("windCondition")} defaultValue="" aria-invalid={Boolean(errors.windCondition)}><option value="" disabled>{text("Choose", "Kies")}</option><option value="calm">{text("Calm", "Kalm")}</option><option value="moderate">{text("Moderate", "Matig")}</option><option value="strong">{text("Strong", "Sterk")}</option></select>{errors.windCondition ? <small className="field-error">{errors.windCondition.message}</small> : null}</label>
              <label className="form-field"><span>{text("Shift start", "Start werktijd")}</span><Controller control={control} name="shiftStart" render={({ field }) => <TimeField label={text("Shift start", "Start werktijd")} value={field.value ?? ""} onChange={field.onChange} />} />{errors.shiftStart ? <small className="field-error">{errors.shiftStart.message}</small> : null}</label>
              <label className="form-field"><span>{text("Shift end", "Einde werktijd")}</span><Controller control={control} name="shiftEnd" render={({ field }) => <TimeField label={text("Shift end", "Einde werktijd")} value={field.value ?? ""} onChange={field.onChange} />} />{errors.shiftEnd ? <small className="field-error">{errors.shiftEnd.message}</small> : null}</label>
              <div className="form-field"><label htmlFor="expected-workers">{text("Expected workforce", "Verwachte bezetting")}</label><span className="input-with-unit"><input id="expected-workers" type="number" min={0} inputMode="numeric" {...register("expectedWorkers", { setValueAs: (value) => value === "" || value === null || value === undefined ? null : Number(value) })} /><em>{text("people", "personen")}</em></span><span className="period-date-presets">{[10, 20, 30, 40, 50].map((count) => <button type="button" onClick={() => setValue("expectedWorkers", count, { shouldDirty: true, shouldValidate: true })} key={count}>{count}</button>)}</span></div>
            </div>
          </section>

          <section className="form-section-card">
            <header><span className="form-section-number">2</span><span><strong>{text("What is planned today?", "Wat staat vandaag gepland?")}</strong></span></header>
            <div className="form-grid two-columns">
              <div className="work-option-grid wide" aria-label={text("Choose planned work", "Kies geplande werkzaamheden")}>{constructionWorkOptions.map((option) => { const label = language === "en" ? option.en : option.nl; const active = selectedWork.includes(label); return <button className={active ? "active" : ""} type="button" aria-pressed={active} onClick={() => toggleWork(label)} key={option.en}>{active ? <Check size={14} /> : <Plus size={14} />}{label}</button>; })}</div>
              {errors.plannedWork ? <small className="field-error wide">{errors.plannedWork.message}</small> : null}
              <details className="optional-text-entry wide">
                <summary>{text("Other planned work · optional", "Andere werkzaamheden · optioneel")}</summary>
                <label className="form-field"><span>{text("Other work", "Overig werk")}</span><textarea rows={3} {...register("plannedWork")} /><DictateButton onText={(transcript) => setValue("plannedWork", appendDictation(getValues("plannedWork") ?? "", transcript), { shouldDirty: true, shouldValidate: true })} /></label>
              </details>
              <label className="form-field"><span>{text("Inspection planned?", "Inspectie gepland?")}</span><select {...register("inspectionPlanned")} defaultValue="" aria-invalid={Boolean(errors.inspectionPlanned)}><option value="" disabled>{text("Choose", "Kies")}</option><option value="yes">{text("Yes", "Ja")}</option><option value="no">{text("No", "Nee")}</option></select>{errors.inspectionPlanned ? <small className="field-error">{errors.inspectionPlanned.message}</small> : null}</label>
              <label className="form-field"><span>{text("Concrete work planned?", "Betonwerk gepland?")}</span><select {...register("concreteWork")} defaultValue="" aria-invalid={Boolean(errors.concreteWork)}><option value="" disabled>{text("Choose", "Kies")}</option><option value="yes">{text("Yes", "Ja")}</option><option value="no">{text("No", "Nee")}</option></select>{errors.concreteWork ? <small className="field-error">{errors.concreteWork.message}</small> : null}</label>
              <label className="form-field"><span>{text("High-risk work?", "Hoog-risicowerk?")}</span><select {...register("highRiskWork")} defaultValue="" aria-invalid={Boolean(errors.highRiskWork)}><option value="" disabled>{text("Choose", "Kies")}</option><option value="no">{text("No", "Nee")}</option><option value="yes">{text("Yes", "Ja")}</option></select>{errors.highRiskWork ? <small className="field-error">{errors.highRiskWork.message}</small> : null}</label>
              <label className="form-field"><span>{text("Work permit", "Werkvergunning")}</span><select {...register("workPermit")} defaultValue="" aria-invalid={Boolean(errors.workPermit)}><option value="" disabled>{text("Choose", "Kies")}</option><option value="available">{text("Available", "Aanwezig")}</option><option value="not_required">{text("Not required", "Niet vereist")}</option><option value="missing">{text("Missing", "Ontbreekt")}</option></select>{errors.workPermit ? <small className="field-error">{errors.workPermit.message}</small> : null}</label>
            </div>
          </section>

          <section className="form-section-card">
            <header><span className="form-section-number">3</span><span><strong>{text("Documents and expected risks", "Documenten en verwachte risico’s")}</strong></span></header>
            <div className="form-grid two-columns">
              <label className="form-field"><span>{text("Approved working drawing", "Goedgekeurde werktekening")}</span><select {...register("drawingStatus")} defaultValue="" aria-invalid={Boolean(errors.drawingStatus)}><option value="" disabled>{text("Choose", "Kies")}</option><option value="approved">{text("Current revision available", "Actuele revisie aanwezig")}</option><option value="not_required">{text("Not required", "Niet vereist")}</option><option value="missing">{text("Missing / uncertain", "Ontbreekt / onzeker")}</option></select>{errors.drawingStatus ? <small className="field-error">{errors.drawingStatus.message}</small> : null}</label>
              <div className="quick-issue-presets wide" aria-label={text("Choose expected risks", "Kies verwachte risico's")}>{riskOptions.map((option) => <button className={selectedRisks.includes(option) ? "active" : ""} type="button" aria-pressed={selectedRisks.includes(option)} onClick={() => toggleRisk(option)} key={option}>{option}</button>)}</div>
              <details className="optional-text-entry wide">
                <summary>{text("Other risk · optional", "Ander risico · optioneel")}</summary>
                <label className="form-field"><span>{text("Other risks", "Overige risico's")}</span><textarea rows={3} {...register("riskNotes")} /><DictateButton onText={(transcript) => setValue("riskNotes", appendDictation(getValues("riskNotes") ?? "", transcript), { shouldDirty: true, shouldValidate: true })} /></label>
              </details>
              {answers.drawingStatus === "missing" ? (
                <label className="confirmation-check wide"><input type="checkbox" {...register("drawingIssueReported")} /><span><strong>{text("Missing drawing was reported", "Ontbrekende tekening is gemeld")}</strong>{errors.drawingIssueReported ? <em className="field-error">{errors.drawingIssueReported.message}</em> : null}</span></label>
              ) : null}
            </div>
          </section>

          <div className="project-start-submit">
            <FormErrors errors={errors} />
            <span><ShieldCheck size={15} /> {text("This needs a connection.", "Hiervoor is verbinding nodig.")}</span>
            <button className="ui-button ui-button--primary ui-button--md" type="submit" disabled={busy}>{text("Start the workday", "Werkdag starten")} {busy ? <Loader2 className="spin" size={15} /> : <ArrowRight size={15} />}</button>
          </div>
        </form>

        {automation.length ? <div className="automation-panel">
          <header><span className="automation-panel-icon"><Settings size={19} /></span><span><strong>{text("Checks", "Controles")}</strong></span></header>
          <div className="automation-rule-list">
            {automation.map((rule) => (
              <article className={`automation-rule ${rule.tone}`} key={rule.id}>
                <span className="automation-rule-state">{rule.tone === "critical" ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}</span>
                <span><strong>{rule.title}</strong><p>{rule.action}</p></span>
              </article>
            ))}
          </div>
        </div> : null}
      </div>
      </section>
    </div>
  );
}

function NotificationsModal({ client, projectId, unread, notifications, loading, failed, retry, close, markRead, markAllRead, openSource }: { client: SupabaseClient; projectId: string; unread: number; notifications: ProjectNotification[]; loading: boolean; failed: boolean; retry: () => void; close: () => void; markRead: (notificationId: string) => Promise<void>; markAllRead: () => Promise<void>; openSource: (notification: ProjectNotification) => void }) {
  const { locale, text } = useLanguage();
  const [pushState, setPushState] = useState<PushState>("inactive");
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState("");
  const [testSent, setTestSent] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [markError, setMarkError] = useState("");
  useEffect(() => { void currentPushState().then(setPushState); }, []);
  const readAll = async () => {
    setMarkingAll(true);
    setMarkError("");
    try {
      await markAllRead();
    } catch (error) {
      setMarkError(userFacingError(error, text, text("The notifications could not be marked as read.", "De meldingen konden niet als gelezen worden gemarkeerd.")));
    } finally {
      setMarkingAll(false);
    }
  };
  const activatePush = async () => {
    setPushBusy(true);
    setPushError("");
    setTestSent(false);
    try {
      await enablePushNotifications(client);
      setTestSent(pushState === "active");
      setPushState("active");
    } catch (error) {
      setPushError(userFacingError(error, text, text("Notifications could not be turned on for this device.", "Meldingen konden op dit apparaat niet worden aangezet.")));
      setPushState(await currentPushState());
    } finally {
      setPushBusy(false);
    }
  };
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="modal notifications-modal" role="dialog" aria-modal="true" aria-labelledby="notifications-title">
        <header className="modal-header"><div><h2 id="notifications-title">{text("Notifications", "Meldingen")}</h2></div><button className="modal-close" type="button" onClick={close} aria-label={text("Close", "Sluiten")}><X size={18} /></button></header>
        <div className="modal-body notification-list">
          {unread ? <button className="ui-button ui-button--quiet ui-button--md notifications-read-all" type="button" disabled={markingAll} onClick={() => void readAll()}>{markingAll ? <Loader2 className="spin" size={15} /> : <CheckCheck size={15} aria-hidden="true" />} {text("Mark all as read", "Alles als gelezen markeren")}</button> : null}
          {markError ? <div className="operation-alert error" role="alert">{markError}</div> : null}
          <div className={`push-activation ${pushState}`}>
            {pushState === "ios-add-to-home-screen" ? <Share size={19} /> : <Bell size={19} />}
            <span>
              <strong>
                {pushState === "active" ? text("Notifications are on for this device", "Meldingen staan aan op dit apparaat")
                  : pushState === "blocked" ? text("Notifications are blocked in the browser", "Meldingen zijn geblokkeerd in de browser")
                  : pushState === "not-configured" ? text("Notifications on this device are not set up yet", "Meldingen op dit apparaat zijn nog niet ingesteld")
                  : pushState === "ios-add-to-home-screen" ? text("Add this app to your Home Screen first", "Voeg deze app eerst toe aan je beginscherm")
                  : pushState === "unsupported" ? text("This browser cannot show notifications", "Deze browser kan geen meldingen tonen")
                  : text("Get notifications on this device", "Meldingen op dit apparaat ontvangen")}
              </strong>
              <small>
                {pushState === "active" ? ""
                  : pushState === "blocked" ? text("Allow notifications for this site in the browser's site settings, then reload the page.", "Sta meldingen voor deze site toe in de site-instellingen van de browser en laad de pagina opnieuw.")
                  : pushState === "not-configured" ? text("Ask your administrator to set them up.", "Vraag je beheerder om ze in te stellen.")
                  : pushState === "ios-add-to-home-screen" ? text("On iPhone and iPad, notifications work only from the Home Screen. Tap Share, then Add to Home Screen, and open the app from there.", "Op iPhone en iPad werken meldingen alleen vanaf het beginscherm. Tik op Deel, dan Zet op beginscherm, en open de app daar.")
                  : pushState === "inactive" && pushError ? text("Activate failed? Check that your browser allows Google push services (Brave: Settings → Privacy and security → Use Google services for push messaging).", "Activeren mislukt? Controleer of je browser Google-pushdiensten toestaat (Brave: Instellingen → Privacy en beveiliging → Google-services voor pushberichten gebruiken).")
                  : ""}
              </small>
            </span>
            {pushState === "inactive" || pushState === "active" ? <button className={pushState === "active" ? "ui-button ui-button--secondary ui-button--md" : "ui-button ui-button--primary ui-button--md"} type="button" disabled={pushBusy} onClick={() => void activatePush()}>{pushBusy ? <Loader2 className="spin" size={15} /> : <Bell size={15} />}{pushState === "active" ? text("Send test message", "Testmelding sturen") : text("Activate", "Activeren")}</button> : null}
          </div>
          {pushError ? <div className="operation-alert error" role="alert">{pushError}</div> : null}
          {testSent ? <div className="operation-alert success" role="status"><CheckCircle2 size={17} aria-hidden="true" /> {text("A test message is on its way to this device.", "Er is een testmelding onderweg naar dit apparaat.")}</div> : null}
          {failed ? <LoadError message={text("The notifications could not be loaded.", "De meldingen konden niet worden geladen.")} retry={retry} /> : null}
          {loading ? <div className="empty-list-state"><Loader2 className="spin" size={22} /><strong>{text("Loading notifications", "Meldingen laden")}</strong></div> : null}
          {!loading && !failed && notifications.length === 0 ? <div className="empty-list-state"><CheckCircle2 size={22} /><strong>{text("No notifications", "Geen meldingen")}</strong></div> : null}
          <NotificationHistory client={client} projectId={projectId} listKey="project-notifications" columns={notificationColumns} shown={notifications}>{(rows) => rows.map((notification) => (
            <button className={`notification-row ${notification.read_at ? "read" : ""}`} type="button" key={notification.id} onClick={() => {
              // A notification is the way to the record it is about: it is marked read and opened.
              if (!notification.read_at) void markRead(notification.id);
              openSource(notification);
            }}>
              <span className="notification-row-icon">{notification.notification_type.includes("overdue") || notification.notification_type.includes("critical") ? <AlertTriangle size={17} /> : <Bell size={17} />}</span>
              <span><strong>{notificationTitle(notification.title, text)}</strong><span>{notificationBody(notification.body ?? "", text)}</span><small>{notification.due_at ? `${text("Deadline", "Deadline")} ` : ""}{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "America/Paramaribo" }).format(new Date(notification.due_at ?? notification.created_at))}</small></span>
              {!notification.read_at ? <i aria-label={text("Unread", "Ongelezen")} /> : null}
            </button>
          ))}</NotificationHistory>
        </div>
      </section>
    </div>
  );
}

function UserAdminModal({
  close,
  client,
  currentProjectId,
  organizationId,
  projects,
  access,
  loading,
  loadError,
  reload,
  invite,
  addToProject,
  currentUserId,
  changeStatus,
  changeProjectRole,
}: {
  close: () => void;
  client: SupabaseClient;
  currentProjectId: string;
  organizationId: string;
  projects: WorkspaceProject[];
  access: InternalAccessSnapshot | null;
  loading: boolean;
  loadError: string;
  reload: () => void;
  /** Every change answers true, or the reason it was refused. */
  invite: (answers: InternalUserInviteAnswers) => Promise<true | string>;
  addToProject: (member: InternalMember, projectId: string, roleCode: string, successMessage: string) => Promise<true | string>;
  currentUserId: string;
  changeStatus: (userId: string, nextStatus: "active" | "suspended" | "revoked", reason: string) => Promise<true | string>;
  changeProjectRole: (userId: string, projectId: string, roleCode: string, reason: string) => Promise<true | string>;
}) {
  const { language, text } = useLanguage();
  const localizedInternalUserInviteSchema = useMemo(() => createInternalUserInviteSchema(language), [language]);
  const [busy, setBusy] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [success, setSuccess] = useState("");
  const [activePanel, setActivePanel] = useState<"invite" | "pin" | "members">("invite");
  const [inviteStep, setInviteStep] = useState<1 | 2 | 3>(1);
  const [invited, setInvited] = useState({ email: "", portal: false });
  const [memberError, setMemberError] = useState("");
  const [memberNotice, setMemberNotice] = useState("");
  const [memberAction, setMemberAction] = useState<{ userId: string; nextStatus: "active" | "suspended" | "revoked"; reason: string } | null>(null);
  const [roleEdit, setRoleEdit] = useState<{ userId: string; projectId: string; roleCode: string; reason: string } | null>(null);
  const [projectAdd, setProjectAdd] = useState<{ userId: string; projectId: string; roleCode: string } | null>(null);
  const emptyInvite = { organizationId, displayName: "", email: "", roleCode: "", projectId: projects.some((project) => project.id === currentProjectId) ? currentProjectId : "" };
  const { register, handleSubmit, control, reset, trigger, getValues, formState: { errors } } = useForm<InternalUserInviteAnswers>({
    resolver: zodResolver(localizedInternalUserInviteSchema),
    defaultValues: emptyInvite,
  });
  const roleCode = useWatch({ control, name: "roleCode" });
  const displayName = useWatch({ control, name: "displayName" });
  const email = useWatch({ control, name: "email" });
  const projectId = useWatch({ control, name: "projectId" });
  const selectedRole = access?.roles.find((role) => role.code === roleCode);
  const selectedInviteProject = projects.find((project) => project.id === projectId);
  const isPortalRole = (code: string) => (portalPinRoles as readonly string[]).includes(code);
  // The portal roles come first: they show a client or contractor only what is shared.
  const projectRoles = (access?.roles.filter((role) => role.scope === "project") ?? [])
    .sort((left, right) => Number(isPortalRole(right.code)) - Number(isPortalRole(left.code)));
  /** A PIN account stays on the client or the contractor side of the portal; the database refuses anything else. */
  const rolesFor = (member: InternalMember, currentRoleCode = member.projectRoles[0]?.roleCode ?? "") => projectRoles.filter((role) =>
    !isPinAccountEmail(member.email) || (isPortalRole(role.code) && role.code.split("_")[0] === currentRoleCode.split("_")[0]));

  const submit = async (answers: InternalUserInviteAnswers) => {
    if (selectedRole?.scope === "project" && !answers.projectId) {
      setInviteError(text("Choose the project this user may access.", "Kies het project waarop deze gebruiker toegang krijgt."));
      return;
    }
    setBusy(true);
    setInviteError("");
    setSuccess("");
    const prepared = {
      ...answers,
      projectId: selectedRole?.scope === "organization" ? "" : answers.projectId,
    };
    const saved = await invite(prepared);
    if (saved === true) {
      setInvited({ email: answers.email, portal: isPortalRole(answers.roleCode) });
      setSuccess(text(`The personal invitation for ${answers.email} was sent.`, `De persoonlijke uitnodiging voor ${answers.email} is verzonden.`));
      reset(emptyInvite);
    } else {
      setInviteError(saved || text("The invitation was not sent. Try again.", "De uitnodiging is niet verzonden. Probeer het opnieuw."));
    }
    setBusy(false);
  };

  const continueInvite = async () => {
    setInviteError("");
    if (inviteStep === 1) {
      if (await trigger(["displayName", "email"])) setInviteStep(2);
      return;
    }
    if (selectedRole?.scope === "project" && !getValues("projectId")) {
      setInviteError(text("Choose the project this user may access.", "Kies het project waarop deze gebruiker toegang krijgt."));
      return;
    }
    if (await trigger(["roleCode", "projectId"])) setInviteStep(3);
  };

  const linkFirst = text(
    "Link this person to an organisation under Management, Portals. Until then the portal is empty.",
    "Koppel deze persoon aan een organisatie bij Beheer, Portalen. Tot die tijd is het portaal leeg.",
  );
  const startAnotherInvite = () => {
    setSuccess("");
    setInviteStep(1);
  };

  const requestClose = async () => {
    if ((displayName || email)
      && !(await askConfirm({ title: text("Close without saving?", "Sluiten zonder opslaan?"), action: text("Close", "Sluiten"), danger: true }))) return;
    close();
  };

  const confirmProjectAdd = async (member: InternalMember) => {
    if (!projectAdd?.projectId || !projectAdd.roleCode) return;
    setBusy(true);
    setMemberError("");
    setMemberNotice("");
    const name = member.displayName || member.email;
    const project = projects.find((item) => item.id === projectAdd.projectId)?.name ?? "";
    const success = text(`${name} now has access to ${project}.`, `${name} heeft nu toegang tot ${project}.`);
    const saved = await addToProject(member, projectAdd.projectId, projectAdd.roleCode, success);
    if (saved === true) {
      setProjectAdd(null);
      // The organisation is set per project, also for an account with a PIN.
      setMemberNotice(isPortalRole(projectAdd.roleCode) ? `${success} ${linkFirst}` : success);
    } else {
      setMemberError(saved || text("The project could not be added.", "Het project kon niet worden toegevoegd."));
    }
    setBusy(false);
  };

  const sendLinkAgain = async (member: InternalMember) => {
    setBusy(true);
    setMemberError("");
    setMemberNotice("");
    // The same mail as "Forgot password": the person sets a password and is then inside.
    const result = await client.auth.resetPasswordForEmail(member.email, { redirectTo: `${window.location.origin}/supervisie` });
    if (result.error) {
      setMemberError(/rate limit/i.test(result.error.message)
        ? text("Too many emails were requested. Try again later.", "Er zijn te veel e-mails aangevraagd. Probeer het later opnieuw.")
        : userFacingError(result.error, text));
    } else {
      setMemberNotice(text(`A new link was sent to ${member.email}.`, `Er is een nieuwe link gestuurd naar ${member.email}.`));
    }
    setBusy(false);
  };

  const confirmMemberAction = async () => {
    if (!memberAction || memberAction.reason.trim().length < 5) return;
    setBusy(true);
    setMemberError("");
    setMemberNotice("");
    const saved = await changeStatus(memberAction.userId, memberAction.nextStatus, memberAction.reason.trim());
    if (saved === true) {
      setMemberAction(null);
      setMemberNotice(text("Access status saved.", "Toegangsstatus opgeslagen."));
    } else {
      setMemberError(saved || text("The access status could not be changed.", "De toegangsstatus kon niet worden gewijzigd."));
    }
    setBusy(false);
  };

  const confirmProjectRole = async () => {
    if (!roleEdit || roleEdit.reason.trim().length < 5) return;
    setBusy(true);
    setMemberError("");
    setMemberNotice("");
    const saved = await changeProjectRole(roleEdit.userId, roleEdit.projectId, roleEdit.roleCode, roleEdit.reason.trim());
    if (saved === true) {
      setRoleEdit(null);
      setMemberNotice(text("Rights changed.", "Rechten gewijzigd."));
    } else {
      setMemberError(saved || text("The project rights could not be updated.", "De projectrechten konden niet worden aangepast."));
    }
    setBusy(false);
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) void requestClose(); }}>
      <section className="modal user-admin-modal" role="dialog" aria-modal="true" aria-labelledby="user-admin-title">
        <header className="modal-header">
          <div><h2 id="user-admin-title">{text("Users and access", "Gebruikers en toegang")}</h2></div>
          <button className="modal-close" type="button" onClick={() => void requestClose()} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>
        <div className="modal-body user-admin-body">
          <div className="user-admin-tabs ui-tabs" role="tablist" aria-label={text("User management", "Gebruikersbeheer")}>
            <button role="tab" aria-selected={activePanel === "invite"} className={activePanel === "invite" ? "active" : ""} type="button" onClick={() => setActivePanel("invite")}><UserPlus size={16} /> {text("Invite someone", "Iemand uitnodigen")}</button>
            <button role="tab" aria-selected={activePanel === "pin"} className={activePanel === "pin" ? "active" : ""} type="button" onClick={() => setActivePanel("pin")}><KeyRound size={16} /> {text("Name and PIN", "Naam en pincode")}</button>
            <button role="tab" aria-selected={activePanel === "members"} className={activePanel === "members" ? "active" : ""} type="button" onClick={() => setActivePanel("members")}><Users size={16} /> {text("Current access", "Huidige toegang")} <span>{access?.members.length ?? 0}</span></button>
          </div>
          {activePanel === "invite" ? <section className="invite-panel" aria-labelledby="invite-heading">
            <div className="invite-progress" aria-label={text(`Step ${inviteStep} of 3`, `Stap ${inviteStep} van 3`)}>
              {[text("Person", "Persoon"), text("Access", "Toegang"), text("Check", "Controleren")].map((label, index) => <span className={inviteStep >= index + 1 ? "active" : ""} key={label}><i>{inviteStep > index + 1 ? <Check size={12} /> : index + 1}</i>{label}</span>)}
            </div>
            <div className="section-heading"><UserPlus size={18} /><span><h3 id="invite-heading">{text("Invite project user", "Projectgebruiker uitnodigen")}</h3><p>{text("Invite a person", "Persoon uitnodigen")}</p></span></div>
            {success ? <div className="invite-success" role="status"><span><CheckCircle2 size={24} /></span><div><h3>{text("Invitation is on its way", "Uitnodiging is onderweg")}</h3><p>{text(`${invited.email} receives a link to set a password.`, `${invited.email} ontvangt een link om een wachtwoord in te stellen.`)}</p>{invited.portal ? <p>{linkFirst}</p> : null}<div className="button-row"><button className="ui-button ui-button--primary ui-button--md" type="button" onClick={startAnotherInvite}><UserPlus size={15} /> {text("Invite another", "Nog iemand uitnodigen")}</button><button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setActivePanel("members")}>{text("View access", "Toegang bekijken")} <ArrowRight size={14} /></button></div></div></div> : <form className={`invite-flow step-${inviteStep}`} onSubmit={handleSubmit(submit)} noValidate>
              <input type="hidden" {...register("organizationId")} />
              {inviteStep === 1 ? <div className="form-grid"><label className="form-field"><span>{text("Full name *", "Volledige naam *")}</span><input autoFocus autoComplete="name" placeholder={text("e.g. Jane Doe", "bijv. Jane Doe")} {...register("displayName")} />{errors.displayName ? <small className="field-error">{errors.displayName.message}</small> : null}</label><label className="form-field"><span>{text("Business email address *", "Zakelijk e-mailadres *")}</span><input type="email" autoComplete="email" placeholder="naam@bedrijf.com" {...register("email")} />{errors.email ? <small className="field-error">{errors.email.message}</small> : null}</label></div> : null}
              <label className="form-field"><span>{text("Role *", "Rol *")}</span><select {...register("roleCode")} disabled={!access?.roles.length}><option value="">{text("Choose a role", "Kies een rol")}</option><optgroup label={text("Project roles", "Projectrollen")}>{projectRoles.map((role) => <option value={role.code} key={role.id}>{role.name}</option>)}</optgroup><optgroup label={text("Organization roles", "Organisatierollen")}>{access?.roles.filter((role) => role.scope === "organization").map((role) => <option value={role.code} key={role.id}>{role.name}</option>)}</optgroup></select>{errors.roleCode ? <small className="field-error">{errors.roleCode.message}</small> : null}</label>
              {selectedRole ? <div className={`role-access-preview ${selectedRole.code === "external_guest" ? "restricted" : ""}`}><KeyRound size={16} /><span><strong>{selectedRole.name} · {selectedRole.scope === "project" ? text("this project only", "alleen dit project") : text("entire organization", "hele organisatie")}</strong>{roleAccess[selectedRole.code] ? <small>{text(...roleAccess[selectedRole.code])}</small> : null}</span></div> : null}
              {selectedRole?.scope === "project" ? <label className="form-field"><span>Project *</span><select {...register("projectId")}><option value="">{text("Choose a project", "Kies een project")}</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.code} · {project.name}</option>)}</select>{errors.projectId ? <small className="field-error">{errors.projectId.message}</small> : null}</label> : selectedRole ? <div className="scope-note"><ShieldCheck size={16} /><span><strong>{text("Organization-wide access", "Organisatiebrede toegang")}</strong><small>{text("This role applies to all current projects in the organization.", "Deze rol geldt voor alle huidige projecten binnen de organisatie.")}</small></span></div> : null}
              {inviteStep === 3 ? <><dl className="invite-summary"><div><dt>{text("Project user", "Projectgebruiker")}</dt><dd>{displayName}<small>{email}</small></dd></div><div><dt>{text("Role", "Rol")}</dt><dd>{selectedRole?.name}</dd></div><div><dt>{text("Access", "Toegang")}</dt><dd>{selectedRole?.scope === "organization" ? text("All projects in the organization", "Alle projecten in de organisatie") : selectedInviteProject ? `${selectedInviteProject.code} · ${selectedInviteProject.name}` : text("No project selected", "Geen project geselecteerd")}</dd></div></dl><div className="invitation-explainer"><ShieldCheck size={17} /><span><strong>{text("What happens next?", "Wat gebeurt hierna?")}</strong>{text("Access is limited to the scope above.", "Toegang is beperkt tot het bereik hierboven.")}</span></div></> : null}
              {inviteError ? <p className="access-message error full" role="alert">{inviteError}</p> : null}
              {/* The keys keep these two buttons apart: as one reused button, the click on Continue also sent the form. */}
              <div className="invite-actions">{inviteStep > 1 ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setInviteStep(inviteStep === 3 ? 2 : 1)}><ArrowLeft size={14} /> {text("Back", "Terug")}</button> : <span />}{inviteStep < 3 ? <button key="continue" className="ui-button ui-button--primary ui-button--md" type="button" disabled={loading || Boolean(loadError)} onClick={() => void continueInvite()}>{text("Continue", "Doorgaan")} <ArrowRight size={15} /></button> : <button key="send" className="ui-button ui-button--primary ui-button--md" type="submit" disabled={busy || loading || Boolean(loadError)}>{busy ? <Loader2 className="spin" size={15} /> : <UserPlus size={15} />}{text("Send invitation", "Uitnodiging versturen")}</button>}</div>
            </form>}
          </section> : null}

          {activePanel === "pin" ? <PinAccountPanel client={client} defaultProjectId={currentProjectId} organizationId={organizationId} projects={projects} changed={reload} /> : null}

          {activePanel === "members" ? <section className="internal-members" aria-labelledby="members-heading">
            <div className="member-list-heading"><span><h3 id="members-heading">{text("Project accounts", "Projectaccounts")}</h3><p>{text(`${access?.members.length ?? 0} account(s) with organization or project access`, `${access?.members.length ?? 0} account(s) met organisatie- of projecttoegang`)}</p></span>{loadError ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={reload}><RefreshCw size={15} aria-hidden="true" /> {text("Reload", "Opnieuw laden")}</button> : null}</div>
            {loading ? <div className="empty-list-state"><Loader2 className="spin" size={22} /><strong>{text("Loading accounts", "Accounts laden")}</strong></div> : null}
            {loadError ? <p className="access-message error" role="alert">{loadError}</p> : null}
            {memberError ? <p className="access-message error" role="alert">{memberError}</p> : null}
            {memberNotice ? <p className="access-message success" role="status">{memberNotice}</p> : null}
            {!loading && !loadError && access?.members.length === 0 ? <div className="empty-list-state"><Users size={22} /><strong>{text("No accounts yet", "Nog geen accounts")}</strong></div> : null}
            <div className="member-list">
              {access?.members.map((member) => {
                const roles = [
                  ...member.organizationRoles.map((role) => role.name),
                  ...member.projectRoles.map((role) => `${role.roleName} · ${role.projectName}`),
                ];
                const statusLabel = member.membershipStatus === "suspended" ? text("Suspended", "Opgeschort") : member.membershipStatus === "revoked" ? text("Revoked", "Ingetrokken") : member.accessStatus === "active" ? text("Active", "Actief") : text("Invited", "Uitgenodigd");
                const invitedOnly = member.membershipStatus === "active" && member.accessStatus === "invited" && !isPinAccountEmail(member.email);
                // A role in the organisation already covers every project; a paused account gets no new access.
                const openProjects = member.membershipStatus !== "active" || member.organizationRoles.length ? []
                  : projects.filter((project) => !member.projectRoles.some((role) => role.projectId === project.id));
                return <div className="member-access-card" key={member.userId}>
                  <article className="member-row">
                    <span className="avatar">{initials(member.displayName || member.email)}</span>
                    <span className="member-copy"><strong>{member.displayName || member.email}</strong><span>{isPinAccountEmail(member.email) ? text("Signs in with name and PIN", "Meldt zich aan met naam en pincode") : member.email}</span><small>{roles.join(" · ") || text("No role yet", "Nog geen rol")}</small></span>
                    <span className="member-access-controls"><span className={`task-status ui-status-badge ${member.membershipStatus === "active" && member.accessStatus === "active" ? "ui-status-badge--green" : ""}`}>{statusLabel}</span>{member.userId === currentUserId ? <small>{text("Own account", "Eigen account")}</small> : member.membershipStatus !== "revoked" ? <span>{member.membershipStatus === "suspended" ? <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => setMemberAction({ userId: member.userId, nextStatus: "active", reason: "" })}><RotateCcw size={15} aria-hidden="true" /> {text("Give access again", "Toegang teruggeven")}</button> : <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => setMemberAction({ userId: member.userId, nextStatus: "suspended", reason: "" })}><PauseCircle size={15} aria-hidden="true" /> {text("Suspend", "Opschorten")}</button>}<button className="ui-button ui-button--danger ui-button--md danger" type="button" disabled={busy} onClick={() => setMemberAction({ userId: member.userId, nextStatus: "revoked", reason: "" })}><Ban size={15} aria-hidden="true" /> {text("Revoke", "Intrekken")}</button></span> : null}</span>
                  </article>
                  {member.projectRoles.map((projectRole) => <div className="member-project-permission" key={`${member.userId}:${projectRole.projectId}:${projectRole.roleCode}`}>
                    <span><KeyRound size={14} /><span><strong>{projectRole.projectName}</strong><small>{projectRole.roleName}{roleAccess[projectRole.roleCode] ? ` · ${text(...roleAccess[projectRole.roleCode])}` : ""}</small></span></span>
                    {member.userId !== currentUserId ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setRoleEdit({ userId: member.userId, projectId: projectRole.projectId, roleCode: projectRole.roleCode, reason: "" })}><Pencil size={15} aria-hidden="true" /> {text("Edit rights", "Rechten aanpassen")}</button> : null}
                  </div>)}
                  {invitedOnly || openProjects.length ? <div className="member-extra-actions">
                    {invitedOnly ? <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => void sendLinkAgain(member)}><Mail size={15} aria-hidden="true" /> {text("Send link again", "Link opnieuw sturen")}</button> : null}
                    {openProjects.length ? <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => setProjectAdd({ userId: member.userId, projectId: openProjects.length === 1 ? openProjects[0].id : "", roleCode: "" })}><Plus size={15} aria-hidden="true" /> {text("Add to a project", "Aan een project toevoegen")}</button> : null}
                  </div> : null}
                  <SecondStepReset client={client} organizationId={organizationId} currentUserId={currentUserId} member={member} onDone={setMemberNotice} onError={setMemberError} />
                  {projectAdd?.userId === member.userId ? <div className="member-status-form">
                    <label className="form-field"><span>Project *</span><select value={projectAdd.projectId} onChange={(event) => setProjectAdd({ ...projectAdd, projectId: event.target.value })}><option value="">{text("Choose a project", "Kies een project")}</option>{openProjects.map((project) => <option value={project.id} key={project.id}>{project.code} · {project.name}</option>)}</select></label>
                    <label className="form-field"><span>{text("Role *", "Rol *")}</span><select value={projectAdd.roleCode} onChange={(event) => setProjectAdd({ ...projectAdd, roleCode: event.target.value })}><option value="">{text("Choose a role", "Kies een rol")}</option>{rolesFor(member).map((role) => <option value={role.code} key={role.id}>{role.name}</option>)}</select>{roleAccess[projectAdd.roleCode] ? <small className="form-helper">{text(...roleAccess[projectAdd.roleCode])}</small> : null}</label>
                    <div className="button-row"><button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setProjectAdd(null)}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || !projectAdd.projectId || !projectAdd.roleCode} onClick={() => void confirmProjectAdd(member)}><Plus size={15} aria-hidden="true" /> {text("Add to project", "Aan project toevoegen")}</button></div>
                  </div> : null}
                  {roleEdit?.userId === member.userId ? <div className="member-status-form role-editor"><label className="form-field"><span>{text("New project role", "Nieuwe projectrol")}</span><select value={roleEdit.roleCode} onChange={(event) => setRoleEdit({ ...roleEdit, roleCode: event.target.value })}>{rolesFor(member, roleEdit.roleCode).map((role) => <option value={role.code} key={role.id}>{role.name}</option>)}</select></label><label className="form-field"><span>{text("Reason for access change *", "Reden voor rechtenwijziging *")}</span><textarea rows={2} value={roleEdit.reason} onChange={(event) => setRoleEdit({ ...roleEdit, reason: event.target.value })} placeholder={text("At least 5 characters; kept in the history", "Minimaal 5 tekens; blijft in de geschiedenis staan")} /></label><div className="button-row"><button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setRoleEdit(null)}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || roleEdit.reason.trim().length < 5} onClick={() => void confirmProjectRole()}><Save size={14} /> {text("Save role", "Rol opslaan")}</button></div></div> : null}
                  {memberAction?.userId === member.userId ? <div className="member-status-form"><label className="form-field"><span>{text("Reason for", "Reden voor")} {memberAction.nextStatus === "active" ? text("reactivation", "heractivering") : memberAction.nextStatus === "suspended" ? text("suspension", "opschorting") : text("permanent revocation", "definitieve intrekking")} *</span><textarea rows={2} value={memberAction.reason} onChange={(event) => setMemberAction({ ...memberAction, reason: event.target.value })} placeholder={text("At least 5 characters; kept in the history", "Minimaal 5 tekens; blijft in de geschiedenis staan")} /></label>{memberAction.nextStatus === "revoked" ? <p className="access-message error">{text("This cannot be undone. Use Suspend for a pause.", "Dit kan niet ongedaan worden gemaakt. Gebruik Opschorten voor een pauze.")}</p> : null}<div className="button-row"><button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setMemberAction(null)}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button>{memberAction.nextStatus === "revoked"
                    ? <button className="ui-button ui-button--danger ui-button--md" type="button" disabled={busy || memberAction.reason.trim().length < 5} onClick={() => void confirmMemberAction()}><Ban size={15} aria-hidden="true" /> {text("Revoke access", "Toegang intrekken")}</button>
                    : memberAction.nextStatus === "suspended"
                      ? <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || memberAction.reason.trim().length < 5} onClick={() => void confirmMemberAction()}><PauseCircle size={15} aria-hidden="true" /> {text("Suspend access", "Toegang opschorten")}</button>
                      : <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || memberAction.reason.trim().length < 5} onClick={() => void confirmMemberAction()}><RotateCcw size={15} aria-hidden="true" /> {text("Give access again", "Toegang teruggeven")}</button>}</div></div> : null}
                </div>;
              })}
            </div>
          </section> : null}
        </div>
      </section>
    </div>
  );
}

/** A sign-off notification names the record but not its kind; the sign-off itself knows. */
async function notificationSourceType(client: SupabaseClient | null, sourceType: string | null, recordId: string) {
  if (sourceType !== "signoff" || !client) return sourceType;
  const { data } = await client.from("record_signoff_events").select("record_kind").eq("record_id", recordId).limit(1).maybeSingle();
  return data?.record_kind === "hse_event" ? "hse" : data?.record_kind ?? sourceType;
}

function ActionCreateModal({
  source,
  projectId,
  currentUserId,
  parties,
  employees,
  projectName,
  buildingName,
  buildings,
  defaultBuildingId,
  locationNodes,
  requiredLocationDepth,
  close,
  save,
}: {
  /** What the action follows from; its text can be changed before saving. */
  source: { shareId: string; title: string; description: string } | null;
  projectId: string;
  currentUserId: string;
  parties: ProjectParty[];
  employees: InternalMember[];
  projectName: string;
  buildingName: string;
  buildings: BuildingOption[];
  defaultBuildingId: string;
  locationNodes: ProjectLocationOption[];
  requiredLocationDepth: "building" | "floor" | "room" | "element";
  close: () => void;
  save: (answers: ProjectActionAnswers, buildingId: string, locationNodeId?: string) => Promise<boolean>;
}) {
  const { language, text } = useLanguage();
  const localizedActionSchema = useMemo(() => createProjectActionSchema(language), [language]);
  const [busy, setBusy] = useState(false);
  const [buildingId, setBuildingId] = useState(() => resolveDefaultBuildingId(buildings, defaultBuildingId));
  const [locationNodeId, setLocationNodeId] = useState("");
  const defaultParty = parties.find((party) => party.type === "contractor")?.id ?? parties[0]?.id ?? "";
  // Your own until you choose somebody: the first of the list is an arbitrary colleague, who would get the notification.
  const defaultEmployee = employees.some((employee) => employee.userId === currentUserId) ? currentUserId : "";
  const { register, handleSubmit, setValue, getValues, reset, control, formState: { errors } } = useForm<ProjectActionAnswers>({
    resolver: zodResolver(localizedActionSchema),
    defaultValues: {
      title: source?.title ?? "",
      description: source?.description ?? "",
      ownerPartyId: defaultParty,
      ownerUserId: defaultEmployee,
      dueAt: defaultActionDeadline(),
      priority: "normal",
    },
  });
  // The form can open before the parties have loaded; the default follows when they arrive.
  useEffect(() => {
    if (defaultParty && !getValues("ownerPartyId")) setValue("ownerPartyId", defaultParty);
  }, [defaultParty, getValues, setValue]);
  const actionTemplates: Array<Pick<ProjectActionAnswers, "title" | "description" | "priority">> = [
    { title: text("Complete unfinished work", "Onvolledig werk afronden"), description: text("Complete the remaining work and provide visible proof for verification.", "Rond het resterende werk af en lever zichtbaar bewijs voor verificatie."), priority: "normal" },
    { title: text("Repair visible defect", "Zichtbaar gebrek herstellen"), description: text("Repair the recorded defect and report it ready for CODECO verification.", "Herstel het vastgelegde gebrek en meld het gereed voor CODECO-verificatie."), priority: "high" },
    { title: text("Submit missing document", "Ontbrekend document aanleveren"), description: text("Submit the missing document or approved revision for project control.", "Lever het ontbrekende document of de goedgekeurde revisie aan voor projectcontrole."), priority: "normal" },
    { title: text("Correct unsafe condition", "Onveilige situatie corrigeren"), description: text("Correct the unsafe condition immediately and provide evidence of the measure.", "Corrigeer de onveilige situatie direct en lever bewijs van de maatregel."), priority: "critical" },
    { title: text("Finish and clean work area", "Werkzone afwerken en schoonmaken"), description: text("Finish the work and leave the work area clean and ready for inspection.", "Werk het onderdeel af en laat de werkzone schoon en gereed voor inspectie achter."), priority: "low" },
  ];
  const selectedActionTitle = useWatch({ control, name: "title" });
  const watchedAnswers = useWatch({ control });
  const autosave = useFormAutosave({
    // Its own draft per portal item: an older half-filled action must not replace the text of the source.
    id: source ? `form:action:${projectId}:${source.shareId}` : `form:action:${projectId}`,
    value: { answers: watchedAnswers, buildingId, locationNodeId },
    restore: (draft) => {
      reset({ ...getValues(), ...draft.answers } as ProjectActionAnswers);
      if (draft.buildingId) setBuildingId(draft.buildingId);
      setLocationNodeId(draft.locationNodeId ?? "");
    },
  });
  const applyTemplate = (template: Pick<ProjectActionAnswers, "title" | "description" | "priority">) => {
    setValue("title", template.title, { shouldDirty: true, shouldValidate: true });
    setValue("description", template.description, { shouldDirty: true, shouldValidate: true });
    setValue("priority", template.priority, { shouldDirty: true, shouldValidate: true });
  };
  // Both fields are required and stand in a closed block: a missing one opens it.
  const ownActionRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const block = ownActionRef.current;
    if (!block || block.open || !(errors.title || errors.description)) return;
    block.open = true;
    block.scrollIntoView({ block: "nearest" });
  }, [errors.title, errors.description]);
  const portalParty = ["contractor", "subcontractor"].includes(parties.find((party) => party.id === watchedAnswers.ownerPartyId)?.type ?? "");
  const locationMissing = buildingId !== ALL_BUILDINGS && requiredLocationDepth !== "building" && !locationNodeId;
  const submit = async (answers: ProjectActionAnswers) => {
    setBusy(true);
    const saved = await save(answers, buildingId, locationNodeId || undefined);
    if (saved) autosave.clear();
    setBusy(false);
  };
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="modal action-modal" role="dialog" aria-modal="true" aria-labelledby="action-create-title">
        <header className="modal-header">
          <div><h2 id="action-create-title">{text("Create central action", "Actie centraal aanmaken")}</h2><p>{projectName} · {buildingId === ALL_BUILDINGS ? text("All buildings", "Alle gebouwen") : buildings.find((building) => building.id === buildingId)?.name ?? buildingName}</p></div>
          <button className="modal-close" type="button" onClick={close} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>
        <form className="modal-body" onSubmit={handleSubmit(submit)} noValidate>
          <DraftNotice status={autosave.status} savedAt={autosave.savedAt} onDiscard={() => { autosave.discard(); reset(); setLocationNodeId(""); }} />
          <div className="form-grid two-columns">
            <div className="quick-issue-presets full" aria-label={text("Choose a standard action", "Kies een standaardactie")}>{actionTemplates.map((template) => <button className={selectedActionTitle === template.title ? "active" : ""} type="button" aria-pressed={selectedActionTitle === template.title} onClick={() => applyTemplate(template)} key={template.title}>{template.title}</button>)}</div>
            
            <details className="optional-text-entry full" ref={ownActionRef} open={source ? true : undefined}>
              <summary>{text("Different action", "Andere actie")}</summary>
              <div className="form-grid">
                <label className="form-field"><span>{text("Action *", "Actie *")}</span><input placeholder={text("What must demonstrably be completed?", "Wat moet aantoonbaar worden uitgevoerd?")} {...register("title")} />{errors.title ? <small className="field-error">{errors.title.message}</small> : null}</label>
                <label className="form-field"><span>{text("Context and acceptance criterion *", "Context en acceptatiecriterium *")}</span><textarea rows={4} {...register("description")} /><DictateButton onText={(transcript) => setValue("description", appendDictation(getValues("description") ?? "", transcript), { shouldDirty: true, shouldValidate: true })} />{errors.description ? <small className="field-error">{errors.description.message}</small> : null}</label>
              </div>
            </details>
            <BuildingPicker id="action-building" buildings={buildings} value={buildingId} onChange={(next) => { setBuildingId(next); setLocationNodeId(""); }} allowAll />
            {buildingId !== ALL_BUILDINGS ? <LocationPicker id="action-location" nodes={locationNodes} buildingId={buildingId} value={locationNodeId} onChange={setLocationNodeId} requiredDepth={requiredLocationDepth} /> : null}
            <label className="form-field"><span>{text("Responsible party *", "Verantwoordelijke partij *")}</span><select {...register("ownerPartyId")} disabled={parties.length === 0}><option value="">{text("Choose party", "Kies partij")}</option>{parties.map((party) => <option value={party.id} key={party.id}>{party.name}</option>)}</select>{errors.ownerPartyId ? <small className="field-error">{errors.ownerPartyId.message}</small> : null}{portalParty ? <small className="form-helper">{text("If this company has a portal account, it sees this action, including the context, right away.", "Heeft dit bedrijf een portaalaccount, dan ziet het deze actie met de context meteen.")}</small> : null}</label>
            <label className="form-field"><span>{text("Assigned company employee", "Toegewezen bedrijfsmedewerker")}</span><select {...register("ownerUserId")} disabled={employees.length === 0}><option value="">{text("Not assigned yet", "Nog niet toegewezen")}</option>{employees.map((employee) => <option value={employee.userId} key={employee.userId}>{employee.displayName || employee.email} · {[...employee.organizationRoles.map((role) => role.name), ...employee.projectRoles.filter((role) => role.projectId).map((role) => role.roleName)][0] ?? text("Employee", "Medewerker")}</option>)}</select>{errors.ownerUserId ? <small className="field-error">{errors.ownerUserId.message}</small> : null}{employees.length === 0 ? <small className="form-helper">{text("No active employees in this project yet. The action stays with you until one is assigned.", "Nog geen actieve medewerkers in dit project. De actie blijft bij jou tot er iemand is toegewezen.")}</small> : null}</label>
            <div className="form-field"><label htmlFor="action-deadline">Deadline *</label><input id="action-deadline" type="datetime-local" {...register("dueAt")} />{errors.dueAt ? <small className="field-error">{errors.dueAt.message}</small> : null}<span className="period-date-presets">{[[0, text("Today", "Vandaag")], [1, text("Tomorrow", "Morgen")], [3, text("3 days", "3 dagen")], [7, text("7 days", "7 dagen")]].map(([days, label]) => <button type="button" onClick={() => setValue("dueAt", actionDeadlineFromToday(Number(days)), { shouldDirty: true, shouldValidate: true })} key={String(label)}>{label}</button>)}</span></div>
            <label className="form-field"><span>{text("Priority", "Prioriteit")}</span><select {...register("priority")}><option value="low">{text("Low", "Laag")}</option><option value="normal">{text("Medium", "Middel")}</option><option value="high">{text("High", "Hoog")}</option><option value="critical">{text("Critical", "Kritiek")}</option></select></label>
          </div>
          <FormErrors errors={errors} />
          {parties.length === 0
            ? <p className="form-helper">{text("This project has no parties yet. Add one before assigning an action.", "Dit project heeft nog geen partijen. Voeg er een toe voordat je een actie toewijst.")}</p>
            : locationMissing ? <p className="form-helper">{text("Choose the exact location to save this action.", "Kies de exacte locatie om deze actie op te slaan.")}</p> : null}
          <div className="modal-actions">
            {/* Cancel closes the form. "Back" used to open a hidden sheet of record types that
                each already have a workspace tile. */}
            <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={close}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button>
            <button className="ui-button ui-button--primary ui-button--md" type="submit" disabled={busy || parties.length === 0 || locationMissing}>{busy ? <Loader2 className="spin" size={14} /> : <Save size={14} />} {text("Save and assign", "Opslaan en toewijzen")}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function ActionDetailModal({
  action,
  canMove,
  canVerify,
  loadUpdates,
  partyName,
  locationNodes,
  updates: recentUpdates,
  portalPanel,
  close,
  transition,
}: {
  action: ProjectAction;
  /** The database lets the assigned person and whoever manages actions change the status. */
  canMove: boolean;
  /** Verifying is for whoever manages actions. */
  canVerify: boolean;
  loadUpdates: () => Promise<ActionUpdate[]>;
  partyName: string;
  locationNodes: ProjectLocationOption[];
  updates: ActionUpdate[];
  portalPanel?: React.ReactNode;
  close: () => void;
  transition: (nextStatus: ProjectAction["status"], note: string) => Promise<boolean>;
}) {
  const { language, locale, text } = useLanguage();
  const statusLabels = language === "en" ? actionStatusLabelsEnglish : actionStatusLabels;
  const [busy, setBusy] = useState(false);
  const nextStatus = nextActionStatus[action.status];
  // The project loads only the newest updates of all actions together; an older action reads its own.
  const ownUpdates = useQuery({ queryKey: ["project-day", "action-updates", action.id, action.status, recentUpdates.length], queryFn: loadUpdates });
  const updates = ownUpdates.data ?? recentUpdates;
  const localizedTransitionSchema = useMemo(() => createActionTransitionSchema(language), [language]);
  const { register, handleSubmit, reset, setValue, getValues, control, formState: { errors } } = useForm<ActionTransitionAnswers>({
    resolver: zodResolver(localizedTransitionSchema),
    defaultValues: { note: "" },
  });
  const submit = async ({ note }: ActionTransitionAnswers) => {
    if (!nextStatus) return;
    setBusy(true);
    const saved = await transition(nextStatus, note);
    if (saved) { autosave.discard(); reset(); }
    setBusy(false);
  };
  const dueAt = action.due_at
    ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short", timeZone: "America/Paramaribo" }).format(new Date(action.due_at))
    : text("No deadline", "Geen deadline");
  const transitionChoices: Partial<Record<ProjectAction["status"], string[]>> = {
    accepted: [text("Action received and scheduled.", "Actie ontvangen en ingepland."), text("Action accepted; required resources are available.", "Actie geaccepteerd; benodigde middelen zijn beschikbaar.")],
    in_progress: [text("Execution has started.", "Uitvoering is gestart."), text("Work is in progress according to plan.", "Werk is volgens planning in uitvoering.")],
    ready_for_verification: [text("Work completed and ready for verification.", "Werk uitgevoerd en gereed voor verificatie."), text("Measure completed; evidence is available.", "Maatregel uitgevoerd; bewijs is beschikbaar.")],
    verified: [text("Work checked and accepted.", "Werk gecontroleerd en akkoord."), text("Checked: the work is done as agreed.", "Gecontroleerd: het werk is gedaan zoals afgesproken.")],
  };
  const note = useWatch({ control, name: "note" });
  const maySet = canMove && (nextStatus !== "verified" || canVerify);
  const ownNoteRef = useRef<HTMLDetailsElement>(null);
  // One draft per step: a note for "accepted" says nothing about "ready for verification".
  const autosave = useFormAutosave({
    id: `form:action-note:${action.id}:${nextStatus}`,
    value: { note },
    enabled: Boolean(nextStatus) && maySet,
    restore: (draft) => {
      setValue("note", draft.note);
      if (ownNoteRef.current && nextStatus && !transitionChoices[nextStatus]?.includes(draft.note)) ownNoteRef.current.open = true;
    },
  });
  useEffect(() => {
    if (errors.note && ownNoteRef.current) ownNoteRef.current.open = true;
  }, [errors.note]);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="modal action-detail-modal" role="dialog" aria-modal="true" aria-labelledby="action-detail-title">
        <header className="modal-header">
          <div><p className="record-number">{action.action_number}</p><h2 id="action-detail-title">{action.title}</h2><p>{partyName}{action.location_node_id ? ` · ${locationBreadcrumb(locationNodes, action.location_node_id)}` : ""} · {text("deadline", "deadline")} {dueAt}</p></div>
          <button className="modal-close" type="button" onClick={close} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>
        <div className="modal-body action-detail-body">
          <div className="action-detail-summary">
            <span className={`task-status ui-status-badge ${action.priority === "critical" ? "ui-status-badge--red" : ""}`}>{priorityText(action.priority, text)}</span>
            <span className={`task-status ui-status-badge ${action.status === "verified" ? "ui-status-badge--green" : ""}`}>{statusLabels[action.status]}</span>
            <p>{action.description}</p>
          </div>
          <div className="action-status-flow" aria-label={text("Action status", "Actiestatus")}>
            {(["open", "accepted", "in_progress", "ready_for_verification", "verified"] as ProjectAction["status"][]).map((status) => {
              const order = ["open", "accepted", "in_progress", "ready_for_verification", "verified"];
              const reached = order.indexOf(status) <= order.indexOf(action.status);
              return <span className={reached ? "reached" : ""} key={status}><i />{statusLabels[status]}</span>;
            })}
          </div>
          <section className="action-history">
            <h3>{text("History", "Historie")}</h3>
            {updates.length === 0 ? <p>{ownUpdates.isLoading ? text("Loading history…", "Historie laden…") : text("No history yet.", "Nog geen historie.")}</p> : updates.map((update) => (
              <article key={update.id}><span className="timeline-dot" /><div><strong>{update.update_type === "status" && update.to_status ? statusLabels[update.to_status as ProjectAction["status"]] : text("Created", "Aangemaakt")}</strong><p>{update.message}</p><time>{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "America/Paramaribo" }).format(new Date(update.created_at))}</time></div></article>
            ))}
          </section>
          {nextStatus && !maySet ? (
            <p className="form-helper">{nextStatus === "verified"
              ? text("Someone who manages actions checks the work and closes this action.", "Iemand die acties beheert controleert het werk en sluit deze actie.")
              : text("Only the assigned person or someone who manages actions can change the status.", "Alleen de toegewezen persoon of iemand die acties beheert kan de status wijzigen.")}</p>
          ) : nextStatus ? (
            <form className="action-transition-form" onSubmit={handleSubmit(submit)} noValidate>
              <DraftNotice status={autosave.status} savedAt={autosave.savedAt} onDiscard={() => { autosave.discard(); reset(); }} />
              <p className="form-helper">{text("Choose a note first, then change the status.", "Kies eerst een notitie en wijzig dan de status.")}</p>
              <div className="quick-issue-presets" aria-label={text("Choose a standard status note", "Kies een standaard statusnotitie")}>{(transitionChoices[nextStatus] ?? []).map((choice) => <button className={note === choice ? "active" : ""} type="button" aria-pressed={note === choice} onClick={() => setValue("note", choice, { shouldDirty: true, shouldValidate: true })} key={choice}>{choice}</button>)}</div>
              {errors.note ? <small className="field-error">{text("Choose a standard status note or enter a different note.", "Kies een standaard statusnotitie of voer een andere notitie in.")}</small> : null}
              <details className="optional-text-entry" ref={ownNoteRef}>
                <summary>{text("Different status note", "Andere statusnotitie")}</summary>
                <label className="form-field"><span>{nextStatus === "verified" ? text("Verification note *", "Verificatienotitie *") : text("Execution note *", "Uitvoeringsnotitie *")}</span><textarea rows={3} {...register("note")} /><DictateButton onText={(transcript) => setValue("note", appendDictation(getValues("note") ?? "", transcript), { shouldDirty: true, shouldValidate: true })} />{errors.note ? <small className="field-error">{errors.note.message}</small> : null}</label>
              </details>
              <button className="ui-button ui-button--primary ui-button--md" type="submit" disabled={busy}>{busy ? <Loader2 className="spin" size={14} /> : <ArrowRight size={14} />} {text(`Set to ${statusLabels[nextStatus].toLowerCase()}`, `Zet op ${statusLabels[nextStatus].toLowerCase()}`)}</button>
            </form>
          ) : <p className="action-complete-note"><CheckCircle2 size={16} /> {action.status === "verified" ? text("This action has been formally verified and closed.", "Deze actie is formeel geverifieerd en gesloten.") : text("This action was cancelled and remains visible in the history.", "Deze actie is geannuleerd en blijft in de historie zichtbaar.")}</p>}
          {portalPanel}
        </div>
      </section>
    </div>
  );
}

/**
 * Signing out while work is still waiting on this device. Keeping it is the default and the
 * safe choice: it stays tied to this account and is invisible to anyone else who signs in here.
 * Half-filled forms are counted too; they are never sent by themselves. Discarding is possible but is spelled out.
 */
function SignOutDialog({
  unsent,
  busy,
  close,
  signOut,
}: {
  unsent: number;
  busy: boolean;
  close: () => void;
  signOut: (discardUnsent: boolean) => void;
}) {
  const { text } = useLanguage();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && !busy && close()}>
      <section className="modal sign-out-modal" role="alertdialog" aria-modal="true" aria-labelledby="sign-out-title" aria-describedby="sign-out-copy">
        <header className="modal-header">
          <div>
            <h2 id="sign-out-title">{text("Sign out with unsent work?", "Afmelden met niet-verstuurd werk?")}</h2>
            <p id="sign-out-copy">{text(`${unsent} item(s) on this device ${unsent === 1 ? "is" : "are"} not sent or not finished yet. Project data is removed when you sign out. This work stays here, hidden from others, until you sign in again.`, `${unsent} item(s) op dit apparaat ${unsent === 1 ? "is" : "zijn"} nog niet verstuurd of niet af. Projectgegevens worden verwijderd als je je afmeldt. Dit werk blijft hier staan, onzichtbaar voor anderen, tot je je weer aanmeldt.`)}</p>
          </div>
          <button className="modal-close" type="button" onClick={close} disabled={busy} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>
        {confirmDiscard ? (
          <div className="modal-body">
            <p className="field-error" role="alert">{text(
              `${unsent} unsent item(s) will be deleted permanently. This work exists nowhere else and cannot be recovered.`,
              `Definitief verwijderen: ${unsent} niet-verstuurd(e) item(s). Dit werk bestaat nergens anders en kan niet worden hersteld.`,
            )}</p>
          </div>
        ) : null}
        <footer className="modal-actions">
          {confirmDiscard ? (
            <>
              <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => setConfirmDiscard(false)}><ArrowLeft size={15} aria-hidden="true" /> {text("Back", "Terug")}</button>
              <button className="ui-button ui-button--danger ui-button--md" type="button" disabled={busy} onClick={() => signOut(true)}>{busy ? <Loader2 className="spin" size={15} /> : <Trash2 size={15} />} {text("Delete and sign out", "Verwijderen en afmelden")}</button>
            </>
          ) : (
            <>
              <button className="ui-button ui-button--danger ui-button--md" type="button" disabled={busy} onClick={() => setConfirmDiscard(true)}><Trash2 size={15} aria-hidden="true" /> {text("Discard unsent work…", "Niet-verstuurd werk weggooien…")}</button>
              <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={close}><ShieldCheck size={15} aria-hidden="true" /> {text("Stay signed in", "Aangemeld blijven")}</button>
              <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => signOut(false)}>{busy ? <Loader2 className="spin" size={15} /> : <LogOut size={15} />} {text("Keep work and sign out", "Werk bewaren en afmelden")}</button>
            </>
          )}
        </footer>
      </section>
    </div>
  );
}

/**
 * Switching project without leaving the workspace first. The sidebar card, the header on
 * a phone and the "more" drawer all open this list, so the question "which project am I
 * in, and how do I get to the other one?" has the same answer everywhere.
 */
function ProjectSwitcherModal({
  projects,
  activeProjectId,
  close,
  chooseProject,
  openProjectOverview,
}: {
  projects: ProjectContext[];
  activeProjectId: string;
  close: () => void;
  chooseProject: (project: ProjectContext) => void;
  openProjectOverview: () => void;
}) {
  const { text } = useLanguage();
  const [term, setTerm] = useState("");
  // A search box only earns its place once the list stops fitting on a phone screen.
  const searchable = projects.length > 5;
  const needle = term.trim().toLowerCase();
  const matches = needle
    ? projects.filter((project) => [project.name, project.code, project.location, project.client]
      .some((field) => String(field ?? "").toLowerCase().includes(needle)))
    : projects;

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="modal project-switcher-modal" role="dialog" aria-modal="true" aria-labelledby="switch-project-title">
        <header className="modal-header">
          <div>
            <h2 id="switch-project-title">{text("Switch project", "Van project wisselen")}</h2>
          </div>
          <button className="modal-close" type="button" onClick={close} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>
        <div className="modal-body">
          {searchable ? (
            <label className="project-switcher-search">
              <Search size={15} />
              <input
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder={text("Search by name, code or location", "Zoek op naam, code of locatie")}
                aria-label={text("Search projects", "Projecten zoeken")}
              />
            </label>
          ) : null}
          <div className="project-switcher-list">
            {matches.map((project) => {
              const active = project.id === activeProjectId;
              return (
                <button
                  className={`project-switcher-row ${active ? "active" : ""}`}
                  type="button"
                  key={project.id}
                  aria-current={active ? "true" : undefined}
                  onClick={() => {
                    if (active) {
                      close();
                      return;
                    }
                    chooseProject(project);
                  }}
                >
                  <span className="project-switcher-icon">{active ? <Check size={17} /> : <Building2 size={17} />}</span>
                  <span className="project-switcher-copy">
                    <strong>{project.name}</strong>
                    <small><MapPin size={12} /> {project.location}</small>
                    <small className="project-switcher-meta">
                      {project.code} · {project.buildings.length} {project.buildings.length === 1 ? text("building", "gebouw") : text("buildings", "gebouwen")}{project.openIssues ? ` · ${project.openIssues} ${project.openIssues === 1 ? text("open follow-up", "open opvolgpunt") : text("open follow-ups", "open opvolgpunten")}` : ""}
                    </small>
                  </span>
                  <span className="project-switcher-state">
                    {active ? text("Current", "Huidig") : <ArrowRight size={15} />}
                  </span>
                </button>
              );
            })}
            {matches.length === 0 ? (
              <p className="project-switcher-empty">{text("No project matches your search.", "Geen project komt overeen met je zoekopdracht.")}</p>
            ) : null}
          </div>
          <button className="ui-button ui-button--secondary ui-button--md project-switcher-overview" type="button" onClick={openProjectOverview}>
            <LayoutDashboard size={15} /> {text("All my projects", "Al mijn projecten")}
          </button>
        </div>
      </section>
    </div>
  );
}

function ManageBuildingsModal({
  buildings,
  close,
  canAddBuilding,
  addBuilding,
  floors = [],
  addFloors,
}: {
  buildings: BuildingContext[];
  close: () => void;
  canAddBuilding: boolean;
  /** True when the building was added; otherwise false or the reason it was refused. */
  addBuilding: (input: { code: string; name: string; description: string }) => Promise<boolean | string>;
  /** The floors of the project's buildings, to give a new building the same ones. */
  floors?: ProjectLocationOption[];
  addFloors?: (buildingId: string, floors: ProjectLocationOption[]) => Promise<boolean | string>;
}) {
  const { text } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [buildingError, setBuildingError] = useState("");
  /** The code of the building just added: it has no floors yet. */
  const [added, setAdded] = useState("");
  const [floorsAdded, setFloorsAdded] = useState(false);
  const newBuilding = buildings.find((building) => added && building.code.toUpperCase() === added);
  const example = buildings.find((building) => building.id !== newBuilding?.id && floors.some((floor) => floor.building_id === building.id));

  const copyLevels = async () => {
    if (!newBuilding || !example || !addFloors) return;
    setBusy(true);
    setBuildingError("");
    const saved = await addFloors(newBuilding.id, floors.filter((floor) => floor.building_id === example.id));
    setBusy(false);
    if (typeof saved === "string") setBuildingError(saved);
    else if (saved) setFloorsAdded(true);
  };

  const submit = async () => {
    if (code.trim().length < 1 || name.trim().length < 2) return;
    setBusy(true);
    setBuildingError("");
    setAdded("");
    setFloorsAdded(false);
    const saved = await addBuilding({ code: code.trim(), name: name.trim(), description: description.trim() });
    setBusy(false);
    if (typeof saved === "string") {
      setBuildingError(saved);
      return;
    }
    if (saved) {
      setCode("");
      setName("");
      setDescription("");
      setAdded(code.trim().toUpperCase());
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="manage-buildings-title">
        <header className="modal-header">
          <div>
            <h2 id="manage-buildings-title">{text("Buildings in this project", "Gebouwen in dit project")}</h2>
          </div>
          <button className="modal-close" type="button" onClick={close} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>
        <div className="modal-body">
          <div className="building-selection-grid">
            {buildings.map((building) => (
              <div className="building-selection-card" key={building.id}>
                <span className="building-selection-copy"><strong>{building.code ? `${building.code} · ` : ""}{building.name}</strong><small>{building.description === "Projectgebouw" ? text("Project building", "Projectgebouw") : building.description}</small></span>
              </div>
            ))}
          </div>
          {canAddBuilding ? <details className="optional-text-entry full">
            <summary>{text("Add a new building", "Nieuw gebouw toevoegen")}</summary>
            <div className="form-grid two-columns">
              <label className="form-field"><span>{text("Building code *", "Gebouwcode *")}</span><input value={code} onChange={(event) => { setCode(event.target.value); setBuildingError(""); }} placeholder={text("e.g. TOWER-B", "bijv. TOREN-B")} /></label>
              <label className="form-field"><span>{text("Building name *", "Gebouwnaam *")}</span><input value={name} onChange={(event) => setName(event.target.value)} /></label>
              <label className="form-field wide"><span>{text("Description", "Omschrijving")}</span><input value={description} onChange={(event) => setDescription(event.target.value)} /></label>
            </div>
            {buildingError ? <p className="field-error" role="alert">{buildingError}</p> : null}
            {added ? <p className="access-message success" role="status">{floorsAdded
              ? text("Building and levels added.", "Gebouw en verdiepingen toegevoegd.")
              : text("Building added. Now add its levels under Management → Project setup.", "Gebouw toegevoegd. Voeg nu de verdiepingen toe bij Beheer → Projectinrichting.")}</p> : null}
            {newBuilding && example && addFloors && !floorsAdded ? <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => void copyLevels()}><Copy size={15} aria-hidden="true" /> {text(`Use the same levels as ${example.name}`, `Zelfde verdiepingen als ${example.name}`)}</button> : null}
            <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || code.trim().length < 1 || name.trim().length < 2} onClick={() => void submit()}>{busy ? <Loader2 className="spin" size={15} /> : <Plus size={15} />} {text("Add building", "Gebouw toevoegen")}</button>
          </details> : null}
        </div>
      </section>
    </div>
  );
}

function ReportModal({
  close,
  entries,
  attendanceTotal,
  criticalFindings,
  reportNumber,
  reportStatus,
  dailyCloseoutAnswers,
  buildings,
  startChecks,
  closeouts,
  currentBuildingName,
  openDayLog,
  openProjectStart,
  onDownload,
  onDownloadDocx,
  onSubmit,
}: {
  close: () => void;
  /** Today's records; null while they could not be read, so no count is shown. */
  entries: TimelineEntry[] | null;
  attendanceTotal: number;
  /** Open critical findings of the project, from the records; undefined when it is not known. */
  criticalFindings?: number;
  reportNumber: string;
  reportStatus: string;
  dailyCloseoutAnswers: DailyCloseoutAnswers | null;
  buildings: BuildingContext[];
  startChecks: Array<Record<string, unknown>>;
  closeouts: Array<Record<string, unknown>>;
  /** The building the day log row speaks about. */
  currentBuildingName: string;
  /** The one form that completes the day closeout. */
  openDayLog: () => void;
  /** The start of the day: weather and working hours, for every building. */
  openProjectStart: () => void;
  onDownload: () => void | Promise<void>;
  onDownloadDocx: () => void | Promise<void>;
  onSubmit: () => void | Promise<void>;
}) {
  const { text } = useLanguage();
  const buildingsMissing = buildings.filter((building) => !startChecks.some((row) => row.building_id === building.id) || !closeouts.some((row) => row.building_id === building.id));
  // What is missing decides where "Complete" leads: the start of the day first, then the day log.
  const startMissing = buildings.some((building) => !startChecks.some((row) => row.building_id === building.id));
  // Only what can actually be missing is a check. The HSE check and tomorrow's plan used to
  // stand here as two more rows for the same day log, and two rows were always green.
  const checks = [
    {
      title: `${text("Day log", "Daglog")}${buildings.length > 1 && currentBuildingName ? ` · ${currentBuildingName}` : ""}`,
      detail: !dailyCloseoutAnswers
        ? text("Not completed yet", "Nog niet ingevuld")
        : dailyCloseoutAnswers.tomorrowPlan
          ? text("Confirmed", "Bevestigd")
          : text("Plan for tomorrow missing", "Planning voor morgen ontbreekt"),
      complete: Boolean(dailyCloseoutAnswers?.tomorrowPlan),
      open: openDayLog,
    },
    {
      title: text("Start check and closeout for every building", "Projectstart en dagafsluiting per gebouw"),
      detail: buildingsMissing.length === 0 ? text("All buildings", "Alle gebouwen") : text(`Still missing for: ${buildingsMissing.map((building) => building.name).join(", ")}`, `Nog niet compleet voor: ${buildingsMissing.map((building) => building.name).join(", ")}`),
      complete: buildingsMissing.length === 0,
      open: (startMissing ? openProjectStart : openDayLog) as (() => void) | undefined,
    },
  ];
  const missing = checks.filter((check) => !check.complete).length;
  const submitted = !["draft", "in_progress", "returned"].includes(reportStatus);
  const [submitting, setSubmitting] = useState(false);
  const submit = async () => {
    setSubmitting(true);
    try { await onSubmit(); } finally { setSubmitting(false); }
  };
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="modal report-modal" role="dialog" aria-modal="true" aria-labelledby="report-title">
        <header className="modal-header">
          <div><h2 id="report-title">{text("Check report", "Rapport controleren")}</h2><p>{reportNumber} · {submitted ? statusText(reportStatus, text) : reportStatus === "returned" ? text("Returned for correction", "Teruggestuurd voor correctie") : text("draft version", "conceptversie")}</p></div>
          <button className="modal-close" type="button" onClick={close} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>
        <div className="modal-body">
          <div className="report-check-list">
            {checks.map((check) => (
              <div className="report-check-row" key={check.title}>
                <span className={`report-check-state ${check.complete ? "complete" : "missing"}`}>{check.complete ? <Check size={15} /> : <AlertTriangle size={15} />}</span>
                <span className="report-check-copy"><strong>{check.title}</strong><span>{check.detail}</span></span>
                {check.complete || !check.open
                  ? <span className="report-check-label">{check.complete ? text("Complete", "Compleet") : text("Missing", "Ontbreekt")}</span>
                  : <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={check.open}><Pencil size={15} aria-hidden="true" /> {text("Fill in", "Aanvullen")}</button>}
              </div>
            ))}
          </div>
          {/* What the report will say, as recorded. This used to be an editable box whose text
              was never saved anywhere. */}
          <div className="report-summary-box">
            <strong>{text("In this report", "In dit rapport")}</strong>
            <p>{[
              `${attendanceTotal} ${attendanceTotal === 1 ? text("person", "persoon") : text("people", "personen")}`,
              ...(entries ? [
                `${entries.length} ${text("daily records", "dagregistraties")}`,
                `${entries.filter((entry) => entry.kind === "inspection").length} ${text("inspections", "inspecties")}`,
              ] : []),
              ...(criticalFindings === undefined ? [] : [`${criticalFindings} ${text("open critical", "open kritiek")}`]),
            ].join(" · ")}</p>
            {dailyCloseoutAnswers?.daySummary ? <p>{dailyCloseoutAnswers.daySummary}</p> : null}
          </div>
          {submitted ? null : <p className="form-helper">{missing
            ? text("Fill in what is missing. Then you can download and submit.", "Vul aan wat ontbreekt. Daarna kun je downloaden en indienen.")
            : text("The reviewer gets this report. Once it is approved, the day can no longer be changed.", "De beoordelaar krijgt dit rapport. Na goedkeuring kan de dag niet meer worden gewijzigd.")}</p>}
          <div className="modal-actions">
            <span className={`report-check-status ${missing ? "is-incomplete" : "is-complete"}`}>{missing ? text(`${missing} item(s) still need completion`, `${missing} onderdeel${missing > 1 ? "en" : ""} nog aanvullen`) : text("All checks passed", "Alle controles geslaagd")}</span>
            <div className="report-action-buttons">
              <ReportDownloadButtons disabled={missing > 0} onDownloadPdf={onDownload} onDownloadWord={onDownloadDocx} />
              <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={missing > 0 || submitted || submitting} onClick={() => void submit()}>{submitted ? text("Submitted", "Ingediend") : text("Ready for review", "Klaar voor beoordeling")} {submitting ? <Loader2 className="spin" size={14} /> : <ArrowRight size={14} />}</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
