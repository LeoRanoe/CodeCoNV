"use client";

import { askConfirm, askText } from "@/app/ask-dialog";
import { isOnSiteWorkforce } from "@/lib/forms/workforce.mjs";

import { SectionNav } from "@/app/section-nav";

import {
  Trash2,
  AlertTriangle,
  Archive,
  ArrowLeft,
  Building2,
  ChevronDown,
  ArrowRight,
  Camera,
  CalendarDays,
  ClipboardList,
  FilePlus2,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  CloudSun,
  Construction,
  Copy,
  DatabaseBackup,
  Download,
  FileCheck2,
  FileText,
  FolderOpen,
  HardDrive,
  HeartPulse,
  KeyRound,
  Leaf,
  Link2,
  Loader2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  PackageCheck,
  PersonStanding,
  Plus,
  RotateCcw,
  Save,
  ScrollText,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Mail,
  Smartphone,
  Users,
  Upload,
  WifiOff,
  Wrench,
  X,
  Ban,
  Check,
  ChevronsUpDown,
  Eraser,
  Eye,
  Filter,
  ListChecks,
  PenLine,
  TrendingUp,
  Undo2,
  UserPlus,
  Pencil,
  Home,
  Share2,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import NextImage from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { AgreementSignatureFields, agreementRecordDetails, agreementSignatureDetails, agreementSummaryLine, emptyAgreementRecord, emptyAgreementSignature } from "@/app/agreement-signature";
import { ALL_BUILDINGS, BuildingMultiPicker, BuildingPicker, resolveDefaultBuildingId, type BuildingOption } from "@/app/building-picker";
import { readChecklistFile } from "@/lib/checklists/import-checklist.mjs";
import { appendDictation, DictateButton, inputWithMicStyle, micInputStyle } from "@/app/dictate-button";
import { RecordBuildingsField, RecordFormSection, RecordFormShell, RecordSignatureField } from "@/app/forms/record-form-shell";
import { MoreActions } from "@/app/forms/more-actions";
import { plainWord, type PlainWordKey } from "@/lib/plain-words";
import { ListSearch, NothingFound, RecordList, SavedRecordsFold, searchableFrom } from "@/app/forms/record-list";
import { findingStages, isHseIncident, matchesWords, mayEditRecord, mayWithdrawRecord, registerState, type ManagedRecordKind } from "@/lib/records/record-rules";
import { ContractorSignatureField, RecordSignatures, clientSignatureDetails, clientSignatureFrom, contractorSignatureDetails, contractorSignatureFrom, emptyContractorSignature, type ContractorSignatureValue } from "@/app/forms/contractor-signature";
import { loadPortalSnapshot, shareToPortal, type PortalShare } from "@/lib/portal/portal-data";
import { SpecFields, SpecLinkChips } from "@/app/forms/spec-fields";
import { SheetCard } from "@/app/forms/sheet-card";
import { AutoBarDate, FormAutoBar, autoBarItems } from "@/app/forms/form-auto-bar";
import { fileProblem, formCodes, nextRecordId, suggestTitle, titleFollowsSuggestion } from "@/lib/forms/record-defaults.mjs";
import { AttachmentButtons } from "@/app/forms/attachment-buttons";
import { WorkspaceSpecDirectory } from "@/app/forms/workspace-spec-directory";
import { SpecConfigurationPanel } from "@/app/forms/spec-configuration-panel";
import { ProjectInformationPanel } from "@/app/project-information";
import { checklistText } from "@/lib/checklists/checklist-text.mjs";
import { CompanyRegister } from "@/app/company-register";
import { LocationBlock, LocationDetailContext, LocationDrawingSinkContext, PlaceFromDrawing } from "@/app/forms/location-block";
import { PurchaseOrderRegister } from "@/app/purchase-order-register";
import { PhotoRecordForm } from "@/app/photo-record-form";
import { periodRecords, reportPreviewCounts, scopeReportSnapshot } from "@/lib/reports/report-scope.mjs";
import { InspectionPlanForm, PlannedInspections } from "@/app/inspection-planner";
import { SharedLessons } from "@/app/forms/shared-lessons";
import { InspectionSpecEditor } from "@/app/forms/inspection-spec-editor";
import { durationText } from "@/lib/forms/duration-text.mjs";
import { SignoffPanel } from "@/app/forms/signoff-panel";
import { loadSignoffHistory, recordSignoffAction, signoffHistoryEntries, type SignoffEvent } from "@/lib/forms/signoff";
import { decideIssue, type IssueDecision } from "@/lib/forms/issue-decision";
import { contractorResponses, groupReportLines, reportGroupingLabels, reportGroupings, reportRecordLines, snapshotLookup } from "@/lib/reports/report-structure.mjs";
import { IssueDecisionDialog } from "@/app/forms/issue-decision-dialog";
import { cleanSpecValues, isOtherOption, projectNowLocal, sensitiveKeys, sheetItemName, sheetLayouts, specFacts, specForms, specLinks, specMissing, traceableMaterial, workflowProfiles, type SpecFormKey, type SpecRow, type SpecValue, type SpecValues } from "@/lib/forms/spec-forms";
import { keepTyped, settingsKey } from "@/lib/forms/spec-configuration";
import { specLabel } from "@/lib/forms/spec-labels-nl";
import { filterPeriodSnapshot, matchesSpecFacets, recordSpec, specFacets, type SpecFacetFilter } from "@/lib/forms/spec-facets";
import { SpecFacetFilterBar } from "@/app/forms/spec-facet-filter";
import { lessonPhases as specLessonPhases } from "@/lib/forms/spec-catalogue";
import { formIcons, registerIcon } from "@/app/forms/form-icons";
import { NamedPhotoSlot, photoTitle, photoUploadDescription, PhotoEvidenceList, toPhotoEvidence, type PhotoEvidence, photoSpecFromDetails } from "@/app/photo-evidence";
import { StoredPhotoDetail } from "@/app/stored-photo-detail";
import { LocationPicker, locationBreadcrumb } from "@/app/location-picker";
import { ReportDownloadButtons } from "@/app/report-download-buttons";
import { DayOverviewReport } from "@/app/day-overview-report";
import { VisualEvidenceWorkspace } from "@/app/visual-evidence-workspace";
import { DailyWorkRegister, type DailyWorkView } from "@/app/daily-work-register";
import type { DayLogFocus, DayLogToday } from "@/app/daily-log-modal";
import { recordInBuilding } from "@/lib/forms/closeout-from-today";
import { reportDateInSuriname } from "@/lib/supabase/data";
import { DrawingWorkspace } from "@/app/drawing-workspace";
import { FieldTools } from "@/app/field-tools";
import { BackupCenter, backupStaleAfterHours, hoursSince } from "@/app/backup-center";
import { PromptLibrary } from "@/app/prompt-library";
import { MediaLibraryWorkspace } from "@/app/media-library-workspace";
import { ProjectWorkspaceHome, type WorkspaceSearch } from "@/app/project-workspace-home";
import { ProjectDocumentsHome } from "@/app/project-documents-home";
import { PortalMembers, PortalRegister, PortalSharePanel, PublishToClient, type CreateShareAction } from "@/app/portal-share-panel";
import { RecordVerifications, VerificationWorkspace, type VerifyPlace } from "@/app/verification-queue";
import { RegisterReports } from "@/app/register-reports";
import { RecordsArchive, type RecordsView } from "@/app/records-archive";
import { DocumentSettings } from "@/app/document-register";
import { ProjectActionCenter, type ActionCenterView, type ActionsPlace } from "@/app/project-action-center";
import { RapidVerifyHome } from "@/app/rapid-verify-workspace";
import { SignatureField, type HandwrittenSignature } from "@/app/signature-pad";
import { ReportPresets, ReportSchedules, ReportTemplates, type ReportBuilderSettings } from "@/app/report-builder-tools";
import { addOpenFromBefore, addReportDays, reportPresetRange, reportPresets, reportTypeForms, reportTypes, reportTypeSections, savedClientForms } from "@/lib/reports/report-builder.mjs";
import { type DrawingLocation } from "@/app/drawing-location-picker";
import { useSignedSubmit } from "@/app/forms/sign-submit";
import { detailsForEdit } from "@/lib/forms/edit-details.mjs";
import { controlledDocumentSignatures, documentSignatureState } from "@/lib/reports/controlled-document-signatures.mjs";
import { findingStatusLabels as canonicalFindingStatusLabels, labelMap, statusBadgeClass, statusText, statusTone, typeText, codeText, optionText, severityText, partyTypeText } from "@/lib/status-labels";
import { reportWeather, reportWind } from "@/lib/reports/report-vocabulary";
import { userFacingError } from "@/lib/user-facing-error";
import { anchorChecklistCodes } from "@/lib/checklists/anchor-library";
import { recordAnchorId, useRecordFocus } from "@/lib/navigation/record-focus";
import { buildRecordDirectory } from "@/lib/records/record-directory.mjs";
import { siteDay, todayOnSite } from "@/lib/reports/day-overview";
import { signatureFromDetails } from "@/lib/signatures/handwritten-signature.mjs";
import { isPendingRecordId, listOfflineRecords, removeOfflineRecord, saveRecordOnlineOrQueue, syncOfflineRecords } from "@/lib/offline/record-queue";
import { pendingStatus, withPendingRecords } from "@/lib/offline/pending-records";
import { isOverdueItem } from "@/lib/actions/action-center.mjs";
import { isWorklistRegister, workItemFromAction, workItemFromFinding, workItemFromRegister } from "@/lib/actions/open-work.mjs";
import { downloadBoqCsvTemplate, parseBoqCsv, type BoqImportItem } from "@/lib/boq/csv";
import {
  createControlledDocumentDetails,
  emptyControlledDocumentDraft,
  isControlledDocumentType,
  type ControlledDocumentDraft,
} from "@/lib/forms/controlled-project-documents";
import {
  changeOrderCostImpacts,
  changeOrderDetails,
  changeOrderFinishDate,
  changeOrderSummary,
  changeOrderMissing,
  changeOrderReady,
  changeOrderScopeAreas,
  changeOrderTypes,
  emptyChangeOrder, changeOrderFromDetails } from "@/lib/forms/change-order";
import {
  delayActivities,
  delayCategories,
  delayCompletionStarted,
  delayCompletionStatuses,
  delayImpacts,
  delayReportDetails,
  delayReportMissing,
  delayReportReady,
  delayRevisedFinishDate,
  delayStatusOnFinishDate,
  delayTypes,
  emptyDelayReport,
} from "@/lib/forms/delay-report";
import { externalShareUrl } from "@/lib/external-share/token.mjs";
import type { ProjectStartAnswers } from "@/lib/forms/daily-report";
import { useProjectPermissions } from "@/lib/permissions/project-permissions";
import { DraftNotice } from "@/app/forms/draft-notice";
import { clearFormDraft, loadFormDraft } from "@/lib/offline/form-drafts";
import { useFormAutosave } from "@/lib/offline/use-form-autosave";
import { TimeField } from "@/app/time-field";
import { useLanguage } from "@/lib/i18n";
import { cacheProjectSnapshot, getCachedProjectSnapshot } from "@/lib/offline/project-cache";
import { prepareEvidencePhoto, forceSyncOfflineUploads, queueOfflineUpload, removeOfflineUpload } from "@/lib/offline/upload-queue";
import { photoAccept, photoRefusalMessage, prepareCameraPhotos } from "@/lib/images/normalize-image";
import { requestProjectNotificationDispatch } from "@/lib/notifications/client";
import type { FormalReportSnapshot } from "@/lib/reports/daily-report-pdf";
import type { PeriodReportOptions, PeriodReportSection, PeriodReportTopic } from "@/lib/reports/period-report-pdf";
import type { ReportPhotoMode } from "@/lib/reports/report-photos";
import { assignProjectAction, submitReportForReview, type InternalMember, type ProjectParty } from "@/lib/supabase/data";
import { dayReportFixed } from "@/lib/forms/day-log-rules";
import { isStorageGatewayConfigured, openProjectFile, uploadProjectFile } from "@/lib/storage/gateway";
import { isPhotoFile, photoSourceIds } from "@/lib/media/photo-library.mjs";
import { createFileOriginResolver, filesForRecord, type FileOriginKind, type FileOriginResolver } from "@/lib/supabase/file-origins";
import { loadProjectThumbnailUrl } from "@/lib/images/thumbnail";
import { ReportTemplatesPanel, type ReportRecordOption } from "@/app/report-templates-panel";
import { ReportSettingsAdmin } from "@/app/report-settings-admin";
import { RecordReportExport } from "@/app/record-report-export";
import {
  saveRecordDrawingPin,
  recordPinLocation,
  buildPeriodReportSnapshot,
  createChecklist,
  createFinding,
  createHseEvent,
  createLocationNode,
  createProjectParty,
  createRegisterEntry,
  createExternalShareLink,
  ensureProjectDayReport,
  finishInspection,
  saveInspectionAnswers,
  signInspection,
  importProjectBoq,
  installChecklistLibraryTemplate,
  uploadChecklist,
  loadInspectionResponses,
  loadProjectOperations,
  loadProjectPeople,
  loadReportWorkflow,
  recordDistribution,
  type ReportWorkflow,
  recordBoqProgress,
  recordFindingProgress,
  revokeExternalShareLink,
  respondToControlledDocument,
  reviewReport,
  saveProjectSettings,
  signReport,
  startInspection,
  startRevision,
  transitionFinding,
  updateFindingRecord,
  updateHseRecord,
  updateInspectionRecord,
  updateInspectionSpec,
  loadInspectionExecutors,
  planInspection,
  rescheduleInspection,
  updateProductionReadiness,
  updateRegisterRecord,
  withdrawWorkspaceRecord,
  type DailyWorkRecord,
  type FileRecord,
  type Finding,
  type HseEvent,
  type ChecklistItem,
  type Inspection,
  type OperationSnapshot,
  type ProductionReadinessItem,
  type QualityControlVerification,
  type RegisterEntry,
} from "@/lib/supabase/operations";

type WorkspaceMode = "project" | "actions" | "verify" | "reports" | "records" | "admin";
/** What a workspace tile asks the module to open on: its own record, not the last one. */
type WorkspaceTilePreset = { registerType?: string; hseEventType?: string; dailyWorkView?: DailyWorkView | "day" };

/**
 * The two client forms that live in the shell, because they write the day report itself:
 * the day log and the workforce register. The workspace places them as module pages, the
 * same as every other record form; the shell supplies the form and its save.
 */
/** Places a form the shell renders; a component of its own, so the form keeps its state. */
function RenderSlot<Input>({ render, input }: { render: (input: Input) => React.ReactNode; input: Input }) {
  return <>{render(input)}</>;
}

/** Sheets of Excel v5.0 without a location row whose Project is hidden: a new record is filed under the whole project. */
const projectLevelRegisterTypes = ["delivery", "lessons_learned", "agreement"];

export type DailyFormRenderers = {
  renderDayLog: (input: { focus?: DayLogFocus; todayFor: (buildingId: string) => DayLogToday; close: () => void; openModule: (module: "inspections" | "findings" | "ncr" | "hse") => void; openWorkforce: () => void }) => React.ReactNode;
  renderWorkforce: (input: { close: () => void }) => React.ReactNode;
};

/** The modules that are a record form plus the list of what was recorded before it. */
const recordModuleTabs = ["inspections", "findings", "ncr", "hse", "registers", "daily"];

type ProjectTab = "home" | "inspections" | "findings" | "ncr" | "hse" | "daily" | "workforce" | "documents" | "registers" | "visual" | "drawings" | "tools" | "files" | "assets";

type ViewedWorkspaceRecord = {
  kind: "inspection" | "finding" | "hse" | "register_entry" | "daily_work";
  id: string;
  code: string;
  title: string;
  status: string;
  meta: string;
  description?: string;
};

const findingStatusLabels = labelMap(canonicalFindingStatusLabels, "nl");
const findingStatusLabelsEnglish = labelMap(canonicalFindingStatusLabels, "en");

const reportStatusLabels: Record<string, string> = {
  draft: "Concept",
  in_progress: "In uitvoering",
  ready_for_review: "Gereed voor beoordeling",
  in_review: "In review",
  approved: "Goedgekeurd",
  signed: "Ondertekend",
  sent: "Verzonden",
  revised: "Revisie",
  returned: "Teruggestuurd",
  cancelled: "Geannuleerd",
};

const reportStatusLabelsEnglish: Record<string, string> = {
  draft: "Draft", in_progress: "In progress", ready_for_review: "Ready for review",
  in_review: "In review", approved: "Approved", signed: "Signed", sent: "Sent",
  revised: "Revision", returned: "Returned", cancelled: "Cancelled",
};

/* The name of a form is the name that stands on the client's own paper, carried through to
   every place the app says it: the workspace tile, the heading of the form and the row in
   the register. Where the client writes an abbreviation on the sheet — PDR, LL, CO, TI, ER
   — it belongs in the name, because that is what the number under it reads. */
const registerLabels: Record<string, string> = {
  equipment: "Materieel",
  delivery: "Materiaallevering",
  test: "Test / meting",
  variation: "Meer-/minderwerk",
  delay: "Vertraging",
  communication: "Communicatie / besluit",
  risk: "Risico",
  document: "Document",
  drawing: "Tekening",
  wcr: "WCR - Work Completion Request",
  rfi: "RFI",
  submittal: "Submittal",
  site_instruction: "Site instruction",
  meeting: "Vergadering",
  correspondence: "Correspondentie",
  cost: "Kostenbewaking",
  declaration: "Aannemersdeclaratie",
  rfa: "RFA - Request for Approval",
  inspection_request: "WIR - Werkinspectieverzoek",
  boq: "BOQ / voortgang",
  punch_list: "Punch list",
  notepad: "Notitieblok",
  agreement: "Gemaakte afspraken",
  technical_instruction: "Technische instructie (TI)",
  change_order: "Change order (CO)",
  contract: "Contract",
  specification: "Technische specificatie",
  environmental_report: "Milieurapport (ER)",
  lessons_learned: "Geleerde lessen (LL)",
  delay_report: "Vertragingsrapport (PDR)",
  works_ongoing: "Werkzaamheden gaande (WO)",
  works_completed: "Werkzaamheden afgerond (WC)",
};

/**
 * Controlled documents an external party submits and the company or owner approves.
 * They live under Management, never as a workspace record you create yourself.
 */
const externalSubmissionRegisterTypes = ["wcr", "rfi", "rfa", "inspection_request"];

/** Register items that are judged and counted: material arrives, is checked and measured. */
const registerQuantityTypes = ["delivery", "equipment", "test"];

/**
 * A lesson learned, as on the client's own form: what went wrong, why, what fixed it,
 * what that is expected to achieve, and what follow-up keeps it fixed. No target date —
 * the client struck that field off the form.
 */
const emptyLessonLearned = {
  projectPhase: "",
  issue: "",
  cause: "",
  solution: "",
  expectedResults: "",
  followUpAction: "",
  responsiblePerson: "",
  status: "open" as "open" | "in_progress" | "closed",
};

/**
 * The photos the client's own forms ask for by name, and the name each one carries into
 * the media library, the record and the report. Without it a report shows two pictures of
 * the same wall and cannot say which one is the problem and which one is the repair.
 */
const namedPhotoRoles: Record<string, { en: string; nl: string }> = {
  lesson_issue: { en: "Picture of Issue", nl: "Foto van het probleem" },
  lesson_result: { en: "Picture of Result", nl: "Foto van het resultaat" },
  agreement_evidence: { en: "Photo / Evidence", nl: "Foto / bewijs" },
  agreement_completion: { en: "Photo as evidence of completion", nl: "Foto als bewijs van afronding" },
  change_scope: { en: "Photo of scope / reference", nl: "Foto van scope / referentie" },
  delay_status: { en: "Actual Photo on Original Finish Date", nl: "Foto op de oorspronkelijke einddatum" },
  delay_completion: { en: "Photo as evidence of completion", nl: "Foto als bewijs van afronding" },
};

const namedPhotoLabel = (role: string, language: "en" | "nl") =>
  language === "en" ? namedPhotoRoles[role]?.en ?? role : namedPhotoRoles[role]?.nl ?? role;

const lessonProjectPhases = [
  { id: "design", en: "Design", nl: "Ontwerp" },
  { id: "procurement", en: "Procurement", nl: "Inkoop" },
  { id: "mobilization", en: "Mobilization", nl: "Mobilisatie" },
  { id: "construction", en: "Construction", nl: "Uitvoering" },
  { id: "testing_commissioning", en: "Testing & commissioning", nl: "Testen & inbedrijfstelling" },
  { id: "handover", en: "Handover", nl: "Oplevering" },
  { id: "closeout", en: "Project closeout", nl: "Projectafsluiting" },
] as const;

/**
 * Section 1 of the client's own HSE observation / issue screen: one grid of tiles.
 *
 * The grid the client drew mixes the heading of the form — Safety, Health, Environment —
 * with the kind of event that was seen: near miss, incident, unsafe act, unsafe
 * condition. The record keeps storing both, so a health observation is filed as a health
 * observation instead of as a made-up unsafe condition.
 */
const hseIssueTypes = [
  { id: "safety", en: "Safety", nl: "Safety", icon: ShieldCheck, category: "safety", eventType: "observation" },
  { id: "health", en: "Health", nl: "Health", icon: HeartPulse, category: "health", eventType: "observation" },
  { id: "environment", en: "Environment", nl: "Environment", icon: Leaf, category: "environmental", eventType: "observation" },
  { id: "near_miss", en: "Near miss", nl: "Near miss", icon: AlertTriangle, category: "safety", eventType: "near_miss" },
  { id: "incident", en: "Incident", nl: "Incident", icon: Siren, category: "safety", eventType: "incident" },
  { id: "unsafe_act", en: "Unsafe act", nl: "Onveilige handeling", icon: PersonStanding, category: "safety", eventType: "unsafe_act" },
  { id: "unsafe_condition", en: "Unsafe condition", nl: "Onveilige situatie", icon: Construction, category: "safety", eventType: "unsafe_condition" },
  { id: "other", en: "Other", nl: "Overig", icon: MoreHorizontal, category: "safety", eventType: "other" },
] as const;

/** The three parties the client wrote beside "Responsible person" on the issue screen. */
type ResponsibleRole = "" | "client" | "contractor" | "supervision";
/** The record's own responsible role, from the Issue sheet's Responsible party (row 13). */
const responsibleRoleFor = (party: string): ResponsibleRole =>
  party === "Client" ? "client"
    : party === "Consultant" ? "supervision"
      : ["Main Contractor", "Subcontractor", "Supplier"].includes(party) ? "contractor"
        : "";
/** Issue row 13 (v5.0): the responsible company of the register; its kind decides who answers the issue. */
const responsibleRoleForPartyType = (type: string): ResponsibleRole =>
  type === "client" ? "client"
    : type === "supervisor" || type === "consultant" ? "supervision"
      : ["contractor", "subcontractor", "supplier"].includes(type) ? "contractor"
        : "";


/**
 * The client's issue screen and their own non-conformance report fill the same record.
 * The screen decides which of these boxes are asked for; the register keeps them all.
 */
const emptyFindingForm = {
  type: "deficiency",
  title: "",
  description: "",
  severity: "medium",
  responsiblePartyId: "",
  issueType: "quality",
  impactSummary: "",
  actionSteps: "",
  escalationRequired: false,
  disposition: "to_be_corrected" as "validated" | "to_be_corrected" | "alternative_solution",
  expectedResolutionDate: "",
  sourceCatalogSubject: "",
  // The issue list of the client has its own issuance date column.
  dateIdentified: "",
  // The boxes the client's own issue screen added: the category, what was already done
  // on the spot, who has to act, the cause and the coordinates of the spot itself.
  issueCategory: "",
  immediateActions: [] as string[],
  immediateActionOther: "",
  responsibleUserId: "",
  responsiblePerson: "",
  rootCause: "",
  latitude: "",
  longitude: "",
  // The boxes of the client's own non-conformance report.
  referenceChecklist: "",
  /** What the non-conformance is, and which work it hit. */
  ncrCategory: "",
  ncrWorkType: "",
  recommendedAction: "" as "" | "rework" | "repair" | "alternative",
  recommendedActionDetail: "",
  remarks: "",
  signedBy: "",
  signedAt: "",
  /** The job the signer holds; every signature box on the client's form asks for it. */
  signedPosition: "",
  /** The signature that was written on this form, not a tick in a box. */
  signatureImage: "",
  /** Who has to act: the client, the contractor or supervision (client, 19-11-2026). */
  responsibleRole: "" as ResponsibleRole,
  /** The contractor's representative signs at the end of the form, next to the supervisor. */
  contractorSignature: { ...emptyContractorSignature } as ContractorSignatureValue,
};

export type FindingForm = typeof emptyFindingForm;

/**
 * Section 1 of the client's own issue screen. The same grid as the HSE screen, with the
 * kinds an issue is filed under here: what it is about decides who picks it up.
 */
const issueTypeTiles = [
  { id: "quality", en: "Quality", nl: "Kwaliteit", icon: CheckCircle2 },
  { id: "equipment", en: "Equipment", nl: "Materieel", icon: Wrench },
  { id: "materials", en: "Materials", nl: "Materialen", icon: PackageCheck },
  { id: "schedule", en: "Schedule", nl: "Planning", icon: CalendarRange },
  { id: "operational", en: "Operational", nl: "Operationeel", icon: Settings },
  { id: "technical_design", en: "Technical / Design", nl: "Technisch / ontwerp", icon: ClipboardCheck },
  { id: "commercial_contractual", en: "Commercial / Contractual", nl: "Commercieel / contractueel", icon: FileCheck2 },
] as const;

/**
 * The developer specification (FINAL v2) names seven issue types and moves safety to the HSE
 * form ("Do not use HSE impact here; use HSE form if there is a hazard"). Each tile is one of
 * those types; its categories are the workbook's own list for that type.
 */
const issueSpecTypes: Record<string, string> = {
  quality: "Quality",
  equipment: "Equipment",
  materials: "Materials",
  schedule: "Schedule",
  operational: "Operational",
  technical_design: "Technical / Design",
  commercial_contractual: "Commercial / Contractual",
};

/** The HSE tiles and the HSE types of the specification; incidents use the incident form. */
const hseSpecTypes: Record<string, string> = {
  safety: "Safety",
  health: "Health",
  environment: "Environment",
  unsafe_act: "Unsafe Act",
  unsafe_condition: "Unsafe Condition",
  other: "HSE Observation",
};


/**
 * The two lists at the head of the client's own NCR form, in the client's own order and
 * wording. "Category" says what the non-conformance is; "Type" says which work it hit.
 * The third list on that sheet — "Source", where it was identified — was struck through,
 * so it is not here and must not come back: an NCR is answered by what is wrong and where
 * in the works, not by which inspection happened to find it.
 */
const ncrCategories = [
  { id: "workmanship", en: "Workmanship", nl: "Uitvoering" },
  { id: "material_product", en: "Material / product", nl: "Materiaal / product" },
  { id: "equipment_tools", en: "Equipment / tools", nl: "Materieel / gereedschap" },
  { id: "method_procedure", en: "Method / procedure", nl: "Methode / procedure" },
  { id: "measurement_testing", en: "Measurement / testing", nl: "Meting / beproeving" },
  { id: "design_drawing", en: "Design / drawing", nl: "Ontwerp / tekening" },
  { id: "documentation", en: "Documentation", nl: "Documentatie" },
  { id: "inspection_test_failure", en: "Inspection / test failure", nl: "Inspectie / test niet gehaald" },
  { id: "safety", en: "Safety", nl: "Veiligheid" },
  { id: "environmental", en: "Environmental", nl: "Milieu" },
  { id: "site_housekeeping", en: "Site / housekeeping", nl: "Terrein / orde en netheid" },
  { id: "other", en: "Other", nl: "Overig" },
] as const;

const ncrWorkTypes = [
  { id: "concrete_work", en: "Concrete work", nl: "Betonwerk" },
  { id: "masonry_block_work", en: "Masonry / block work", nl: "Metsel- / blokwerk" },
  { id: "structural_steel_work", en: "Structural steel work", nl: "Staalconstructie" },
  { id: "formwork_shuttering", en: "Formwork / shuttering", nl: "Bekisting" },
  { id: "reinforcement_work", en: "Reinforcement work", nl: "Wapening" },
  { id: "flooring_tiling_lvt", en: "Flooring / tiling / LVT", nl: "Vloeren / tegelwerk / LVT" },
  { id: "painting_coating", en: "Painting / coating", nl: "Schilderwerk / coating" },
  { id: "mechanical_hvac", en: "Mechanical / HVAC", nl: "Mechanisch / HVAC" },
  { id: "electrical", en: "Electrical", nl: "Elektra" },
  { id: "plumbing_piping", en: "Plumbing / piping", nl: "Loodgieterswerk / leidingwerk" },
  { id: "waterproofing", en: "Waterproofing", nl: "Waterdichting" },
  { id: "finishes_architectural", en: "Finishes / architectural", nl: "Afwerking / bouwkundig" },
  { id: "excavation_earthwork", en: "Excavation / earthwork", nl: "Ontgraving / grondwerk" },
  { id: "other", en: "Other", nl: "Overig" },
] as const;

/** Section 2 of the issue screen: what the issue is about, on site and on paper. */
const issueCategories = [
  { id: "ppe", en: "PPE (Personal Protective Equipment)", nl: "PBM (persoonlijke beschermingsmiddelen)" },
  { id: "housekeeping", en: "Housekeeping and access", nl: "Orde, netheid en toegang" },
  { id: "work_at_height", en: "Work at height", nl: "Werken op hoogte" },
  { id: "workmanship", en: "Workmanship and finish", nl: "Uitvoering en afwerking" },
  { id: "dimensions", en: "Dimensions and setting out", nl: "Maatvoering en uitzetten" },
  { id: "electrical", en: "Electrical", nl: "Elektra" },
  { id: "equipment", en: "Equipment and machinery", nl: "Materieel en machines" },
  { id: "materials", en: "Materials and delivery", nl: "Materialen en levering" },
  { id: "hazardous_materials", en: "Hazardous materials", nl: "Gevaarlijke stoffen" },
  { id: "environment", en: "Environment and spills", nl: "Milieu en morsingen" },
  { id: "planning", en: "Planning and sequence", nl: "Planning en volgorde" },
  { id: "documentation", en: "Drawings and documents", nl: "Tekeningen en documenten" },
  { id: "other", en: "Other", nl: "Overig" },
] as const;

/** Section 2: what the issue is about, in the words of the client's own form. */
const hseIssueCategories = [
  { id: "ppe", en: "PPE (Personal Protective Equipment)", nl: "PBM (persoonlijke beschermingsmiddelen)" },
  { id: "housekeeping", en: "Housekeeping and access", nl: "Orde, netheid en toegang" },
  { id: "work_at_height", en: "Work at height", nl: "Werken op hoogte" },
  { id: "electrical", en: "Electrical safety", nl: "Elektrische veiligheid" },
  { id: "equipment", en: "Equipment and machinery", nl: "Materieel en machines" },
  { id: "lifting", en: "Lifting and hoisting", nl: "Hijsen en heffen" },
  { id: "excavation", en: "Excavation and confined space", nl: "Ontgraving en besloten ruimte" },
  { id: "hazardous_materials", en: "Hazardous materials", nl: "Gevaarlijke stoffen" },
  { id: "fire", en: "Fire and hot work", nl: "Brand en heet werk" },
  { id: "traffic", en: "Traffic and vehicles", nl: "Verkeer en voertuigen" },
  { id: "environment", en: "Environment and spills", nl: "Milieu en morsingen" },
  { id: "health_hygiene", en: "Health and hygiene", nl: "Gezondheid en hygiëne" },
  { id: "other", en: "Other", nl: "Overig" },
] as const;

/** Section 7: what was already done on the spot, ticked instead of typed. */
const immediateActionsTaken = [
  { id: "work_stopped", en: "Work stopped", nl: "Werk stilgelegd" },
  { id: "area_barricaded", en: "Area barricaded", nl: "Zone afgezet" },
  { id: "employee_warned", en: "Employee warned", nl: "Medewerker aangesproken" },
  { id: "supervisor_informed", en: "Supervisor informed", nl: "Supervisor geïnformeerd" },
  { id: "first_aid_provided", en: "First aid provided", nl: "Eerste hulp verleend" },
  { id: "spill_cleaned", en: "Spill cleaned", nl: "Morsing opgeruimd" },
  { id: "equipment_isolated", en: "Equipment isolated", nl: "Materieel geïsoleerd" },
  { id: "ppe_provided", en: "PPE provided", nl: "PBM verstrekt" },
] as const;

/** Section 10: why it happened. Optional, because it is often only known afterwards. */
const recordRootCauses = [
  { id: "unsafe_behaviour", en: "Unsafe behaviour", nl: "Onveilig gedrag" },
  { id: "training", en: "Instruction or training missing", nl: "Instructie of training ontbrak" },
  { id: "supervision", en: "Insufficient supervision", nl: "Onvoldoende toezicht" },
  { id: "procedure_not_followed", en: "Procedure not followed", nl: "Procedure niet gevolgd" },
  { id: "procedure_missing", en: "No procedure or method statement", nl: "Geen procedure of werkplan" },
  { id: "equipment_failure", en: "Equipment defective or unsuitable", nl: "Materieel defect of ongeschikt" },
  { id: "ppe_unavailable", en: "PPE unavailable", nl: "PBM niet beschikbaar" },
  { id: "housekeeping", en: "Poor housekeeping", nl: "Slechte orde en netheid" },
  { id: "planning", en: "Planning or design", nl: "Planning of ontwerp" },
  { id: "weather", en: "Weather or ground conditions", nl: "Weer of bodemgesteldheid" },
  { id: "other", en: "Other", nl: "Overig" },
] as const;

/**
 * The client's screens show the number of the record while it is being written. The number
 * itself is handed out centrally when it is submitted — two people can be filling in the
 * same screen — so this is the one that is next in line, marked as provisional.
 */


/**
 * Section 9 of both screens: the deadline the severity implies. The same ladder a finding
 * is given centrally, so the lists cannot disagree about how urgent one severity is.
 */
const recordSeverityDueDays: Record<string, number> = { critical: 1, high: 3, medium: 7, low: 14 };

const emptyHseIssueForm = {
  /** Section 1: the tile that was tapped. */
  issueType: "safety",
  /** Derived from the tile: the heading of the client's form. */
  category: "safety",
  /** Derived from the tile: the kind of event the record is filed as. */
  type: "observation",
  issueCategory: "",
  severity: "medium",
  title: "",
  description: "",
  immediateActions: [] as string[],
  immediateActionOther: "",
  responsibleUserId: "",
  responsiblePerson: "",
  dueAt: "",
  rootCause: "",
  correctiveAction: "",
  notes: "",
  latitude: "",
  longitude: "",
  confidential: false,
  responsibleRole: "" as ResponsibleRole,
  contractorSignature: { ...emptyContractorSignature } as ContractorSignatureValue,
};

export type HseIssueForm = typeof emptyHseIssueForm;

/** When a photo was made, from the file; the moment of saving when the file does not say. */
const fileMoment = (file: File) => new Date(file.lastModified || Date.now()).toISOString();

/** The banner stands above the module; after a refused save at the foot of a long form it would be off screen. */
function showBanner(banner: HTMLElement | null) {
  banner?.scrollIntoView({ block: "center" });
}

/** The deadline the severity implies, in the format the date and time field reads. */
function recordDueDateTimeDefault(severity: string, projectDays?: Record<string, number>) {
  const due = new Date();
  due.setDate(due.getDate() + (projectDays?.[severity] ?? recordSeverityDueDays[severity] ?? 7));
  return projectNowLocal(due);
}

/** A stored moment as the site's own date and time; "2026-12-31T02:59Z" is still 30 December there. */
function siteLocal(value: string | null | undefined) {
  return value ? projectNowLocal(new Date(value)) : "";
}

/** The same deadline for a register that keeps the day, not the minute. */
function recordDueDateDefault(severity: string, projectDays?: Record<string, number>) {
  return recordDueDateTimeDefault(severity, projectDays).slice(0, 10);
}

/**
 * The screen has no title box: the client writes what was observed. The list still needs
 * one line, so it takes the first sentence of that description and falls back to the
 * chosen type when the sentence is too short to say anything.
 */
function recordLogLine(description: string, fallback: string) {
  const [firstSentence] = description.trim().split(/(?<=[.!?])\s+/);
  const line = (firstSentence || description).trim().slice(0, 120).trim();
  return line.length >= 3 ? line : fallback;
}

/**
 * "Save draft" writes the autosaved draft (useFormAutosave). Before that it parked the form in
 * localStorage; a draft still parked there is offered back until it is used or thrown away.
 */
type RecordDraftKind = "hse" | "issue";

const recordDraftKey = (kind: RecordDraftKind, projectId: string) => `codeco:${kind}-draft:${projectId}`;

/** The screens themselves are the only things that park or throw away a draft. */
const recordDraftListeners = new Set<() => void>();

function subscribeRecordDraft(listener: () => void) {
  recordDraftListeners.add(listener);
  return () => { recordDraftListeners.delete(listener); };
}

function storedRecordDraft(kind: RecordDraftKind, projectId: string) {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(recordDraftKey(kind, projectId));
  } catch {
    // Private browsing blocks the store; the record itself is filled in as usual.
    return null;
  }
}

/** The draft is only a head start: unknown or missing boxes fall back to an empty form. */
function parseRecordDraft<Form extends { immediateActions: string[] }>(stored: string | null, empty: Form): Form | null {
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored) as Partial<Form>;
    return { ...empty, ...parsed, immediateActions: Array.isArray(parsed.immediateActions) ? parsed.immediateActions : [] };
  } catch {
    return null;
  }
}

function clearRecordDraft(kind: RecordDraftKind, projectId: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(recordDraftKey(kind, projectId));
  } catch {
    // Nothing to do: the draft is a convenience, never the record.
  }
  recordDraftListeners.forEach((listener) => listener());
}

const registerLabelsEnglish: Record<string, string> = {
  equipment: "Equipment", delivery: "Materials delivery", test: "Test / measurement", variation: "Variation",
  delay: "Delay", communication: "Communication / decision", risk: "Risk", document: "Document",
  drawing: "Drawing", wcr: "WCR - Work Completion Request", rfi: "RFI", submittal: "Submittal", site_instruction: "Site instruction",
  meeting: "Meeting", correspondence: "Correspondence", cost: "Cost control", declaration: "Contractor payment claim",
  rfa: "RFA - Request for Approval", inspection_request: "WIR - Work Inspection Request", boq: "BOQ / progress",
  punch_list: "Punch list", notepad: "Notepad", agreement: "Agreements Made", technical_instruction: "Technical instruction (TI)",
  change_order: "Change order (CO)", contract: "Contract", specification: "Technical specification",
  environmental_report: "Environmental report (ER)", lessons_learned: "Lessons Learned (LL)",
  delay_report: "Project Delay Report (PDR)",
  works_ongoing: "Works ongoing (WO)", works_completed: "Works completed (WC)",
};

/** A calendar day (YYYY-MM-DD) as a date on site; noon in Suriname so it never shifts a day. */
/** The record's sign-off history as printed lines; a file still downloads when it cannot be read. */
async function recordHistory(client: SupabaseClient, projectId: string, recordId: string, language: "en" | "nl") {
  if (!projectId) return [];
  const history = await loadSignoffHistory(client, projectId, [recordId]).catch(() => new Map());
  return signoffHistoryEntries(history.get(recordId) ?? [], language);
}

function formatDay(day: string | null | undefined, locale = "en-GB") {
  if (!day) return "";
  const moment = new Date(`${day.slice(0, 10)}T12:00:00-03:00`);
  if (Number.isNaN(moment.getTime())) return day;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(moment);
}

/** A month key (YYYY-MM) written out, e.g. "oktober 2026". */
function formatMonth(month: string, locale = "en-GB") {
  const moment = new Date(`${month.slice(0, 7)}-15T12:00:00-03:00`);
  if (Number.isNaN(moment.getTime())) return month;
  const label = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "America/Paramaribo" }).format(moment);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatDate(value: string | null, locale = "en-GB") {
  if (!value) return locale.startsWith("nl") ? "Geen datum" : "No date";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Paramaribo",
  }).format(new Date(value));
}

type DeliveryLine = { quantity: string; unit: string; description: string };
/** "Unit → dropdown": the unit list of the client's specification (Shared Dropdown Lists). */
const deliveryUnits = ["m", "m²", "m³", "mm", "cm", "kg", "tonne", "pcs", "number", "lot", "hours", "set"];

/**
 * Every Quantity + Unit line of a delivery, read back from the stored details. Older records
 * only carry the plain quantity and unit of the first line; those still read as one line.
 */
function deliveryLinesFromDetails(details: Record<string, unknown> | null | undefined): DeliveryLine[] {
  const stored = Array.isArray(details?.lines) ? details.lines as Array<Record<string, unknown>> : [];
  const lines = stored
    .filter((line) => line && line.quantity !== null && line.quantity !== undefined && String(line.quantity) !== "")
    .map((line) => ({ quantity: String(line.quantity), unit: String(line.unit ?? ""), description: String(line.description ?? "") }));
  if (lines.length) return lines;
  const quantity = details?.quantity;
  if (quantity === null || quantity === undefined || String(quantity) === "") return [];
  return [{ quantity: String(quantity), unit: String(details?.unit ?? ""), description: "" }];
}

const deliveryLineLabel = (line: DeliveryLine) => [line.quantity, line.unit].filter(Boolean).join(" ");

/**
 * Not every contractor uses WhatsApp; on site an SMS is what always arrives. Both open
 * the phone's own app with the message ready, so no number is stored in the project.
 */
function openWhatsApp(message: string) {
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
}

function openSms(message: string) {
  // "?&body=" is the form both iOS and Android accept without a recipient.
  window.location.href = `sms:?&body=${encodeURIComponent(message)}`;
}

/**
 * The phone's or computer's own mail app (Gmail where it is the default) opens with the message
 * ready and no recipient. Nothing is sent from CODECO; the person reads it and presses send.
 */
function openEmail(message: string) {
  const [first, ...rest] = message.trim().split(/\r?\n/);
  const subject = first.slice(0, 120);
  const body = rest.join("\n").trim() || message;
  window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function copyToClipboard(value: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("Kopiëren wordt niet ondersteund door deze browser.");
}

type InspectionAnswer = {
  result: string;
  notes: string;
  numericValue?: number;
  textValue?: string;
};

function checklistItemAnswered(item: ChecklistItem, answer?: InspectionAnswer) {
  if (!answer?.result) return false;
  if (item.response_type === "number") return answer.result === "value" && Number.isFinite(answer.numericValue);
  if (item.response_type === "text") return answer.result === "text" && Boolean(answer.textValue?.trim());
  return true;
}

/** The seeded checklists carry one generic instruction on every point; it says nothing the buttons do not. */
const genericChecklistGuidance = /^Choose (Yes, No or N\/A|Pass, Fail or N\/A)\./i;

function checklistGuidance(item: ChecklistItem) {
  if (item.guidance?.startsWith("AUTO_WEATHER|")) return item.guidance.split("|").slice(1).join("|");
  return item.guidance && genericChecklistGuidance.test(item.guidance.trim()) ? "" : item.guidance;
}

/** Only a planned or running inspection takes answers; a completed one is read, not re-answered. */
function inspectionOpen(inspection: Pick<Inspection, "status">) {
  return inspection.status === "planned" || inspection.status === "in_progress";
}

function isAutomaticWeatherItem(item: ChecklistItem) {
  return item.guidance?.startsWith("AUTO_WEATHER|")
    || /ambient weather conditions are suitable/i.test(item.prompt);
}

/** Mockup 09: the cells of the inspection's cards, each with its width out of 12. */
const inspectionClassificationGrid = [["inspection_type", 6], ["inspection_category", 6], ["discipline", 6], ["related_record", 6], ["drawing_reference", 6]] as const;
const inspectionResultGrid = [["inspection_result", 12]] as const;
/** What a re-inspection takes over from the inspection that was rejected. */
const reinspectionKeys = /^(inspection_type|inspection_category|discipline|related_record|drawing_reference|exact_location|responsible_contractor)/;
const inspectionFindingsGrid = [["finding_types", 12], ["findings", 6], ["corrective_action", 6], ["responsible_contractor", 4], ["reinspection_date", 4], ["ncr_reference", 4]] as const;

export function OperationalWorkspace({
  mode,
  client,
  organizationId,
  projectId,
  projectName,
  projectCode,
  projectLocation = "",
  buildingId,
  buildingName,
  buildings,
  reportId,
  reportNumber,
  reportStatus,
  projectStartAnswers,
  currentUserName,
  currentUserId,
  companyEmployees,
  parties,
  canManageOrganization,
  openUserAdmin,
  openBuildings,
  initialProjectTab = "home",
  initialRecordPreset,
  onRecordPresetConsumed,
  onProjectTabChange,
  externalSubmissionIntent = false,
  actionCenterView = "work",
  initialCameraFiles = [],
  onInitialCameraFilesConsumed,
  pendingRecordPin = null,
  onPlaceRecordPin,
  dailyForms,
  openProjectArea,
  openActionCenter,
  openRapidVerify,
  openManagement,
  openReportCheck,
  projectActions = [],
  openProjectAction,
  createProjectAction,
  openShareRecord,
  createShareAction,
  focusRecordId = "",
  openAsList = false,
  clearFocusedRecord,
  workspaceSearch = null,
  keepWorkspaceSearch,
  recordsView = null,
  keepRecordsView,
  backToRecords,
  actionsPlace = null,
  keepActionsPlace,
  verifyPlace = null,
  keepVerifyPlace,
  noteUnsavedSettings,
}: {
  mode: WorkspaceMode;
  client: SupabaseClient;
  organizationId: string;
  projectId: string;
  projectName: string;
  projectCode: string;
  /** Where the project stands on earth, so the HSE screen can read the live weather. */
  projectLocation?: string;
  buildingId: string;
  buildingName: string;
  buildings: BuildingOption[];
  reportId: string | null;
  reportNumber: string;
  reportStatus: string;
  projectStartAnswers: ProjectStartAnswers | null;
  currentUserName: string;
  /** Who is looking, so the action centre can show the work that is theirs. */
  currentUserId: string;
  companyEmployees: InternalMember[];
  parties: ProjectParty[];
  canManageOrganization: boolean;
  openUserAdmin: () => void;
  /** The window that lists the buildings of the project and adds one. */
  openBuildings: () => void;
  initialProjectTab?: ProjectTab;
  /** Which record a shortcut elsewhere promised; the module opens on it, once. */
  initialRecordPreset?: WorkspaceTilePreset;
  onRecordPresetConsumed?: () => void;
  /** The app shell keeps the open module, so it can be reached with the back button. */
  onProjectTabChange: (tab: ProjectTab) => void;
  /** Set when Management sends the user here to record a contractor submission. */
  externalSubmissionIntent?: boolean;
  /** Which view of the action centre to open: my work, all project work or the deadlines. */
  actionCenterView?: ActionCenterView;
  initialCameraFiles?: File[];
  onInitialCameraFilesConsumed?: () => void;
  /** The field record that is still open on the record screen, waiting for its spot. */
  pendingRecordPin?: { label: string; title: string; point: { xRatio: number; yRatio: number; drawingId: string; pageNumber: number } | null } | null;
  onPlaceRecordPin?: (point: { drawingId: string; pageNumber: number; xRatio: number; yRatio: number }) => void;
  dailyForms: DailyFormRenderers;
  /** The optional record id opens that record itself, instead of the list it stands in. */
  openProjectArea: (tab: "inspections" | "findings" | "ncr" | "hse" | "daily" | "documents" | "registers" | "visual" | "drawings" | "files" | "assets" | "submissions" | "reports", recordId?: string) => void;
  openActionCenter: (view?: ActionCenterView) => void;
  /** With an id: on that stored compliance check. */
  openRapidVerify: (checkId?: string) => void;
  openManagement: () => void;
  /** Opens the day report check, where the supervisor marks it ready for review. */
  openReportCheck?: () => void;
  projectActions?: Array<{ id: string; title: string; action_number: string; status: string; priority: string; due_at: string | null; owner_user_id?: string | null }>;
  openProjectAction?: (actionId: string) => void;
  createProjectAction?: () => void;
  /** The record a portal item is about. */
  openShareRecord?: (recordType: PortalShare["record_type"], recordId: string) => void;
  createShareAction?: CreateShareAction;
  /** The record the action centre sent the user to; it opens expanded and scrolled to. */
  focusRecordId?: string;
  /** Opened from a figure on the Overview: the records are what was asked for. */
  openAsList?: boolean;
  clearFocusedRecord?: () => void;
  /** What was searched on the Workspace before a result was opened. */
  workspaceSearch?: WorkspaceSearch | null;
  keepWorkspaceSearch?: (search: WorkspaceSearch) => void;
  /** The same for Records & Photos. */
  recordsView?: RecordsView | null;
  keepRecordsView?: (view: RecordsView) => void;
  /** Set while a record opened from Records & Photos is on screen: back leads there. */
  backToRecords?: () => void;
  /** The same for Actions and Rapid Verify. */
  actionsPlace?: ActionsPlace | null;
  keepActionsPlace?: (place: ActionsPlace) => void;
  verifyPlace?: VerifyPlace | null;
  keepVerifyPlace?: (place: VerifyPlace) => void;
  /** Management holds typed settings that are not saved; the main menu asks before it leaves. */
  noteUnsavedSettings?: (unsaved: boolean) => void;
}) {
  const { text, locale } = useLanguage();
  const queryClient = useQueryClient();
  const workspacePermissions = useProjectPermissions();
  // Actions names who a change order waits for from its portal item; without the items it says project manager.
  const portalQuery = useQuery({
    queryKey: ["portal-register", projectId],
    queryFn: () => loadPortalSnapshot(client, projectId),
    enabled: mode === "actions" && workspacePermissions.canAny("portal.share", "records.edit"),
  });
  const query = useQuery({
    queryKey: ["project-operations", projectId, reportId],
    // The day report arrives after the first render and changes the key. The records of the same
    // project stay on screen while the second load runs, instead of a spinner replacing them.
    placeholderData: (previous, previousQuery) => previousQuery?.queryKey[1] === projectId ? previous : undefined,
    // Offline, a retry of a load that found no copy on the device waits for the connection,
    // and the screen said "Loading" for ever. It answers at once instead: the device copy, or
    // the plain fact that there is none.
    networkMode: "always",
    retry: (failureCount) => failureCount < 1 && (typeof navigator === "undefined" || navigator.onLine),
    queryFn: async () => {
      try {
        const snapshot = await loadProjectOperations(client, projectId, organizationId, reportId);
        await cacheProjectSnapshot(projectId, reportId, snapshot).catch(() => undefined);
        return snapshot;
      } catch (error) {
        const cached = await getCachedProjectSnapshot(projectId, reportId).catch(() => null);
        if (cached) return cached;
        throw error;
      }
    },
  });
  const [notice, setNotice] = useState("");
  // A confirmation belongs to the screen where the save happened and fades after a few seconds,
  // so "Pin saved" does not follow you to the next module.
  const [noticeMode, setNoticeMode] = useState(mode);
  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 8000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // `busy` only reaches a button after the next render. Two taps that land before it does (a
  // double-tap on a slow phone, a held Enter key) would both start the save and, as every
  // save has its own key, both create a record. The ref closes that window at once.
  const saveInFlight = useRef(false);
  /**
   * The registrations that are on this device and still have to be sent. They are read
   * alongside the project snapshot and shown in the same lists, marked as waiting: a
   * record that vanishes after saving reads as data loss.
   */
  const pendingRecordsQuery = useQuery({
    queryKey: ["offline-records", projectId],
    queryFn: () => listOfflineRecords(projectId),
    networkMode: "always",
    refetchInterval: 20_000,
  });
  const pendingRecords = useMemo(() => pendingRecordsQuery.data ?? [], [pendingRecordsQuery.data]);
  /** The name behind an assignment, stable so the action centre does not rebuild its list. */
  const peopleQuery = useQuery({
    // The same key as the pickers in the forms: one request for both.
    queryKey: ["project-people", projectId],
    queryFn: () => loadProjectPeople(client, projectId),
    staleTime: 5 * 60_000,
    networkMode: "always",
  });
  // The company's member list is only loaded for its administrators; the project's own people are there for everyone.
  const resolveMemberName = useCallback((userId: string | null) => {
    const employee = companyEmployees.find((member) => member.userId === userId);
    return employee?.displayName?.trim() || peopleQuery.data?.find((person) => person.id === userId)?.name || employee?.email || "";
  }, [companyEmployees, peopleQuery.data]);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["project-operations", projectId] }),
      queryClient.invalidateQueries({ queryKey: ["project-day", projectId] }),
      queryClient.invalidateQueries({ queryKey: ["workspace"] }),
      queryClient.invalidateQueries({ queryKey: ["offline-records", projectId] }),
      // A party added under Project setup also stands in the company register.
      queryClient.invalidateQueries({ queryKey: ["company-register", projectId] }),
    ]);
  };

  /** `success` may be a function when only the finished operation knows what to say; `whenQueued` follows the message of a record that waits on this device. */
  const run = async (operation: () => Promise<unknown>, success: string | (() => string), whenQueued = "", offlineText = "") => {
    if (saveInFlight.current) return false;
    saveInFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    const queuedBefore = (await listOfflineRecords(projectId).catch(() => [])).length;
    let reloading = false;
    try {
      await operation();
      // A successful save means there is a connection, so anything that had to wait
      // earlier goes now instead of on the next reconnect.
      if (typeof navigator === "undefined" || navigator.onLine) await syncOfflineRecords(client, projectId).catch(() => undefined);
      // A registration that had to wait says so, instead of claiming it is central.
      const waiting = await listOfflineRecords(projectId).catch(() => []);
      setNoticeMode(mode);
      setNotice(waiting.length > queuedBefore
        ? text("Saved on this device. Sent when you're online.", "Opgeslagen op dit apparaat. Wordt verstuurd zodra je online bent.") + whenQueued
        : typeof success === "function" ? success() : success);
      // The form hears at once that it is saved, so it can empty itself and drop its draft. Waiting for the new data first
      // left the sent answers on the device for seconds, and a reload in that time offered them as a new record.
      reloading = true;
      void requestProjectNotificationDispatch(client, projectId).catch(() => false).then(refresh).catch(() => undefined).finally(() => setBusy(false));
      return true;
    } catch (caught) {
      // Offline the real cause is always the same one, and the generic database message
      // reads like data loss. Photos are the exception: they queue on the device.
      setError(typeof navigator !== "undefined" && !navigator.onLine
        ? offlineText || text("No connection. Not saved yet; your input stays in this form. Photos stay on this device.", "Geen verbinding. Nog niet opgeslagen; je invoer blijft in dit formulier. Foto's blijven op dit apparaat.")
        : userFacingError(caught, text));
      return false;
    } finally {
      saveInFlight.current = false;
      // The buttons wait for the new data; until then the lists still show the old state.
      if (!reloading) setBusy(false);
    }
  };

  if (query.isLoading) {
    return <div className="operation-loading"><Loader2 className="spin" size={22} /> {text("Loading project records…", "Registraties laden…")}</div>;
  }
  if (query.error || !query.data) {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return <div className="operation-alert warning"><HardDrive size={18} /><div><strong>{text("No connection", "Geen verbinding")}</strong><span>{text("This project has no offline copy on this device yet. Photos you take are kept on this device and come back here when you are online.", "Dit project heeft nog geen offline kopie op dit apparaat. Foto's die je maakt blijven op dit apparaat en komen hier terug zodra je online bent.")}</span></div></div>;
    }
    return <div className="operation-alert error"><AlertTriangle size={18} /> {userFacingError(query.error, text)}</div>;
  }

  // Everything below reads one snapshot, so the registrations waiting on the device are
  // merged in once, here, instead of in every list that shows them.
  const snapshot = withPendingRecords(query.data, pendingRecords);
  const actionSnapshot = { ...snapshot, portalShares: portalQuery.data?.shares };

  return (
    <WorkspaceSpecDirectory
      client={client}
      projectId={projectId}
      snapshot={snapshot}
      buildings={buildings}
      parties={parties}
      companyEmployees={companyEmployees}
      currentUserId={currentUserId}
      currentUserName={currentUserName}
      openRecord={(tab, recordId) => openProjectArea(tab as Parameters<typeof openProjectArea>[0], recordId)}
    >
      {snapshot._offlineCached ? <div className="operation-alert warning"><HardDrive size={17} /><div><strong>{text("Offline project copy", "Offline projectkopie")}</strong><span>{text("Offline. Last synced data is available; formal changes wait for a connection.", "Offline. Laatst gesynchroniseerde gegevens zijn beschikbaar; formele wijzigingen wachten op verbinding.")} {snapshot._offlineSavedAt ? `${text("Saved", "Opgeslagen")} ${formatDate(snapshot._offlineSavedAt, locale)}.` : ""}</span></div></div> : null}
      {error ? <div className="operation-alert error" role="alert" ref={showBanner}><AlertTriangle size={17} /> {error}</div> : null}
      {notice && noticeMode === mode ? <div className="operation-alert success" role="status"><CheckCircle2 size={17} /> {notice}</div> : null}
      {mode === "project" ? (
        <ProjectOperations
          key={`${projectId}:${externalSubmissionIntent}`}
          data={snapshot}
          projectActions={projectActions}
          organizationId={organizationId}
          reportId={reportId}
          projectId={projectId}
          projectName={projectName}
          projectCode={projectCode}
          projectLocation={projectLocation}
          buildingId={buildingId}
          buildingName={buildingName}
          buildings={buildings}
          projectStartAnswers={projectStartAnswers}
          currentUserName={currentUserName}
          currentUserId={currentUserId}
          companyEmployees={companyEmployees}
          resolveUserName={resolveMemberName}
          parties={parties}
          client={client}
          busy={busy}
          run={run}
          refresh={refresh}
          initialTab={initialProjectTab}
          initialRecordPreset={initialRecordPreset}
          onRecordPresetConsumed={onRecordPresetConsumed}
          onTabChange={onProjectTabChange}
          externalSubmissionIntent={externalSubmissionIntent}
          initialCameraFiles={initialCameraFiles}
          onInitialCameraFilesConsumed={onInitialCameraFilesConsumed}
          pendingRecordPin={pendingRecordPin}
          onPlaceRecordPin={onPlaceRecordPin}
          dailyForms={dailyForms}
          openProjectArea={openProjectArea}
          openActionCenter={openActionCenter}
          openRapidVerify={() => openRapidVerify()}
          openManagement={openManagement}
          createShareAction={createShareAction}
          openAsList={openAsList}
          focusRecordId={focusRecordId}
          clearFocusedRecord={clearFocusedRecord}
          workspaceSearch={workspaceSearch}
          keepWorkspaceSearch={keepWorkspaceSearch}
          backToRecords={backToRecords}
        />
      ) : null}
      {mode === "actions" ? (
        <ProjectActionCenter
          data={actionSnapshot}
          buildings={buildings}
          actions={projectActions}
          initialView={actionCenterView}
          currentUserId={currentUserId}
          parties={parties}
          resolveUserName={resolveMemberName}
          openAction={(actionId) => openProjectAction?.(actionId)}
          createAction={() => createProjectAction?.()}
          openProjectArea={(tab, recordId) => openProjectArea(tab, recordId)}
          openCheck={openRapidVerify}
          place={actionsPlace}
          keepPlace={keepActionsPlace}
        />
      ) : null}
      {mode === "verify" ? (
        <VerificationWorkspace
          client={client}
          projectId={projectId}
          data={snapshot}
          actions={projectActions}
          buildings={buildings}
          parties={parties}
          specSearch={<RapidVerifyHome only="sources" key={projectId} projectFiles={snapshot.files} client={client} projectId={projectId} buildingId={buildingId} currentUserName={currentUserName} />}
          specCompliance={<RapidVerifyHome only="compliance" key={`compliance-${projectId}`} projectFiles={snapshot.files} records={complianceRecords(snapshot)} openedCheckId={verifyPlace?.section === "compliance" ? verifyPlace.openedId : ""} client={client} projectId={projectId} buildingId={buildingId} currentUserName={currentUserName} />}
          openRecord={(recordType, recordId) => {
            if (recordType === "action") { openProjectAction?.(recordId); return; }
            openProjectArea(recordType === "inspection" ? "inspections" : recordType === "register_entry" ? "registers" : "findings", recordId);
          }}
          place={verifyPlace}
          keepPlace={keepVerifyPlace}
        />
      ) : null}
      {mode === "reports" ? (
        <ReportOperations
          key={focusRecordId}
          focusRecordId={focusRecordId}
          reportPeople={companyEmployees.map((member) => ({ id: member.userId, name: member.displayName?.trim() || member.email, role: member.projectRoles.find((role) => role.projectId === projectId)?.roleName ?? member.organizationRoles[0]?.name ?? "" }))}
          data={snapshot}
          reportId={reportId}
          reportNumber={reportNumber}
          reportStatus={reportStatus}
          currentUserName={currentUserName}
          projectId={projectId}
          projectName={projectName}
          busy={busy}
          run={run}
          client={client}
          openModule={openProjectArea}
          openDeadlines={() => openActionCenter("deadlines")}
          openReportCheck={openReportCheck}
          buildings={buildings}
          parties={parties}
          projectCode={projectCode}
          openRecord={(recordTab, recordId) => openProjectArea(recordTab, recordId)}
          projectActions={projectActions}
        />
      ) : null}
      {mode === "records" ? (
        <RecordsArchive
          client={client}
          projectId={projectId}
          data={snapshot}
          buildings={buildings}
          openRecord={(tab, recordId) => openProjectArea(tab as Parameters<typeof openProjectArea>[0], recordId)}
          initialView={recordsView}
          keepView={keepRecordsView}
          photoLibrary={(libraryQuery, open) => <MediaLibraryWorkspace mode="photos" organizationId={organizationId} data={snapshot} projectId={projectId} buildingId={buildingId} buildingName={buildingName} buildings={buildings} reportId={reportId} client={client} busy={busy} run={run} initialQuery={libraryQuery} open360Upload={() => open("visual", "upload-360")} markPhotoIssue={(fileId) => open("visual", fileId)} openRecord={(recordTab, recordId) => open(recordTab, recordId)} />}
          attachments={(open) => <MediaLibraryWorkspace key="attachments" mode="assets" organizationId={organizationId} data={snapshot} projectId={projectId} buildingId={buildingId} buildingName={buildingName} buildings={buildings} reportId={reportId} client={client} busy={busy} run={run} open360Upload={() => open("visual", "upload-360")} markPhotoIssue={(fileId) => open("visual", fileId)} openRecord={(recordTab, recordId) => open(recordTab, recordId)} />}
        />
      ) : null}
      {mode === "admin" ? (
        <AdminOperations
          key={focusRecordId}
          focusRecordId={focusRecordId}
          data={snapshot}
          client={client}
          organizationId={organizationId}
          projectId={projectId}
          projectName={projectName}
          reportStatus={reportStatus}
          buildingId={buildingId}
          buildingName={buildingName}
          buildings={buildings}
          companyEmployees={companyEmployees}
          resolveUserName={resolveMemberName}
          projectActions={projectActions}
          parties={parties}
          canManageOrganization={canManageOrganization}
          openUserAdmin={openUserAdmin}
          openBuildings={openBuildings}
          openProjectArea={openProjectArea}
          openActionCenter={openActionCenter}
          createProjectAction={() => createProjectAction?.()}
          openShareRecord={openShareRecord}
          createShareAction={createShareAction}
          noteUnsavedSettings={noteUnsavedSettings}
          busy={busy}
          run={run}
        />
      ) : null}
    </WorkspaceSpecDirectory>
  );
}

/** What the portal panel needs of an approved change order to say that a contractor has not heard the decision. */
function approvedChangeOf(data: OperationSnapshot, record: { kind: string; id: string }) {
  const entry = record.kind === "register_entry" ? data.registerEntries.find((item) => item.id === record.id && item.register_type === "change_order") : undefined;
  if (!entry) return null;
  const spec = ((entry.details as { spec?: Record<string, unknown> } | null)?.spec ?? {});
  return String(spec.approval_status || entry.status).toLowerCase() === "approved"
    ? { originator: String(spec.originator ?? ""), approvedOn: String(spec.approved_on ?? "").slice(0, 10) }
    : null;
}

/**
 * V5-10 · Word §10.1: "a Materials Delivery / Inspection record with its attachments" as the subject of a compliance check:
 * the deliveries and inspections of the project with the files attached to them (certificates, delivery documents).
 */
function complianceRecords(snapshot: OperationSnapshot) {
  const linked = (recordType: string, recordId: string) => (snapshot.fileLinks ?? []).filter((link) => link.record_type === recordType && link.record_id === recordId).map((link) => link.file_id);
  const attached = (details: unknown) => {
    const files = (details as { attachment_files?: Array<{ file_id?: string }> } | null)?.attachment_files;
    return Array.isArray(files) ? files.map((file) => String(file.file_id ?? "")).filter(Boolean) : [];
  };
  return [
    ...snapshot.registerEntries.filter((entry) => entry.register_type === "delivery").map((entry) => ({
      kind: "delivery" as const,
      id: entry.id,
      label: `${entry.entry_number} · ${entry.title}`,
      materialGroup: String(((entry.details as { spec?: Record<string, unknown> } | null)?.spec?.material_group) ?? "") || undefined,
      fileIds: Array.from(new Set([...attached(entry.details), ...linked("register_entry", entry.id)])),
    })),
    ...snapshot.registerEntries.filter((entry) => entry.register_type === "boq").map((entry) => ({
      kind: "boq" as const,
      id: entry.id,
      label: `${entry.entry_number} · ${entry.title}`,
      fileIds: [],
      text: Object.entries(entry.details ?? {}).filter(([, value]) => typeof value === "string" || typeof value === "number").map(([key, value]) => `${key.replace(/_/g, " ")}: ${value}`).join(" · "),
    })),
    ...snapshot.inspections.map((inspection) => ({
      kind: "inspection" as const,
      id: inspection.id,
      label: `${inspection.inspection_number} · ${inspection.title}`,
      fileIds: linked("inspection", inspection.id),
    })),
  ];
}

function ProjectOperations({
  data,
  projectActions,
  organizationId,
  reportId,
  projectId,
  projectName,
  projectCode,
  buildingId,
  buildingName,
  buildings,
  projectStartAnswers,
  currentUserName,
  currentUserId,
  companyEmployees,
  resolveUserName,
  parties,
  client,
  busy,
  run,
  refresh,
  initialTab,
  initialRecordPreset,
  onRecordPresetConsumed,
  onTabChange,
  initialCameraFiles,
  onInitialCameraFilesConsumed,
  pendingRecordPin = null,
  onPlaceRecordPin,
  dailyForms,
  openProjectArea,
  openActionCenter,
  openRapidVerify,
  openManagement,
  createShareAction,
  externalSubmissionIntent = false,
  focusRecordId = "",
  openAsList = false,
  clearFocusedRecord,
  workspaceSearch = null,
  keepWorkspaceSearch,
  backToRecords,
}: {
  data: OperationSnapshot;
  projectActions: Parameters<typeof workItemFromAction>[0][];
  organizationId: string;
  reportId: string | null;
  projectId: string;
  projectName: string;
  projectCode: string;
  /** Where the project stands on earth, so the HSE screen can read the live weather. */
  projectLocation: string;
  buildingId: string;
  buildingName: string;
  buildings: BuildingOption[];
  projectStartAnswers: ProjectStartAnswers | null;
  currentUserName: string;
  /** Who is filling the screen in, so the HSE header can say their department. */
  currentUserId: string;
  companyEmployees: InternalMember[];
  resolveUserName: (userId: string | null) => string;
  parties: ProjectParty[];
  client: SupabaseClient;
  busy: boolean;
  run: (operation: () => Promise<unknown>, success: string | (() => string), whenQueued?: string) => Promise<boolean>;
  /** Reads the project again, for a change that was stored outside `run` (a sign-off). */
  refresh: () => Promise<unknown>;
  initialTab: ProjectTab;
  initialRecordPreset?: WorkspaceTilePreset;
  onRecordPresetConsumed?: () => void;
  /** Reports the chosen module upwards, so it becomes a history entry. */
  onTabChange: (tab: ProjectTab) => void;
  initialCameraFiles: File[];
  onInitialCameraFilesConsumed?: () => void;
  /** The field record that is still open on the record screen, waiting for its spot. */
  pendingRecordPin?: { label: string; title: string; point: { xRatio: number; yRatio: number; drawingId: string; pageNumber: number } | null } | null;
  onPlaceRecordPin?: (point: { drawingId: string; pageNumber: number; xRatio: number; yRatio: number }) => void;
  dailyForms: DailyFormRenderers;
  /** Opens a module on one record: how the workspace search reaches what it found. */
  openProjectArea: (tab: "inspections" | "findings" | "ncr" | "hse" | "daily" | "documents" | "registers" | "visual" | "drawings" | "files" | "assets" | "submissions" | "reports", recordId?: string) => void;
  openActionCenter: (view?: ActionCenterView) => void;
  openRapidVerify: () => void;
  openManagement: () => void;
  createShareAction?: CreateShareAction;
  externalSubmissionIntent?: boolean;
  /** A record the action centre asked for; it opens expanded instead of only its module. */
  focusRecordId?: string;
  openAsList?: boolean;
  clearFocusedRecord?: () => void;
  /** What was searched on the Workspace before a result was opened. */
  workspaceSearch?: WorkspaceSearch | null;
  keepWorkspaceSearch?: (search: WorkspaceSearch) => void;
  backToRecords?: () => void;
}) {
  // V5-03: a record is saved first; its pin on the chosen drawing revision follows. A pin that fails is said in the
  // success message: the record itself is saved, so a retry would not duplicate it.
  const pinWarning = useRef("");
  const pinRecord = async (recordType: "observation" | "inspection" | "register_entry" | "hse_event", recordId: string, location: DrawingLocation | null) => {
    pinWarning.current = "";
    if (!recordId) return;
    try {
      await saveRecordDrawingPin(client, { recordType, recordId, location, pins: data.drawingPins ?? [] });
    } catch (caught) {
      pinWarning.current = ` ${text("The pin could not be placed on the drawing", "De pin kon niet op de tekening worden geplaatst")}: ${userFacingError(caught, text)}`;
    }
  };
  const { language, locale, text } = useLanguage();
  const allRegisterNames = language === "en" ? registerLabelsEnglish : registerLabels;
  // WCR, RFI, RFA and WIR are contractor submissions. They are filled in by the external
  // party and decided by the company or owner under Management, so the supervision
  // workspace must not offer them as something you create here.
  const registerNames = externalSubmissionIntent
    ? allRegisterNames
    : Object.fromEntries(
      Object.entries(allRegisterNames).filter(([type]) => !externalSubmissionRegisterTypes.includes(type)),
    );
  const issueDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(new Date());
  // Shown to people in the app's one date convention; issueDate stays ISO for numbering.
  const issueDateLabel = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(new Date());
  const issueTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Paramaribo" }).format(new Date());
  // The open module is owned by the app shell: it is a screen of its own, so it belongs
  // in the browser history instead of in a state nobody can navigate back to.
  const tab = initialTab;
  const internalTabChange = useRef(false);
  const setTab = (next: ProjectTab) => {
    internalTabChange.current = true;
    onTabChange(next);
  };
  // Issues and NCRs are separate modules: the client's issue screen is for issues only.
  const findingScope: "issue" | "ncr" = tab === "ncr" ? "ncr" : "issue";
  const [visualFindingId, setVisualFindingId] = useState("");
  /** The photo the library sent here to have a problem marked on it. */
  const [visualFileId, setVisualFileId] = useState("");
  /** Set when the photo library asked for the 360° upload form instead of a normal photo. */
  const [visual360Intent, setVisual360Intent] = useState(false);
  const [drawingFindingId, setDrawingFindingId] = useState("");
  /** The checklist that was sent to the drawings screen to have its location pinned. */
  const [drawingInspectionId] = useState("");
  const [dailyWorkView, setDailyWorkView] = useState<DailyWorkView>("works_ongoing");
  /** The block of the day log the tile asked for; none when the whole day was asked for. */
  const [dayLogFocus, setDayLogFocus] = useState<DayLogFocus | undefined>(undefined);
  const openDailyWork = (view: DailyWorkView | "day") => {
    setDailyWorkView(view === "day" ? "works_ongoing" : view);
    setDayLogFocus(view === "day" ? undefined : view === "delays" ? "delay" : view);
  };
  const permissions = useProjectPermissions();
  // A module opens with its form ready, except when a link points at one record: that record is the page.
  const [wantsForm, setShowForm] = useState(initialTab !== "home" && !focusRecordId && !openAsList);
  // V5-01: the Photos tab shows the Photos form when it is opened from its Workspace tile.
  const [photoFormOpen, setPhotoFormOpen] = useState(false);
  // A picture just taken with the camera waits in the library to be described, not behind an empty form.
  const showPhotoForm = photoFormOpen && !initialCameraFiles.length;
  // What a user may write depends on the module. A reader (the client) gets the list and the
  // records, not a form that could only be refused when it is sent.
  const mayCreateHere = tab === "inspections" ? permissions.can("inspections.manage")
    : tab === "findings" || tab === "ncr" ? permissions.can("findings.create")
      : tab === "hse" ? permissions.can("hse.manage")
        : tab === "registers" ? permissions.can("records.create")
          : tab === "daily" ? permissions.canAny("reports.create", "reports.edit")
            : true;
  const showForm = wantsForm && mayCreateHere;
  const [manualRecord, setViewedRecord] = useState<ViewedWorkspaceRecord | null>(null);
  /** The tile that was tapped: HSE and HSE incident share one page and one table, but not one list. "" shows both. */
  const [hseScope, setHseScope] = useState<"" | "hse" | "hse_incident">("");
  /** The number above Issues or NCR that filters the list; it belongs to that page only. */
  const [findingStage, setFindingStage] = useState({ scope: "", stage: "" });
  const [dismissedRecordId, setDismissedRecordId] = useState("");
  const [editingFindingId, setEditingFindingId] = useState("");
  const [editingHseId, setEditingHseId] = useState("");
  const [editingRegisterId, setEditingRegisterId] = useState("");
  const [activeInspection, setActiveInspection] = useState<Inspection | null>(null);
  /** The inspection whose stored answers are on screen. */
  const [checklistLoadedId, setChecklistLoadedId] = useState("");
  const [inspectionResumeError, setInspectionResumeError] = useState("");
  const [inspectionTitle, setInspectionTitle] = useState("");
  const [inspectionTemplateId, setInspectionTemplateId] = useState("");
  /** Mockup 09 card 1 (type, category, discipline, work, drawing reference), asked before the checklist starts. */
  const [inspectionStartSpec, setInspectionStartSpec] = useState<SpecValues>({});
  /** The open inspection's own fields: card 1 again, the result and its findings, the contractor witness. */
  const [inspectionSpec, setInspectionSpec] = useState<SpecValues>({});
  const [inspectionAnswers, setInspectionAnswers] = useState<Record<string, InspectionAnswer>>({});
  const [inspectionPhotos, setInspectionPhotos] = useState<PhotoEvidence[]>([]);
  const [inspectionPhotoError, setInspectionPhotoError] = useState("");
  /** The signature under the completed checklist. */
  const [inspectionSignature, setInspectionSignature] = useState<HandwrittenSignature | null>(null);
  const [findingForm, setFindingForm] = useState<FindingForm>({ ...emptyFindingForm });
  const [findingPhotos, setFindingPhotos] = useState<PhotoEvidence[]>([]);
  const [findingPhotoError, setFindingPhotoError] = useState("");
  /** The record that was just submitted, so the link to the contractor is one tap away. */
  const [submittedFinding, setSubmittedFinding] = useState<Finding | null>(null);
  /**
   * The twelve numbered boxes of the client's own HSE observation / issue screen. The
   * heading (health, safety, environmental) and the kind of event are derived from the
   * chosen tile, so the record keeps saying both without asking twice.
   */
  const [hseForm, setHseForm] = useState({ ...emptyHseIssueForm });
  // The developer specification's own fields per form (lib/forms/spec-forms.ts).
  const [findingSpec, setFindingSpec] = useState<SpecValues>({});
  const [hseSpec, setHseSpec] = useState<SpecValues>({});
  const [registerSpec, setRegisterSpec] = useState<SpecValues>({});
  const [hsePhotos, setHsePhotos] = useState<PhotoEvidence[]>([]);
  const [hseSignature, setHseSignature] = useState<HandwrittenSignature | null>(null);
  // One short text per evidence photo, in the same order as the photos themselves.
  const [hsePhotoError, setHsePhotoError] = useState("");
  /**
   * Everything that is staged in the shared register form — the form itself, the photos,
   * the attachments, the delivery lines, the signature — belongs to one register type. It is
   * emptied whenever another register form is opened, so a photo taken for a delivery is
   * never filed with the technical instruction that is opened next.
   */
  // Whether a form was chosen for the registers tab (a tile, "New" of a form, a record): only then does the list
  // narrow to that form. After a reload the tab does not know its form and lists every register, as before (OPUS-F02).
  const [registerTypeChosen, setRegisterTypeChosen] = useState(false);
  const clearRegisterStaging = (type: string) => {
    setRegisterTypeChosen(true);
    setRegisterForm({ ...emptyControlledDocumentDraft, type });
    setRegisterSpec({});
    setAgreementForm({ ...emptyAgreementSignature });
    setAgreementRecord({ ...emptyAgreementRecord });
    setChangeOrder({ ...emptyChangeOrder });
    setDelayForm({ ...emptyDelayReport });
    setLessonForm({ ...emptyLessonLearned });
    setRegisterFiles([]);
    setRegisterCertificates([]);
    setRegisterSignature(null);
    setRegisterDrawingLocation(null);
    setRegisterPlaceFromDrawing(null);
    setRegisterContractorSignature({ ...emptyContractorSignature });
    setRegisterClientSignature({ ...emptyContractorSignature });
    setRegisterSendToApp({ contractor: false, client: false });
    setRegisterOutcome("");
    setRegisterLines([{ quantity: "", unit: "", description: "" }]);
    setRegisterPhotos([]);
    setRegisterPhotoError("");
    setRegisterNamedPhotos({});
    setRegisterDrawingId("");
    setRegisterLocationNodeId("");
  };
  const discardRegisterDraft = () => {
    registerAutosave.discard();
    clearRegisterStaging(registerForm.type);
  };
  /**
   * A parked draft is offered, never pushed back in silently: the person who reopens the
   * screen decides whether the old words are still the ones they want to send.
   */
  const hseParkedDraft = parseRecordDraft(useSyncExternalStore(
    subscribeRecordDraft,
    useCallback(() => storedRecordDraft("hse", projectId), [projectId]),
    () => null,
  ), emptyHseIssueForm);
  /** The parked issue screen, offered back the same way the HSE screen offers its own. */
  const issueParkedDraft = parseRecordDraft(useSyncExternalStore(
    subscribeRecordDraft,
    useCallback(() => storedRecordDraft("issue", projectId), [projectId]),
    () => null,
  ), emptyFindingForm);
  // Management's "Record external submission" opens the form it names. It used to open the
  // default register (materials delivery) with the document type hidden behind "Record
  // something else". The component is remounted when the intent changes, so the initial
  // state is enough.
  const [registerForm, setRegisterForm] = useState<ControlledDocumentDraft>({
    ...emptyControlledDocumentDraft,
    ...(externalSubmissionIntent ? { type: "rfi" } : {}),
  });
  const [registerSignature, setRegisterSignature] = useState<HandwrittenSignature | null>(null);
  /** Excel v5.0 "Drawing location (PDF + pin)": the drawing, page and point the work is at. */
  const [registerDrawingLocation, setRegisterDrawingLocation] = useState<DrawingLocation | null>(null);
  /** The contractor's representative signs a register item at its end (19-11-2026). */
  const [registerContractorSignature, setRegisterContractorSignature] = useState<ContractorSignatureValue>({ ...emptyContractorSignature });
  // Agreements Made (mockup 15): the client representative acknowledges next to the contractor.
  const [registerClientSignature, setRegisterClientSignature] = useState<ContractorSignatureValue>({ ...emptyContractorSignature });
  // "Not on site? Send to … app" (Word v2.0 §7.3, §14): the party is asked to sign in its portal once the record is saved.
  const [registerSendToApp, setRegisterSendToApp] = useState({ contractor: false, client: false });
  const [findingSendToApp, setFindingSendToApp] = useState(false);
  // Mockup 09: the contractor witness signs on the tablet (logged as a "witness" event) or is asked in the portal.
  const [inspectionWitness, setInspectionWitness] = useState<ContractorSignatureValue>({ ...emptyContractorSignature });
  const [inspectionSendToApp, setInspectionSendToApp] = useState(false);
  // Mockup 09, the checklist toolbar: which points are shown and whether the groups are folded.
  const [checklistView, setChecklistView] = useState<"all" | "open" | "fails">("all");
  const [checklistCollapsed, setChecklistCollapsed] = useState(false);
  const [hseSendToApp, setHseSendToApp] = useState(false);
  const [registerFiles, setRegisterFiles] = useState<File[]>([]);
  /** Materials Delivery 9.2: the certificate of a traced material (cement, steel, precast, piles). */
  const [registerCertificates, setRegisterCertificates] = useState<File[]>([]);
  const [boqFile, setBoqFile] = useState<File | null>(null);
  const [boqItems, setBoqItems] = useState<BoqImportItem[]>([]);
  const [boqError, setBoqError] = useState("");
  const [inspectionLocationNodeId, setInspectionLocationNodeId] = useState("");
  // V5-03: the inspection pin on the chosen drawing revision (Inspections row 6, mockup 09).
  const [inspectionDrawing, setInspectionDrawing] = useState<DrawingLocation | null>(null);
  const [findingLocationNodeId, setFindingLocationNodeId] = useState("");
  // V5-03: the Issue / NCR pin on the chosen drawing revision.
  const [findingDrawing, setFindingDrawing] = useState<DrawingLocation | null>(null);
  const [hseLocationNodeId, setHseLocationNodeId] = useState("");
  // V5-03: the HSE observation / incident pin on the chosen drawing revision.
  const [hseDrawing, setHseDrawing] = useState<DrawingLocation | null>(null);
  const [registerLocationNodeId, setRegisterLocationNodeId] = useState("");
  /** The building and level the chosen drawing gives a Works form (null: picked by hand). */
  const [registerPlaceFromDrawing, setRegisterPlaceFromDrawing] = useState<{ buildingId: string; levelNodeId: string } | null>(null);
  const [inspectionBuildingId, setInspectionBuildingId] = useState(() => resolveDefaultBuildingId(buildings, buildingId));
  const [findingBuildingId, setFindingBuildingId] = useState(() => resolveDefaultBuildingId(buildings, buildingId));
  /**
   * The buildings this issue or NCR covers. "All buildings" is selecting every one of
   * them, so the choice the client asked to keep is still here — it is simply no longer
   * the only way to name more than one.
   */
  const [findingBuildingIds, setFindingBuildingIds] = useState<string[]>(() => [resolveDefaultBuildingId(buildings, buildingId)].filter(Boolean));
  const chooseFindingBuildings = (next: string[]) => {
    setFindingBuildingIds(next);
    setFindingBuildingId(next[0] ?? findingBuildingId);
    setFindingLocationNodeId("");
  };
  const findingCoversEveryBuilding = buildings.length > 0 && findingBuildingIds.length === buildings.length;
  const findingBuildingsLabel = findingCoversEveryBuilding
    ? text("All buildings", "Alle gebouwen")
    : findingBuildingIds.map((id) => buildings.find((building) => building.id === id)?.name).filter(Boolean).join(" · ") || buildingName;
  const [hseBuildingId, setHseBuildingId] = useState(() => resolveDefaultBuildingId(buildings, buildingId));
  const [registerBuildingId, setRegisterBuildingId] = useState(() => resolveDefaultBuildingId(buildings, buildingId));
  const [inspectionBuildingIds, setInspectionBuildingIds] = useState(() => [resolveDefaultBuildingId(buildings, buildingId)].filter(Boolean));
  const [hseBuildingIds, setHseBuildingIds] = useState(() => [resolveDefaultBuildingId(buildings, buildingId)].filter(Boolean));
  const [registerBuildingIds, setRegisterBuildingIds] = useState(() => [resolveDefaultBuildingId(buildings, buildingId)].filter(Boolean));
  const [boqBuildingId, setBoqBuildingId] = useState(() => resolveDefaultBuildingId(buildings, buildingId));
  const [inspectionFilterBuildingId, setInspectionFilterBuildingId] = useState("");
  const [inspectionFilterLocationNodeId, setInspectionFilterLocationNodeId] = useState("");
  const [inspectionFilterDate, setInspectionFilterDate] = useState<string | null>(null);
  const [registerDrawingId, setRegisterDrawingId] = useState("");
  const [registerOutcome, setRegisterOutcome] = useState("");
  /**
   * A delivery is rarely one line: "ik moet meer kunnen invoeren onder elkaar", with
   * "wel optie voor omschrijving extra". So the quantity is a list, each line with its own
   * unit and its own words, and the register keeps every line.
   */
  const [registerLines, setRegisterLines] = useState<Array<{ quantity: string; unit: string; description: string; customUnit?: boolean }>>([{ quantity: "", unit: "", description: "" }]);
  const [registerPhotos, setRegisterPhotos] = useState<PhotoEvidence[]>([]);
  const [registerPhotoError, setRegisterPhotoError] = useState("");
  /**
   * The photos the client's own forms ask for by name and by position — the picture of the
   * issue and the picture of the result, the evidence a completed agreement is completed.
   * They are kept apart from the general pile because a pile cannot say which picture is
   * the before and which is the after; the slot they were taken in says it.
   */
  const [registerNamedPhotos, setRegisterNamedPhotos] = useState<Record<string, PhotoEvidence | null>>({});
  const setNamedPhoto = (role: string, photo: PhotoEvidence | null) =>
    setRegisterNamedPhotos((current) => ({ ...current, [role]: photo }));
  /** An agreement is text plus the two parties who made it, and who signs for them. */
  const [agreementForm, setAgreementForm] = useState({ ...emptyAgreementSignature });
  /** And the rest of the client's own form: the owner, the urgency and the completion. */
  const [agreementRecord, setAgreementRecord] = useState({ ...emptyAgreementRecord });
  /** A change order is a contract change: scope, schedule, acknowledgement and approval. */
  const [changeOrder, setChangeOrder] = useState({ ...emptyChangeOrder });
  /** A project delay report: what slipped, by how many days, and the pictures that show it. */
  const [delayForm, setDelayForm] = useState({ ...emptyDelayReport });
  /** A lesson learned: the issue, its cause, the fix, the expected result and the
   * follow-up — captured once, so the same mistake is not repeated on the next building. */
  const [lessonForm, setLessonForm] = useState({ ...emptyLessonLearned });
  /*
   * Autosave. Every form of this workspace keeps what was typed on the device, per project, and
   * puts it back when the person returns from another tab, a reload or a call. Opening a form
   * and leaving it writes nothing; sending the record or choosing "Start over" removes it.
   */
  const openForNew = showForm && !activeInspection;
  // An edit has a draft of its own, tied to the version it started from: leaving halfway loses nothing, a record changed
  // since then starts from what is stored, and the draft of a new record is never touched by it.
  const editDraftId = (kind: string, id: string, version: number | undefined) => `form:${kind}-edit:${id}:${version ?? 0}`;
  const findingAutosave = useFormAutosave({
    id: editingFindingId ? editDraftId("finding", editingFindingId, data.findings.find((item) => item.id === editingFindingId)?.version) : `form:${findingScope}:${projectId}`,
    enabled: openForNew && (tab === "findings" || tab === "ncr"),
    value: { findingForm, findingSpec, findingPhotos, findingBuildingId, findingBuildingIds, findingLocationNodeId, findingDrawing },
    restore: (draft) => {
      setFindingForm((current) => ({ ...current, ...draft.findingForm }));
      // A draft from before the sheet fields were kept has none.
      setFindingSpec(draft.findingSpec ?? {});
      setFindingDrawing(draft.findingDrawing ?? null);
      setFindingPhotos(Array.isArray(draft.findingPhotos) ? draft.findingPhotos : []);
      if (draft.findingBuildingId) setFindingBuildingId(draft.findingBuildingId);
      if (draft.findingBuildingIds?.length) setFindingBuildingIds(draft.findingBuildingIds);
      setFindingLocationNodeId(draft.findingLocationNodeId ?? "");
    },
  });
  // The HSE Incident Registration tile and the HSE observation tile are two forms (Excel sheets 07 and 14): each keeps its
  // own draft, so opening one never puts back the other's.
  const hseDraftIsIncident = hseForm.issueType === "incident" || hseForm.issueType === "near_miss";
  const hseAutosave = useFormAutosave({
    id: editingHseId ? editDraftId("hse", editingHseId, data.hseEvents.find((item) => item.id === editingHseId)?.version) : hseDraftIsIncident ? `form:hse-incident:${projectId}` : `form:hse:${projectId}`,
    enabled: openForNew && tab === "hse",
    value: { hseForm, hseSpec, hsePhotos, hseSignature, hseBuildingId, hseBuildingIds, hseLocationNodeId, hseDrawing },
    restore: (draft) => {
      setHseForm((current) => ({ ...current, ...draft.hseForm }));
      setHseSpec(draft.hseSpec ?? {});
      setHseDrawing(draft.hseDrawing ?? null);
      setHsePhotos(Array.isArray(draft.hsePhotos) ? draft.hsePhotos : []);
      setHseSignature(draft.hseSignature ?? null);
      if (draft.hseBuildingId) setHseBuildingId(draft.hseBuildingId);
      if (draft.hseBuildingIds?.length) setHseBuildingIds(draft.hseBuildingIds);
      setHseLocationNodeId(draft.hseLocationNodeId ?? "");
    },
  });
  const registerAutosave = useFormAutosave({
    id: editingRegisterId ? editDraftId("register", editingRegisterId, data.registerEntries.find((item) => item.id === editingRegisterId)?.version) : `form:register:${registerForm.type}:${projectId}`,
    enabled: openForNew && tab === "registers",
    value: {
      registerForm, registerSpec, registerSignature, registerContractorSignature, registerClientSignature, registerDrawingLocation, registerFiles, registerCertificates, registerLines, registerPhotos, registerNamedPhotos, registerOutcome,
      registerDrawingId, registerLocationNodeId, registerBuildingId, registerBuildingIds,
      agreementForm, agreementRecord, changeOrder, delayForm, lessonForm,
    },
    restore: (draft) => {
      setRegisterForm((current) => ({ ...current, ...draft.registerForm }));
      setRegisterSpec(draft.registerSpec ?? {});
      setRegisterDrawingLocation(draft.registerDrawingLocation ?? null);
      setRegisterContractorSignature({ ...emptyContractorSignature, ...draft.registerContractorSignature });
      setRegisterClientSignature({ ...emptyContractorSignature, ...draft.registerClientSignature });
      setRegisterSignature(draft.registerSignature ?? null);
      setRegisterFiles(Array.isArray(draft.registerFiles) ? draft.registerFiles : []);
      setRegisterCertificates(Array.isArray(draft.registerCertificates) ? draft.registerCertificates : []);
      if (Array.isArray(draft.registerLines) && draft.registerLines.length) setRegisterLines(draft.registerLines);
      setRegisterPhotos(Array.isArray(draft.registerPhotos) ? draft.registerPhotos : []);
      setRegisterNamedPhotos(draft.registerNamedPhotos ?? {});
      setRegisterOutcome(draft.registerOutcome ?? "");
      setRegisterDrawingId(draft.registerDrawingId ?? "");
      setRegisterLocationNodeId(draft.registerLocationNodeId ?? "");
      if (draft.registerBuildingId) setRegisterBuildingId(draft.registerBuildingId);
      if (draft.registerBuildingIds?.length) setRegisterBuildingIds(draft.registerBuildingIds);
      setAgreementForm((current) => ({ ...current, ...draft.agreementForm }));
      setAgreementRecord((current) => ({ ...current, ...draft.agreementRecord }));
      setChangeOrder((current) => ({ ...current, ...draft.changeOrder }));
      setDelayForm((current) => ({ ...current, ...draft.delayForm }));
      setLessonForm((current) => ({ ...current, ...draft.lessonForm }));
    },
  });
  const inspectionAutosave = useFormAutosave({
    id: `form:inspection-start:${projectId}`,
    enabled: showForm && !activeInspection && tab === "inspections",
    value: { inspectionTitle, inspectionTemplateId, inspectionBuildingId, inspectionBuildingIds, inspectionLocationNodeId, inspectionStartSpec, inspectionDrawing },
    restore: (draft) => {
      setInspectionTitle(draft.inspectionTitle ?? "");
      setInspectionStartSpec(draft.inspectionStartSpec ?? {});
      setInspectionDrawing(draft.inspectionDrawing ?? null);
      setInspectionTemplateId(draft.inspectionTemplateId ?? "");
      if (draft.inspectionBuildingId) setInspectionBuildingId(draft.inspectionBuildingId);
      if (draft.inspectionBuildingIds?.length) setInspectionBuildingIds(draft.inspectionBuildingIds);
      setInspectionLocationNodeId(draft.inspectionLocationNodeId ?? "");
    },
  });
  /** The open checklist, on this device until it is saved: another screen, a reload or a dropped page loses nothing. */
  const checklistAutosave = useFormAutosave({
    id: `form:inspection:${activeInspection?.id ?? ""}`,
    // Only after the stored answers are on screen, so the draft is laid over them and not the other way round.
    enabled: Boolean(activeInspection) && checklistLoadedId === activeInspection?.id && inspectionOpen(activeInspection!),
    value: { inspectionAnswers, inspectionSpec, inspectionDrawing, inspectionSignature, inspectionWitness, inspectionPhotos, inspectionSendToApp, inspectionTitle, inspectionBuildingId, inspectionBuildingIds, inspectionLocationNodeId },
    restore: (draft) => {
      setInspectionAnswers((current) => ({ ...current, ...draft.inspectionAnswers }));
      setInspectionSpec(draft.inspectionSpec ?? {});
      setInspectionDrawing(draft.inspectionDrawing ?? null);
      setInspectionSignature(draft.inspectionSignature ?? null);
      setInspectionWitness({ ...emptyContractorSignature, ...draft.inspectionWitness });
      setInspectionPhotos(Array.isArray(draft.inspectionPhotos) ? draft.inspectionPhotos : []);
      setInspectionSendToApp(Boolean(draft.inspectionSendToApp));
      if (draft.inspectionTitle) setInspectionTitle(draft.inspectionTitle);
      if (draft.inspectionBuildingId) setInspectionBuildingId(draft.inspectionBuildingId);
      if (draft.inspectionBuildingIds?.length) setInspectionBuildingIds(draft.inspectionBuildingIds);
      setInspectionLocationNodeId(draft.inspectionLocationNodeId ?? "");
    },
  });
  /**
   * Every numbered record in this project, so the workspace search can find a document
   * back from the unique code that stands on it — on paper, in an e-mail or on a photo.
   */
  const recordDirectory = useMemo(() => buildRecordDirectory({ ...data, buildings }), [buildings, data]);
  // Everything this workspace already knows about the project is offered inside the marking
  // pad, so a marker on a photo can say which building, floor, room and party it belongs to.
  const markupOptions = useMemo(() => ({
    buildings: buildings.map((building) => ({ id: building.id, label: building.name })),
    locations: data.locationNodes.map((node) => ({ id: node.id, label: locationBreadcrumb(data.locationNodes, node.id), buildingId: node.building_id })),
    parties: parties.map((party) => ({ id: party.id, label: party.name })),
  }), [buildings, data.locationNodes, parties]);
  const requiredLocationDepth = data.settings?.required_location_depth ?? "building";
  const exactLocationRequired = requiredLocationDepth !== "building";
  const registerContextLabel = registerBuildingIds.length === buildings.length
    ? text("Whole project · all buildings", "Hele project · alle gebouwen")
    : registerBuildingIds.map((selectedId) => buildings.find((building) => building.id === selectedId)?.name).filter(Boolean).join(" · ") || buildingName;
  // Drawings of the chosen building, so a controlled document can point at the plan it
  // belongs to instead of only naming a floor.
  const registerDrawings = data.files.filter((file) => (
    file.category === "drawing"
    && file.status === "available"
    && (!file.building_id || file.building_id === registerBuildingId)
  ));
  const documentIssuerOptions = Array.from(new Set([
    currentUserName,
    ...companyEmployees.map((employee) => employee.displayName?.trim() || employee.email),
  ].filter(Boolean)));
  const recordContextLabel = (recordBuildingId: string | null, locationNodeId?: string | null, recordBuildingIds?: string[]) => {
    const linkedIds = recordBuildingIds?.length ? recordBuildingIds : recordBuildingId ? [recordBuildingId] : [];
    const recordBuilding = linkedIds
      .map((linkedId) => buildings.find((building) => building.id === linkedId)?.name)
      .filter(Boolean)
      .join(" · ") || text("Project-wide", "Projectbreed");
    const exactLocation = locationBreadcrumb(data.locationNodes, locationNodeId);
    return exactLocation ? `${recordBuilding} → ${exactLocation}` : recordBuilding;
  };
  /** The days this project actually inspected, newest first, for the lookup. */
  const inspectionDates = Array.from(new Set(data.inspections
    .map((inspection) => inspection.completed_at ?? inspection.started_at ?? inspection.planned_at)
    .filter((stamp): stamp is string => Boolean(stamp))
    .map((stamp) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(new Date(stamp)))))
    .sort((left, right) => right.localeCompare(left));
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(new Date());
  /** "Automatisch": until a date is chosen, the lookup shows today when an inspection exists today. */
  const effectiveInspectionDate = inspectionFilterDate ?? (inspectionDates.includes(todayKey) ? todayKey : "");
  const filteredInspections = data.inspections.filter((inspection) => {
    if (inspection.id === focusRecordId) return true;
    if (inspectionFilterBuildingId && !(inspection.building_ids?.length ? inspection.building_ids : [inspection.building_id]).includes(inspectionFilterBuildingId)) return false;
    if (inspectionFilterLocationNodeId && inspection.location_node_id !== inspectionFilterLocationNodeId) return false;
    if (effectiveInspectionDate) {
      const recordedAt = inspection.completed_at ?? inspection.started_at ?? inspection.planned_at;
      if (!recordedAt || new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(new Date(recordedAt)) !== effectiveInspectionDate) return false;
    }
    return true;
  });
  const inspectionTemplates = data.templates
    .filter((template) => template.module === "inspection" && template.status === "published")
    .sort((left, right) => {
      const plannedWork = projectStartAnswers?.plannedWork.toLowerCase() ?? "";
      const relevant = (template: typeof left) => {
        const anchorTemplate = ["LIB-101", "LIB-102", "LIB-103"].includes(template.code);
        return anchorTemplate && /(anchor|anker|concrete|beton|stort)/i.test(plannedWork);
      };
      return Number(relevant(right)) - Number(relevant(left)) || left.name.localeCompare(right.name);
    });
  const activeTemplate = data.templates.find((template) => template.id === activeInspection?.template_id);
  const anchorWorkPlanned = /(anchor|anker|concrete|beton|stort)/i.test(projectStartAnswers?.plannedWork ?? "");
  const missingAnchorChecklistCodes = anchorChecklistCodes.filter((code) => !data.templates.some(
    (template) => template.project_id === projectId && template.code === code && template.status === "published",
  ));
  const checklistSections = activeTemplate
    ? [...new Set(activeTemplate.items.map((item) => item.section))].map((section) => ({
        section,
        items: activeTemplate.items.filter((item) => item.section === section),
      }))
    : [];
  const answeredChecklistItems = activeTemplate
    ? activeTemplate.items.filter((item) => checklistItemAnswered(item, inspectionAnswers[item.id])).length
    : 0;
  // Mockup 09 / Excel Inspections 15: the result is suggested from the checklist (any Fail → Re-inspection Required,
  // every point Pass or N/A → Accepted); the inspector may change it.
  const checklistFailCount = activeTemplate ? activeTemplate.items.filter((item) => ["no", "fail"].includes(inspectionAnswers[item.id]?.result ?? "")).length : 0;
  const suggestedInspectionResult = !activeTemplate ? "" : checklistFailCount ? "Re-inspection Required" : answeredChecklistItems === activeTemplate.items.length ? "Accepted" : "";
  const inspectionSpecValues: SpecValues = { ...inspectionSpec, inspection_result: inspectionSpec.inspection_result || suggestedInspectionResult };
  const inspectionNeedsFindings = ["Accepted with Comments", "Rejected", "Re-inspection Required", "Not Ready for Inspection"].includes(String(inspectionSpecValues.inspection_result ?? ""));
  const openChecklistPoints = activeTemplate ? activeTemplate.items.filter((item) => item.required && !checklistItemAnswered(item, inspectionAnswers[item.id])).length : 0;
  const inspectionStillNeeded = activeTemplate ? [
    ...(openChecklistPoints ? [text(`${openChecklistPoints} checklist points`, `${openChecklistPoints} checklistpunten`)] : []),
    ...specMissing("inspection", inspectionSpecValues, language),
  ] : [];
  const selectedInspectionTemplate = inspectionTemplates.find((template) => template.id === (inspectionTemplateId || inspectionTemplates[0]?.id));
  const inspectionStartNeeded = [
    // The exact location (row 8) is required when the checklist is completed; a planned inspection may start without it.
    ...specMissing("inspection", inspectionStartSpec, language, ["inspection_result", "exact_location"]),
    ...(exactLocationRequired && !inspectionLocationNodeId ? [text("Exact location", "Exacte locatie")] : []),
  ];
  // Excel Inspections 5: "<Type / Category> – <Location> – <date>", until the inspector writes a title of their own.
  const suggestedInspectionTitle = [
    String(inspectionStartSpec.inspection_category || inspectionStartSpec.inspection_type || selectedInspectionTemplate?.name || text("Inspection", "Inspectie")),
    inspectionLocationNodeId ? locationBreadcrumb(data.locationNodes, inspectionLocationNodeId) : buildings.find((building) => building.id === inspectionBuildingId)?.name ?? buildingName,
    issueDateLabel,
  ].join(" – ");
  const online = typeof navigator === "undefined" ? true : navigator.onLine;
  // Every form says the same thing about a photo, because a photo works the same in
  // every form: tap it to describe it, mark it or throw it away.
  const photoCaptureHint = text("Tap a photo to describe, mark or remove it.", "Tik op een foto om te omschrijven, te markeren of te verwijderen.");
  /** The record screens show a strip of pictures, not a list, so the sentence says so. */
  const photoStripHint = text(
    "Tap a photo to describe it, mark it or remove it.",
    "Tik op een foto om die te omschrijven, te markeren of te verwijderen.",
  );
  const scopedFindings = data.findings.filter((finding) => finding.id === focusRecordId || (findingScope === "ncr"
    ? finding.finding_type === "ncr"
    : finding.finding_type !== "ncr"));
  const activeStage = findingStage.scope === findingScope ? findingStage.stage : "";
  const stagedFindings = scopedFindings.filter((finding) => !activeStage || findingStages[activeStage].includes(finding.status) || finding.id === focusRecordId);
  const droppedFindings = scopedFindings.filter((finding) => ["rejected", "cancelled"].includes(finding.status)).length;
  /** The three headings of the client's HSE form, as they read in a list. */
  const hseCategoryLabels: Record<string, string> = {
    health: text("Health", "Gezondheid"),
    safety: text("Safety", "Veiligheid"),
    environmental: text("Environmental", "Milieu"),
  };
  /**
   * The standard HSE records the client asked to be able to pick: one tap fills the tile,
   * the severity, what was observed and what was already done, and every box stays
   * editable afterwards.
   */
  const hseTileLabel = (tile: (typeof hseIssueTypes)[number]) => text(tile.en, tile.nl);
  /** The tile that is selected, with the heading and the event kind it stands for. */
  const hseIssueTile = hseIssueTypes.find((tile) => tile.id === hseForm.issueType) ?? hseIssueTypes[0];
  const hseCategoryOption = hseIssueCategories.find((option) => option.id === hseForm.issueCategory);
  /** Section 9 shows the deadline the severity implies until somebody sets another one. */
  const hseDueValue = hseForm.dueAt || recordDueDateTimeDefault(hseForm.severity);
  const hsePriority = hseForm.severity === "critical" ? "critical" : hseForm.severity === "high" ? "high" : hseForm.severity === "medium" ? "normal" : "low";
  // High and critical events are opened as action required by the database itself, so the
  // screen says the status the record will actually get.
  const hseStatusLabel = hseForm.severity === "high" || hseForm.severity === "critical"
    ? text("Action required", "Actie vereist")
    : text("Open", "Open");
  /** Section 8 of both screens: the colleagues who can be made responsible, with the role they carry here. */
  const responsiblePeople = companyEmployees.map((member) => {
    const projectRole = member.projectRoles.find((role) => role.projectId === projectId);
    const name = member.displayName?.trim() || member.email;
    return { id: member.userId, name, role: projectRole?.roleName ?? member.organizationRoles[0]?.name ?? "" };
  });
  /** Section 1: the tile decides the heading of the form and the kind of event it is. */
  /** The HSE incident tile opens the HSE form with the Incident tile already chosen. */
  const applyHsePreset = (eventType: string) => {
    setHseScope(eventType === "incident" ? "hse_incident" : "hse");
    const tile = hseIssueTypes.find((option) => option.eventType === eventType && option.id === eventType)
      ?? hseIssueTypes.find((option) => option.eventType === eventType)
      ?? hseIssueTypes[0];
    // Moving between the HSE observation form and the HSE Incident Registration form starts that form afresh: an
    // observation's draft is never carried into an incident (each has its own autosaved draft).
    const incident = (id: string) => id === "incident" || id === "near_miss";
    if (incident(tile.id) !== hseDraftIsIncident) resetHseForm();
    setHseForm((current) => {
      // The HSE tile opens the observation form: an observation already on screen keeps its own type.
      if (!incident(tile.id) && !incident(current.issueType)) return current;
      return { ...(incident(current.issueType) === incident(tile.id) ? current : emptyHseIssueForm), type: tile.eventType, issueType: tile.id, category: tile.category };
    });
  };
  /** Section 7 as one sentence, so every report that already reads the measure keeps working. */
  const hseImmediateMeasure = (form: HseIssueForm) => {
    const taken = immediateActionsTaken.filter((action) => form.immediateActions.includes(action.id)).map((action) => text(action.en, action.nl));
    if (form.immediateActionOther.trim()) taken.push(form.immediateActionOther.trim());
    return taken.join(" · ");
  };
  /**
   * The client's issue screen is the same shape as the HSE one: numbered sections, one
   * grid of tiles and a bar underneath. What differs is what is filed — the kind of
   * issue, and the register it lands in.
   */
  /** The number both screens show while the record is being written. */
  const recordYear = issueDate.slice(0, 4);
  // Record IDs of developer package v5: <PROJECT>-<FORM CODE>-<YYYY>-<NNNN>; the database assigns the same number on submit.
  const nextIssueNumber = nextRecordId(data.findings.map((finding) => finding.finding_number), projectCode, "issue", recordYear);
  const nextHseNumber = nextRecordId(data.hseEvents.map((event) => event.event_number), projectCode, hseForm.type === "incident" || hseForm.type === "near_miss" ? "hse_incident" : "hse", recordYear);
  /**
   * The chip in the head of the record screens is not only a light: it is the way to push
   * what is still on the device. "Data will sync" has to be something you can also ask for.
   */
  const syncWaitingRecordsNow = () => void run(
    async () => {
      await syncOfflineRecords(client, projectId);
      await syncQueuedEvidenceNow();
    },
    text("Sent to the project.", "Naar het project verzonden."),
  );
  /** The line the client's own screens carry: what the app already filled in by itself. */
  const syncChip = online ? { label: text("Online", "Online"), detail: "" } : { label: text("Offline", "Offline"), detail: "" };
  const issueTile = issueTypeTiles.find((tile) => tile.id === findingForm.issueType) ?? issueTypeTiles[0];
  const issueTileLabel = (tile: { en: string; nl: string }) => text(tile.en, tile.nl);
  const issueCategoryOption = issueCategories.find((option) => option.id === findingForm.issueCategory);
  const ncrCategoryOption = ncrCategories.find((option) => option.id === findingForm.ncrCategory);
  const ncrWorkTypeOption = ncrWorkTypes.find((option) => option.id === findingForm.ncrWorkType);
  const issuePriority = findingForm.severity === "critical" ? "critical" : findingForm.severity === "high" ? "high" : findingForm.severity === "medium" ? "normal" : "low";
  // A record with somebody's name on it opens as assigned; without one it opens as open.
  const issueStatusLabel = findingForm.responsibleUserId || findingForm.responsiblePartyId
    ? text("Assigned", "Toegewezen")
    : text("Open", "Open");
  /** Section 9 shows the deadline the severity implies until somebody sets another one. */
  const resetFindingForm = (scope: "issue" | "ncr" = findingScope) => {
    setFindingSendToApp(false);
    setFindingForm({ ...emptyFindingForm, type: scope === "ncr" ? "ncr" : "deficiency" });
    setFindingPhotos([]);
    setFindingPhotoError("");
    setFindingLocationNodeId("");
    setFindingDrawing(null);
    setFindingSpec({});
    const defaultId = resolveDefaultBuildingId(buildings, buildingId);
    setFindingBuildingId(defaultId);
    setFindingBuildingIds(defaultId ? [defaultId] : []);
    setEditingFindingId("");
  };
  const resetHseForm = () => {
    setHseSendToApp(false);
    // The incident form stays the incident form after a save, a cancel or "Start over".
    const incidentTile = hseDraftIsIncident ? hseIssueTypes.find((tile) => tile.id === "incident") : undefined;
    setHseForm({ ...emptyHseIssueForm, ...(incidentTile ? { type: incidentTile.eventType, issueType: incidentTile.id, category: incidentTile.category } : {}) });
    setHsePhotos([]);
    setHsePhotoError("");
    setHseLocationNodeId("");
    setHseDrawing(null);
    setHseSignature(null);
    setHseSpec({});
    const defaultId = resolveDefaultBuildingId(buildings, buildingId);
    setHseBuildingId(defaultId);
    setHseBuildingIds(defaultId ? [defaultId] : []);
    setEditingHseId("");
  };
  const storedCategoryId = (value: string | null | undefined, options: ReadonlyArray<{ id: string; en: string; nl: string }>) => {
    const normalized = (value ?? "").trim().toLocaleLowerCase();
    return options.find((option) => [option.id, option.en, option.nl].some((candidate) => candidate.toLocaleLowerCase() === normalized))?.id ?? "";
  };
  /** Which specification form, values and sign-off profile belong to an opened record. */
  const viewedRecordSignoff = (record: ViewedWorkspaceRecord): { form: SpecFormKey; values: SpecValues; profile: string; kind: "finding" | "hse_event" | "register_entry" | "inspection" } | null => {
    if (record.kind === "finding") {
      const finding = data.findings.find((item) => item.id === record.id);
      if (!finding) return null;
      const form: SpecFormKey = finding.finding_type === "ncr" ? "ncr" : "issue";
      return { form, values: ((finding.issue_management as Record<string, unknown> | null)?.spec ?? {}) as SpecValues, profile: workflowProfiles[form], kind: "finding" };
    }
    if (record.kind === "hse") {
      const event = data.hseEvents.find((item) => item.id === record.id);
      if (!event) return null;
      const form: SpecFormKey = isHseIncident(event) ? "hse_incident" : "hse";
      return { form, values: (event.spec ?? {}) as SpecValues, profile: workflowProfiles[form], kind: "hse_event" };
    }
    if (record.kind === "register_entry") {
      const entry = data.registerEntries.find((item) => item.id === record.id);
      if (!entry || !(entry.register_type in specForms)) return null;
      const form = entry.register_type as SpecFormKey;
      return { form, values: ((entry.details ?? {}).spec ?? {}) as SpecValues, profile: workflowProfiles[form], kind: "register_entry" };
    }
    if (record.kind === "inspection") {
      const inspection = data.inspections.find((item) => item.id === record.id);
      return { form: "inspection", values: (inspection?.spec ?? {}) as SpecValues, profile: workflowProfiles.inspection, kind: "inspection" };
    }
    return null;
  };
  const inspectionRecord = (inspection: Inspection): ViewedWorkspaceRecord => ({
    kind: "inspection", id: inspection.id, code: inspection.inspection_number, title: inspection.title,
    status: statusText(inspection.status, text),
    meta: `${recordContextLabel(inspection.building_id, inspection.location_node_id, inspection.building_ids)} · ${formatDate(inspection.completed_at ?? inspection.started_at ?? inspection.planned_at, locale)}`,
  });
  const viewInspection = (inspection: Inspection) => setViewedRecord(inspectionRecord(inspection));
  const placeFindingFromDrawing = ({ buildingId: drawingBuilding, levelNodeId }: { buildingId: string; levelNodeId: string }) => {
    if (drawingBuilding && buildings.some((building) => building.id === drawingBuilding)) chooseFindingBuildings([drawingBuilding]);
    setFindingLocationNodeId(levelNodeId);
  };
  const editFinding = (finding: Finding) => {
    const issue = finding.issue_management ?? {};
    setFindingForm({
      ...emptyFindingForm,
      type: finding.finding_type,
      title: finding.title,
      description: finding.description,
      severity: finding.severity,
      responsiblePartyId: finding.responsible_party_id ?? "",
      responsibleUserId: finding.assigned_user_id ?? "",
      responsiblePerson: issue.responsible_person ?? "",
      issueType: issue.issue_type ?? "quality",
      issueCategory: storedCategoryId(issue.issue_category, issueCategories) || String(issue.issue_category ?? ""),
      immediateActions: issue.immediate_actions ?? [],
      immediateActionOther: issue.immediate_action_other ?? "",
      rootCause: issue.root_cause ?? "",
      latitude: issue.latitude == null ? "" : String(issue.latitude),
      longitude: issue.longitude == null ? "" : String(issue.longitude),
      impactSummary: issue.impact_summary ?? "",
      actionSteps: issue.action_steps ?? "",
      escalationRequired: Boolean(issue.escalation_required),
      disposition: issue.disposition ?? "to_be_corrected",
      expectedResolutionDate: (issue.expected_resolution_date ?? siteLocal(finding.due_at)).slice(0, 10),
      sourceCatalogSubject: issue.source_catalog_subject ?? "",
      dateIdentified: (issue.date_identified ?? siteLocal(finding.created_at)).slice(0, 10),
      referenceChecklist: issue.reference_checklist ?? "",
      recommendedAction: issue.recommended_action ?? "",
      recommendedActionDetail: issue.recommended_action_detail ?? "",
      remarks: issue.remarks ?? "",
      signedBy: issue.signed_by ?? "",
      signedAt: issue.signed_at ?? "",
      signatureImage: issue.signature_image ?? "",
      signedPosition: issue.signed_position ?? "",
      ncrCategory: storedCategoryId(issue.ncr_category, ncrCategories),
      ncrWorkType: storedCategoryId(issue.ncr_work_type, ncrWorkTypes),
      responsibleRole: (["client", "contractor", "supervision"].includes(String(issue.responsible_role)) ? issue.responsible_role : "") as ResponsibleRole,
      contractorSignature: contractorSignatureFrom(issue as Record<string, unknown>),
    });
    setFindingBuildingId(finding.building_id);
    setFindingBuildingIds(finding.building_ids?.length ? finding.building_ids : [finding.building_id]);
    setFindingLocationNodeId(finding.location_node_id ?? "");
    setFindingDrawing(recordPinLocation(data.drawingPins ?? [], data.files, "observation", finding.id));
    setFindingPhotos([]);
    setFindingSpec({ ...(((issue as Record<string, unknown>).spec ?? {}) as SpecValues), __stored: "yes" });
    setEditingFindingId(finding.id);
    setViewedRecord(null);
    setShowForm(true);
    window.scrollTo({ top: 0 });
  };
  const findingRecord = (finding: Finding): ViewedWorkspaceRecord => ({
    kind: "finding", id: finding.id, code: finding.finding_number, title: finding.title,
    status: statusText(finding.status, text), description: finding.description,
    meta: `${recordContextLabel(finding.building_id, finding.location_node_id, finding.building_ids)} · ${formatDate(finding.created_at, locale)}`,
  });
  const viewFinding = (finding: Finding) => setViewedRecord(findingRecord(finding));
  const editHse = (event: HseEvent) => {
    setHseForm({
      ...emptyHseIssueForm,
      issueType: event.issue_type ?? "safety",
      category: event.hse_category ?? "safety",
      type: event.event_type,
      title: event.title,
      // The sheet's own category first; the record's column was left empty for it in older records.
      issueCategory: String(event.spec?.hse_category || event.spec?.incident_category || storedCategoryId(event.issue_category, hseIssueCategories) || event.issue_category || ""),
      severity: event.severity,
      description: event.description,
      immediateActions: event.immediate_actions ?? [],
      immediateActionOther: event.immediate_action_other ?? "",
      responsibleUserId: event.responsible_user_id ?? "",
      responsiblePerson: event.responsible_person ?? "",
      dueAt: siteLocal(event.due_at),
      rootCause: event.root_cause ?? "",
      correctiveAction: event.corrective_action ?? "",
      notes: event.notes ?? "",
      latitude: event.latitude == null ? "" : String(event.latitude),
      longitude: event.longitude == null ? "" : String(event.longitude),
      confidential: event.confidential,
      responsibleRole: (["client", "contractor", "supervision"].includes(String(event.responsible_role)) ? event.responsible_role : "") as ResponsibleRole,
      contractorSignature: contractorSignatureFrom(event as unknown as Record<string, unknown>),
    });
    setHseBuildingId(event.building_id);
    setHseBuildingIds(event.building_ids?.length ? event.building_ids : [event.building_id]);
    setHseLocationNodeId(event.location_node_id ?? "");
    setHseDrawing(recordPinLocation(data.drawingPins ?? [], data.files, "hse_event", event.id));
    setHseSignature(signatureFromDetails(event.signed_by, event.signed_at, event.signature_image));
    setHsePhotos([]);
    setHseSpec({ ...((event.spec ?? {}) as SpecValues), __stored: "yes" });
    setEditingHseId(event.id);
    setViewedRecord(null);
    setShowForm(true);
    window.scrollTo({ top: 0 });
  };
  const hseRecord = (event: HseEvent): ViewedWorkspaceRecord => ({
    kind: "hse", id: event.id, code: event.event_number, title: event.title,
    status: statusText(event.status, text), description: event.description,
    meta: `${recordContextLabel(event.building_id, event.location_node_id, event.building_ids)} · ${formatDate(event.occurred_at, locale)}`,
  });
  const viewHse = (event: HseEvent) => setViewedRecord(hseRecord(event));
  const registerRecord = (entry: RegisterEntry): ViewedWorkspaceRecord => ({
    kind: "register_entry", id: entry.id, code: entry.entry_number, title: entry.title,
    status: statusText(entry.status, text),
    description: [
      String(entry.details?.description ?? ""),
      ...deliveryLinesFromDetails(entry.details).map((line) => [deliveryLineLabel(line), line.description].filter(Boolean).join(" · ")),
    ].filter(Boolean).join("\n"),
    meta: `${recordContextLabel(entry.building_id, entry.location_node_id, entry.building_ids)} · ${formatDate(entry.occurred_at, locale)}`,
  });
  const dailyRecord = (record: DailyWorkRecord, title: string, meta: string): ViewedWorkspaceRecord => ({
    kind: "daily_work",
    id: record.id,
    code: text("Day log", "Daglog"),
    title,
    status: record.signed_by ? text("Signed", "Ondertekend") : text("Saved", "Opgeslagen"),
    meta,
    // The line the list showed is the title; the rest of the day stands below it once.
    description: [
      record.work_ongoing ? `${text("Works ongoing", "Werkzaamheden gaande")}: ${record.work_ongoing}` : "",
      record.work_performed ? `${text("Works completed", "Werkzaamheden afgerond")}: ${record.work_performed}` : "",
      record.tomorrow_plan ? `${text("Plan for tomorrow", "Planning morgen")}: ${record.tomorrow_plan}` : "",
    ].filter((line) => line && !line.endsWith(`: ${title}`)).join("\n"),
  });
  const linkedInspection = tab === "inspections" && data.inspections.find((item) => item.id === focusRecordId);
  const linkedFinding = (tab === "findings" || tab === "ncr") && data.findings.find((item) => item.id === focusRecordId);
  const linkedHse = tab === "hse" && data.hseEvents.find((item) => item.id === focusRecordId);
  // G09: a link to a register entry (change order, technical instruction, delivery …) opens that entry as well.
  const linkedRegister = tab === "registers" && data.registerEntries.find((item) => item.id === focusRecordId);
  const hseListScope = linkedHse ? (isHseIncident(linkedHse) ? "hse_incident" : "hse") : hseScope;
  const listedHse = data.hseEvents.filter((event) => !hseListScope || isHseIncident(event) === (hseListScope === "hse_incident"));
  const linkedDaily = tab === "daily" && (data.dailyWork ?? []).find((item) => item.id === focusRecordId);
  const linkedDay = linkedDaily ? (data.dayReports ?? []).find((report) => report.id === linkedDaily.day_report_id)?.report_date : undefined;
  const viewedRecord = manualRecord ?? (dismissedRecordId === focusRecordId ? null
    : linkedInspection ? inspectionRecord(linkedInspection)
    : linkedFinding ? findingRecord(linkedFinding)
    : linkedHse ? hseRecord(linkedHse)
    : linkedRegister ? registerRecord(linkedRegister)
    : linkedDaily ? dailyRecord(linkedDaily, linkedDaily.day_summary || linkedDaily.work_performed || "", [
      new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(new Date(linkedDay ? `${linkedDay}T12:00:00-03:00` : linkedDaily.created_at)),
      recordContextLabel(linkedDaily.building_id, null, linkedDaily.building_ids),
    ].join(" · ")) : null);
  const closeViewedRecord = () => {
    setViewedRecord(null);
    if (viewedRecord?.id === focusRecordId) {
      setDismissedRecordId(focusRecordId);
      clearFocusedRecord?.();
    }
  };
  // The window stays open while the record changes (a sign-off, an assignment): what it says and allows follows the stored record.
  const viewedRows: Array<{ id: string; status: string; assigned_user_id?: string | null }> = !viewedRecord ? []
    : viewedRecord.kind === "inspection" ? data.inspections
    : viewedRecord.kind === "finding" ? data.findings
    : viewedRecord.kind === "hse" ? data.hseEvents
    : viewedRecord.kind === "register_entry" ? data.registerEntries.map((entry) => ({ id: entry.id, status: registerState(entry) })) : [];
  const viewedRow = viewedRows.find((row) => row.id === viewedRecord?.id);
  const mayEdit = (kind: ManagedRecordKind, status: string) => mayEditRecord(permissions.can, kind, status);
  const mayWithdraw = (kind: ManagedRecordKind, status: string, assignedUserId?: string | null) => mayWithdrawRecord(permissions.can, kind, status, Boolean(assignedUserId) && assignedUserId === currentUserId);
  const editRegister = (entry: RegisterEntry) => {
    const details = entry.details ?? {};
    setRegisterDrawingLocation((details.drawing_location ?? null) as DrawingLocation | null);
    setRegisterSpec({ ...((details.spec ?? {}) as SpecValues), __stored: "yes" });
    setRegisterForm({
      ...emptyControlledDocumentDraft,
      type: entry.register_type,
      title: entry.title,
      details: String(details.description ?? ""),
      dueDate: siteLocal(entry.due_at).slice(0, 10),
      revision: String(details.revision ?? "0"),
      requestedTo: String(details.requested_to ?? ""),
      issuerName: String(details.issued_by ?? ""),
      signedBy: entry.signed_by ?? String(details.signed_by ?? ""),
      signedAt: entry.signed_at ?? String(details.signed_at ?? ""),
      signatureImage: entry.signature_image ?? String(details.signature_image ?? ""),
      issuerPosition: String(details.issuer_position ?? emptyControlledDocumentDraft.issuerPosition),
      issuerCompany: String(details.issuer_company ?? emptyControlledDocumentDraft.issuerCompany),
      discipline: String(details.discipline ?? emptyControlledDocumentDraft.discipline),
      priority: String(details.priority ?? emptyControlledDocumentDraft.priority),
      relatedReference: String(details.related_reference ?? ""),
      referenceDocuments: String(details.reference_documents ?? ""),
      attachments: String(details.attachments ?? ""),
      reason: String(details.reason ?? ""),
      requiredAction: String(details.required_action ?? emptyControlledDocumentDraft.requiredAction),
      scheduleImpact: String(details.schedule_impact ?? emptyControlledDocumentDraft.scheduleImpact),
      costImpact: String(details.cost_impact ?? emptyControlledDocumentDraft.costImpact),
      impactExplanation: String(details.impact_explanation ?? ""),
      readyDate: String(details.ready_date ?? ""), readyTime: String(details.ready_time ?? emptyControlledDocumentDraft.readyTime),
      inspectionCategory: String(details.inspection_category ?? emptyControlledDocumentDraft.inspectionCategory),
      periodStart: String(details.period_start ?? ""), periodEnd: String(details.period_end ?? ""),
      lostHours: String(details.lost_hours ?? "0"), lostHoursReason: String(details.lost_hours_reason ?? ""),
      responsiblePartyId: parties.find((party) => party.name === String(details.requested_to ?? ""))?.id ?? "",
    });
    const lessonStatus = String(details.lesson_status ?? "open");
    setLessonForm({
      projectPhase: String(details.project_phase ?? ""),
      issue: String(details.issue ?? details.description ?? ""),
      cause: String(details.cause ?? ""),
      solution: String(details.solution_improvement ?? ""),
      expectedResults: String(details.expected_results ?? ""),
      followUpAction: String(details.follow_up_action ?? ""),
      responsiblePerson: String(details.responsible_person ?? ""),
      status: lessonStatus === "in_progress" || lessonStatus === "closed" ? lessonStatus : "open",
    });
    setRegisterBuildingId(entry.building_id ?? resolveDefaultBuildingId(buildings, buildingId));
    setRegisterBuildingIds(entry.building_ids?.length ? entry.building_ids : entry.building_id ? [entry.building_id] : []);
    setRegisterLocationNodeId(entry.location_node_id ?? "");
    setRegisterSignature(signatureFromDetails(entry.signed_by, entry.signed_at, entry.signature_image));
    setRegisterContractorSignature(entry.register_type === "change_order" ? { ...emptyContractorSignature } : contractorSignatureFrom(details));
    setRegisterClientSignature(clientSignatureFrom(details));
    setRegisterSendToApp({ contractor: false, client: false });
    // Staged evidence belongs to the form it was added in, never to the record being edited.
    setRegisterFiles([]);
    setRegisterCertificates([]);
    setRegisterPhotos([]);
    setRegisterNamedPhotos({});
    setRegisterPhotoError("");
    setRegisterOutcome(String(details.outcome ?? ""));
    const storedLines = deliveryLinesFromDetails(details);
    // A unit typed before the list existed stays as written, under "Other".
    setRegisterLines(storedLines.length ? storedLines.map((line) => ({ ...line, customUnit: Boolean(line.unit) && !deliveryUnits.includes(line.unit) })) : [{ quantity: "", unit: "", description: "" }]);
    if (entry.register_type === "change_order") setChangeOrder(changeOrderFromDetails(details));
    setEditingRegisterId(entry.id);
    setViewedRecord(null);
    setShowForm(true);
    window.scrollTo({ top: 0 });
  };
  const viewRegister = (entry: RegisterEntry) => setViewedRecord(registerRecord(entry));
  const withdrawRecord = async (record: ViewedWorkspaceRecord) => {
    // A day closeout is corrected in the day log, never withdrawn: the day report stands on it.
    const kind = record.kind;
    if (kind === "daily_work") return;
    const [reason] = await askText({ title: text(`Withdraw ${record.code}?`, `${record.code} intrekken?`), note: text("The record and its history are kept.", "De registratie en de historie blijven bewaard."), action: text("Withdraw", "Intrekken"), danger: true, fields: [{ label: text("Why is this record being withdrawn?", "Waarom wordt deze registratie ingetrokken?"), minimum: 5 }] }) ?? [];
    if (!reason) return;
    void run(() => withdrawWorkspaceRecord(client, kind, record.id, reason), text(`${record.code} withdrawn. History kept.`, `${record.code} ingetrokken. Historie bewaard.`)).then((okay) => {
      if (okay && viewedRecord?.id === record.id) closeViewedRecord();
    });
  };
  const registerPresets: Record<string, Array<Partial<ControlledDocumentDraft> & { title: string; details: string }>> = {
    delivery: [
      { title: text("Delivery received and checked", "Levering ontvangen en gecontroleerd"), details: text("Quantity, condition and delivery documents were checked.", "Hoeveelheid, staat en leveringsdocumenten zijn gecontroleerd.") },
      { title: text("Delivery incomplete or damaged", "Levering onvolledig of beschadigd"), details: text("A discrepancy was found during receipt and requires supplier follow-up.", "Bij ontvangst is een afwijking vastgesteld die opvolging door de leverancier vraagt.") },
    ],
    equipment: [
      { title: text("Equipment operational", "Materieel operationeel"), details: text("Equipment was checked and is available for planned work.", "Materieel is gecontroleerd en beschikbaar voor het geplande werk.") },
      { title: text("Equipment out of service", "Materieel buiten gebruik"), details: text("Equipment is unavailable and requires repair or replacement.", "Materieel is niet beschikbaar en vraagt reparatie of vervanging.") },
    ],
    test: [
      { title: text("Test result accepted", "Testresultaat akkoord"), details: text("The measurement was performed and the result is within tolerance.", "De meting is uitgevoerd en het resultaat valt binnen de tolerantie.") },
      { title: text("Test deviation", "Afwijking in testresultaat"), details: text("The result is outside tolerance and requires technical follow-up.", "Het resultaat valt buiten de tolerantie en vraagt technische opvolging.") },
    ],
    delay: [
      { title: text("Weather delay", "Vertraging door weer"), details: text("Planned work was delayed by weather conditions.", "Gepland werk is vertraagd door weersomstandigheden.") },
      { title: text("Delivery delay", "Vertraging door levering"), details: text("Planned work was delayed because materials arrived late or incomplete.", "Gepland werk is vertraagd doordat materiaal te laat of onvolledig aankwam.") },
    ],
    rfi: [
      { title: text("Clarification required", "Verduidelijking vereist"), details: text("The approved documents do not provide sufficient information for execution.", "De goedgekeurde documenten geven onvoldoende informatie voor uitvoering.") },
      { title: text("Drawing conflict", "Tegenstrijdigheid in tekening"), details: text("A conflict was found between drawing, specification or site condition.", "Er is een tegenstrijdigheid vastgesteld tussen tekening, specificatie of situatie op locatie.") },
    ],
    rfa: [],
    inspection_request: [
      { title: "Acceptance of reinforcement for shear wall of Ground Floor, Building B2", details: "Inspect and confirm the reinforcement for the ground-floor shear wall before subsequent work proceeds.", inspectionCategory: "structural", readyTime: "07:30" },
      { title: text("Work ready for inspection", "Werk gereed voor inspectie"), details: text("The work is completed and available for the requested inspection.", "Het werk is uitgevoerd en beschikbaar voor de aangevraagde inspectie.") },
    ],
    punch_list: [
      { title: text("Finishing point", "Afwerkingspunt"), details: text("A finishing item remains open and must be corrected before handover.", "Een afwerkingspunt staat nog open en moet vóór oplevering worden gecorrigeerd.") },
      { title: text("Cleaning point", "Schoonmaakpunt"), details: text("The work area requires final cleaning before handover.", "De werkzone vraagt eindschoonmaak vóór oplevering.") },
    ],
    // An agreement is what two parties said to each other; a suggested sentence would
    // only have to be deleted again.
    agreement: [],
    // A technical instruction is always project-specific. Example presets from another
    // project only had to be deleted again, so this form starts empty.
    technical_instruction: [],
    // A change order is project-specific for the same reason as a technical instruction.
    change_order: [],
    environmental_report: [
      { title: text("Environmental and housekeeping inspection", "Milieu- en housekeepinginspectie"), details: text("Record construction debris, access roads, waste separation, material stacking and repeated housekeeping observations for the reporting period.", "Leg bouwafval, toegangswegen, afvalscheiding, materiaalstapeling en herhaalde housekeepingobservaties voor de rapportperiode vast.") },
    ],
  };
  const activeRegisterPresets = registerPresets[registerForm.type] ?? [];
  const controlledRegister = isControlledDocumentType(registerForm.type);
  // A saved document keeps its original business timestamp while being edited.
  const editingDocument = data.registerEntries.find((entry) => entry.id === editingRegisterId);
  const documentIssueMoment = editingDocument?.occurred_at && Number.isFinite(Date.parse(editingDocument.occurred_at))
    ? new Date(editingDocument.occurred_at)
    : new Date();
  const documentIssueDateLabel = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(documentIssueMoment);
  const documentIssueTime = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Paramaribo" }).format(documentIssueMoment);
  const documentIssueDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(documentIssueMoment);
  /* Every register form is wide. Only a controlled document used to be, so the rest — PDR,
     Lessons Learned, Agreements Made, Materials delivery — fell back to the 720px column
     that .operation-form gives an unmarked form, and on a desktop that left two thirds of
     the window empty. */
  const registerFormClassName = `wide sectioned-record-form${controlledRegister ? " controlled-document-form" : ""}`;
  const controlledFormReady = !controlledRegister || (
    registerForm.details.trim().length >= 3
    && (
      registerForm.type === "environmental_report"
        ? Boolean(registerForm.periodStart && registerForm.periodEnd && registerForm.periodEnd >= registerForm.periodStart)
        : registerForm.requestedTo.trim().length >= 2
    )
    && (registerForm.type !== "inspection_request" || Boolean(registerForm.readyDate))
    // The reason is derived from the description when the document is saved; only the deadline is asked.
    && (registerForm.type !== "technical_instruction" || Boolean(registerForm.dueDate))
    // The change order carries its own required boxes, in its own module.
    && (registerForm.type !== "change_order" || changeOrderReady(changeOrder))
  );
  const agreementRegister = registerForm.type === "agreement";
  const changeOrderRegister = registerForm.type === "change_order";
  const lessonsLearnedRegister = registerForm.type === "lessons_learned";
  const delayReportRegister = registerForm.type === "delay_report";
  const findingSpecForm: SpecFormKey = findingScope === "ncr" ? "ncr" : "issue";
  // The form is the workbook sheet, row by row. Rows the record itself stores (type, category,
  // priority, corrective action, target date) are read from and written to the record's own
  // boxes, so lists, exports and the period report keep reading them.
  const findingSpecValues: SpecValues = findingSpecForm === "issue"
    ? {
      ...findingSpec,
      issue_type: issueSpecTypes[findingForm.issueType] ?? "",
      issue_category: findingForm.issueCategory,
      priority: findingForm.severity ? findingForm.severity[0].toUpperCase() + findingForm.severity.slice(1) : "",
      corrective_action: findingForm.actionSteps,
      target_date: findingForm.expectedResolutionDate || recordDueDateDefault(findingForm.severity, data.settings?.finding_deadlines),
      immediate_action: findingSpec.immediate_action ?? findingForm.immediateActionOther,
      // Row 13 (v5.0) is the company of the register; an older record only knew the party it was given or its role.
      responsible_party: findingSpec.responsible_party
        ?? parties.find((party) => party.id === findingForm.responsiblePartyId)?.name
        ?? ({ client: "Client", contractor: "Main Contractor", supervision: "Consultant" } as Record<string, string>)[findingForm.responsibleRole] ?? "",
      ...(findingSpec.responsible_party === undefined && findingForm.responsiblePartyId ? { responsible_party_ref: `party:${findingForm.responsiblePartyId}` } : {}),
      // Row 13.1: the person at that company.
      responsible_person: findingSpec.responsible_person ?? findingForm.responsiblePerson,
    }
    : {
      ...findingSpec,
      corrective_action: findingForm.recommendedActionDetail,
      target_date: findingForm.expectedResolutionDate || recordDueDateDefault(findingForm.severity, data.settings?.finding_deadlines),
    };
  const findingSpecSkip: string[] = [];
  // Issue rows 13 / 13.1: the chosen company routes the issue (its kind and id); the person is matched to an account
  // when the name is one of the project's people.
  const issueResponsibleFrom = (name: string, reference: string, person: string) => {
    const company = reference.startsWith("party:") ? parties.find((party) => party.id === reference.slice(6)) : undefined;
    const user = responsiblePeople.find((member) => member.name.trim().toLocaleLowerCase() === person.trim().toLocaleLowerCase());
    return {
      responsibleRole: company ? responsibleRoleForPartyType(company.type) : responsibleRoleFor(name),
      responsiblePartyId: company?.id ?? "",
      responsiblePerson: person,
      responsibleUserId: person.trim() ? user?.id ?? "" : "",
    };
  };
  const changeFindingSpec = (next: SpecValues) => {
    const one = (key: string) => (typeof next[key] === "string" ? String(next[key]) : "");
    setFindingSpec(next);
    if (findingSpecForm === "issue") {
      const typeId = Object.entries(issueSpecTypes).find(([, value]) => value === one("issue_type"))?.[0] ?? "";
      setFindingForm((current) => ({
        ...current,
        issueType: typeId || current.issueType,
        issueCategory: one("issue_category"),
        severity: one("priority") ? one("priority").toLowerCase() : current.severity,
        actionSteps: one("corrective_action"),
        expectedResolutionDate: one("target_date"),
        immediateActions: [],
        immediateActionOther: one("immediate_action"),
        impactSummary: Array.isArray(next.impact_types) ? next.impact_types.filter((item): item is string => typeof item === "string").join(", ") : current.impactSummary,
        // A critical issue is escalated (Shared Dropdown Lists: Priority "escalation rules").
        escalationRequired: one("priority") === "Critical",
        dateIdentified: one("identified_at").slice(0, 10) || current.dateIdentified,
        ...issueResponsibleFrom(one("responsible_party"), one("responsible_party_ref"), one("responsible_person")),
      }));
      return;
    }
    // NCR severity Minor / Major / Critical is the record's priority and deadline.
    const severity = one("severity");
    const priority = severity === "Critical" ? "critical" : severity === "Major" ? "high" : severity === "Minor" ? "medium" : findingForm.severity;
    // A new NCR whose date is still the suggested one follows the severity; a date somebody chose stays.
    const followsSeverity = !editingFindingId && one("target_date") === recordDueDateDefault(findingForm.severity, data.settings?.finding_deadlines);
    setFindingForm((current) => ({
      ...current,
      recommendedActionDetail: one("corrective_action"),
      expectedResolutionDate: followsSeverity ? recordDueDateDefault(priority, data.settings?.finding_deadlines) : one("target_date"),
      severity: priority,
      escalationRequired: severity === "Critical",
      dateIdentified: one("raised_at").slice(0, 10) || current.dateIdentified,
      // The workbook disposition decides the record's own correction state.
      disposition: /^use as is/i.test(one("disposition")) ? "validated" : /evaluation/i.test(one("disposition")) ? "alternative_solution" : "to_be_corrected",
      recommendedAction: one("disposition") === "Rework" ? "rework" : one("disposition") === "Repair" ? "repair" : current.recommendedAction,
      // The contractor who owns the action receives the NCR (link without account).
      responsiblePartyId: one("action_owner_ref").startsWith("party:") ? one("action_owner_ref").slice(6) : current.responsiblePartyId,
    }));
  };
  const findingSpecProblems = specMissing(findingSpecForm, findingSpecValues, language, findingSpecSkip);
  const hseSpecForm: SpecFormKey = hseForm.issueType === "incident" || hseForm.issueType === "near_miss" ? "hse_incident" : "hse";
  // The HSE and HSE Incident Registration sheets, row by row. Rows the record stores itself
  // (type, category, owner, actions, due date) read from and write to the record's boxes.
  const hseSpecValues: SpecValues = hseSpecForm === "hse"
    ? {
      ...hseSpec,
      hse_type: hseSpecTypes[hseForm.issueType] ?? "",
      hse_category: hseForm.issueCategory,
      action_owner: hseSpec.action_owner ?? hseForm.responsiblePerson,
      immediate_action: hseSpec.immediate_action ?? [...hseForm.immediateActions.map((id) => optionText(immediateActionsTaken, id, text)), hseForm.immediateActionOther].filter(Boolean).join("; "),
      corrective_action: hseForm.correctiveAction,
      due_date: hseDueValue.slice(0, 10),
    }
    : {
      ...hseSpec,
      incident_type: hseForm.issueType === "near_miss" ? "Near Miss" : hseSpec.incident_type,
      incident_category: hseForm.issueCategory,
      corrective_actions: hseSpec.corrective_actions ?? hseForm.correctiveAction,
      immediate_response: hseSpec.immediate_response ?? hseForm.immediateActionOther,
    };
  const hseSeverityFrom = (value: string) => {
    // HSE Incident row 21: Level 1-5 (Risk & Severity Scales rows 22-26); the observation scale uses words.
    const level = Number(/^Level (\d)/i.exec(value)?.[1] ?? 0);
    if (level) return level >= 5 ? "critical" : level >= 3 ? "high" : level === 2 ? "medium" : "low";
    return /catastrophic/i.test(value) ? "critical" : /major/i.test(value) ? "high" : /moderate/i.test(value) ? "medium" : /minor|insignificant/i.test(value) ? "low" : "";
  };
  const changeHseSpec = (next: SpecValues) => {
    const one = (key: string) => (typeof next[key] === "string" ? String(next[key]) : "");
    setHseSpec(next);
    if (hseSpecForm === "hse") {
      const tile = hseIssueTypes.find((option) => hseSpecTypes[option.id] === one("hse_type")) ?? hseIssueTile;
      const owner = one("action_owner_ref");
      setHseForm((current) => ({
        ...current,
        issueType: tile.id,
        category: tile.category,
        type: tile.eventType,
        issueCategory: one("hse_category"),
        responsiblePerson: one("action_owner"),
        responsibleUserId: owner.startsWith("user:") ? owner.slice(5) : "",
        immediateActions: [],
        immediateActionOther: one("immediate_action"),
        correctiveAction: one("corrective_action"),
        dueAt: one("due_date") ? `${one("due_date")}T17:00` : "",
        severity: hseSeverityFrom(one("risk_severity")) || current.severity,
      }));
      return;
    }
    const nearMiss = one("incident_type") === "Near Miss";
    const tile = hseIssueTypes.find((option) => option.id === (nearMiss ? "near_miss" : "incident")) ?? hseIssueTile;
    const reviewer = one("hse_reviewer_ref");
    setHseForm((current) => ({
      ...current,
      issueType: tile.id,
      category: tile.category,
      type: tile.eventType,
      issueCategory: one("incident_category"),
      immediateActions: [],
      immediateActionOther: one("immediate_response"),
      severity: hseSeverityFrom(one("incident_severity")) || current.severity,
      // The HSE reviewer owns the incident's follow-up; each corrective action has its own owner.
      responsiblePerson: one("hse_reviewer") || current.responsiblePerson,
      responsibleUserId: reviewer.startsWith("user:") ? reviewer.slice(5) : current.responsibleUserId,
    }));
  };
  // Someone without HSE management does not see the restricted incident fields of a stored
  // record, so they are not asked for either.
  const hseSensitiveSkip = editingHseId && !permissions.can("hse.manage") ? sensitiveKeys(hseSpecForm) : [];
  const hseSpecSkip = hseSensitiveSkip;
  const hseSpecProblems = specMissing(hseSpecForm, hseSpecValues, language, hseSpecSkip);
  const registerSpecForm: SpecFormKey | null = registerForm.type in specForms ? registerForm.type as SpecFormKey : null;
  // A delivery's received quantity is the quantity lines of the form; the specification
  // compares it with the ordered quantity to ask for a discrepancy note.
  const deliveredQuantity = registerLines.reduce((total, line) => total + (Number(line.quantity) || 0), 0);
  // Where the client's own form already asks a question of the specification, its answer is
  // used and the question is not asked a second time.
  // Delivery, TI, CO, PDR, Lessons Learned and Agreements Made are their workbook sheets, row by row.
  const sheetRegister = Boolean(registerSpecForm && sheetLayouts[registerSpecForm]);
  // V5-03: Works Ongoing / Completed show the drawing as its own sheet row (mockups 02-03); the other forms have it in Location.
  const registerHasDrawingSlot = Boolean(registerSpecForm && sheetLayouts[registerSpecForm]?.some((item) => sheetItemName(item) === "drawing_location"));
  const placeRegisterFromDrawing = ({ buildingId, levelNodeId }: { buildingId: string; levelNodeId: string }) => {
    // Works Ongoing 6 / Works Completed 6 (v5.0): Building / area comes from the drawing; picked by hand only without one.
    setRegisterPlaceFromDrawing(buildingId || levelNodeId ? { buildingId, levelNodeId } : null);
    if (buildingId && buildings.some((building) => building.id === buildingId)) {
      setRegisterBuildingIds([buildingId]);
      setRegisterBuildingId(buildingId);
    }
    setRegisterLocationNodeId(levelNodeId);
  };
  // Works Ongoing 4.1 (v5.0): the weather is pre-filled from the first record of the same date and stays editable.
  const dayWeather = (date: string) => {
    if (!date) return "";
    const first = data.registerEntries
      .filter((entry) => entry.register_type === "works_ongoing" && entry.id !== editingRegisterId)
      .map((entry) => ({ spec: ((entry.details as { spec?: Record<string, unknown> } | null)?.spec ?? {}), at: entry.occurred_at ?? "" }))
      .filter((entry) => entry.spec.report_date === date && typeof entry.spec.weather === "string" && entry.spec.weather)
      .sort((a, b) => String(a.at).localeCompare(String(b.at)))[0];
    return first ? String(first.spec.weather) : "";
  };
  const sheetRegisterValues: SpecValues = registerForm.type === "works_ongoing"
    ? { ...registerSpec, weather: registerSpec.weather ?? (dayWeather(typeof registerSpec.report_date === "string" ? registerSpec.report_date : todayOnSite()) || undefined) }
    : registerForm.type === "delivery"
    ? {
      ...registerSpec,
      delivered_quantity: registerSpec.delivered_quantity ?? registerLines[0]?.quantity ?? "",
      unit: registerSpec.unit ?? registerLines[0]?.unit ?? "",
      // Row 25 "Received by": the signed-in user, shown in the auto bar only (stored with the record).
      ...(registerSpec.received_by ? {} : { received_by: currentUserName, received_by_ref: `user:${currentUserId}` }),
    }
    : registerForm.type === "technical_instruction"
      ? { ...registerSpec, response_required_by: registerForm.dueDate, issued_to: registerSpec.issued_to ?? registerForm.requestedTo }
      : registerForm.type === "change_order"
        ? { ...registerSpec, originator: registerSpec.originator ?? changeOrder.requestedBy }
        : registerForm.type === "lessons_learned"
          ? {
            ...registerSpec,
            project_phase: registerSpec.project_phase ?? lessonForm.projectPhase,
            what_happened: registerSpec.what_happened ?? lessonForm.issue,
            root_cause: registerSpec.root_cause ?? lessonForm.cause,
            lesson_learned: registerSpec.lesson_learned ?? lessonForm.solution,
            recommendation: registerSpec.recommendation ?? lessonForm.followUpAction,
            action_owner: registerSpec.action_owner ?? lessonForm.responsiblePerson,
          }
          : registerSpec;
  const changeRegisterSpec = (next: SpecValues) => {
    const one = (key: string) => (typeof next[key] === "string" ? String(next[key]).trim() : "");
    setRegisterSpec(next);
    if (registerForm.type === "delivery") {
      const unit = isOtherOption(one("unit")) ? one("unit_other") : one("unit");
      setRegisterLines([{ quantity: one("delivered_quantity"), unit, description: one("material_specification") }]);
      const result = one("inspection_result");
      setRegisterOutcome(/^accepted$/i.test(result) ? "compliant" : /^rejected/i.test(result) ? "not_compliant" : result ? "partly" : "");
    } else if (registerForm.type === "technical_instruction") {
      const issued = one("issued_to_ref");
      setRegisterForm((current) => ({ ...current, dueDate: one("response_required_by"), requestedTo: one("issued_to"), responsiblePartyId: issued.startsWith("party:") ? issued.slice(6) : current.responsiblePartyId }));
    } else if (registerForm.type === "change_order") {
      const days = /day/i.test(one("time_impact_unit")) ? one("time_impact") : "";
      setChangeOrder((current) => ({ ...current, requestedBy: one("originator"), extensionDays: days || current.extensionDays, affectsSchedule: Number(one("time_impact")) > 0 }));
      setRegisterForm((current) => ({ ...current, requestedTo: current.requestedTo || one("originator") }));
    } else if (registerForm.type === "delay_report") {
      const days = /day/i.test(one("duration_unit")) ? one("delay_duration") : one("duration_unit") === "Hours" && one("delay_duration") ? String(Math.ceil(Number(one("delay_duration")) / 24)) : "";
      setDelayForm((current) => ({ ...current, description: one("detailed_cause").slice(0, 250), durationDays: days || current.durationDays, recoveryPlan: one("recovery_action") }));
    } else if (registerForm.type === "lessons_learned") {
      setLessonForm((current) => ({ ...current, projectPhase: one("project_phase"), issue: one("what_happened"), cause: one("root_cause"), solution: one("lesson_learned"), expectedResults: one("recommendation"), followUpAction: one("recommendation"), responsiblePerson: one("action_owner") }));
    } else if (registerForm.type === "works_ongoing" && !editingRegisterId && one("activity") && one("activity") !== String(registerSpec.activity ?? "")) {
      // Mockup 02 "Crew / contractor · DEFAULT · Last used for this activity": the newest Works Ongoing record of the same
      // activity gives the crew while none is chosen; it stays editable.
      const crewEmpty = !Array.isArray(next.crew) || !(next.crew as unknown[]).length;
      const last = crewEmpty ? data.registerEntries
        .filter((entry) => entry.register_type === "works_ongoing")
        .map((entry) => ({ entry, spec: ((entry.details as { spec?: Record<string, unknown> } | null)?.spec ?? {}) as Record<string, unknown> }))
        .filter(({ spec }) => spec.activity === one("activity") && Array.isArray(spec.crew) && (spec.crew as unknown[]).length)
        // Record IDs count up per project and year: the highest is the newest.
        .sort((left, right) => String(right.entry.entry_number ?? "").localeCompare(String(left.entry.entry_number ?? "")))[0] : undefined;
      if (last) setRegisterSpec({ ...next, crew: last.spec.crew as SpecValues[string], ...(last.spec.crew_refs ? { crew_refs: last.spec.crew_refs as SpecValues[string] } : {}) });
    } else if (registerForm.type === "works_completed") {
      // Row 3.1 (v5.0): choosing the Works Ongoing record fills what it already says; every field stays editable.
      const reference = one("based_on_ref");
      const previous = typeof registerSpec.based_on_ref === "string" ? registerSpec.based_on_ref : "";
      const source = reference && reference !== previous ? data.registerEntries.find((entry) => reference.endsWith(`:${entry.id}`)) : undefined;
      if (source) {
        const spec = ((source.details as { spec?: Record<string, unknown> } | null)?.spec ?? {}) as Record<string, unknown>;
        const copy: SpecValues = { ...next };
        for (const key of ["discipline", "secondary_discipline", "activity", "exact_location", "quantity_unit", "quantity_unit_other", "crew", "crew_refs"] as const) {
          const value = spec[key];
          if (typeof value === "string" ? value : Array.isArray(value) && value.length) copy[key] = value as SpecValue;
        }
        // The quantity completed starts as the sum of the daily Works Ongoing quantities of the same work (same activity,
        // same exact location, same unit); the supervisor may change it.
        if (!String(next.quantity ?? "").trim()) {
          const sameWork = data.registerEntries
            .filter((entry) => entry.register_type === "works_ongoing")
            .map((entry) => ((entry.details as { spec?: Record<string, unknown> } | null)?.spec ?? {}) as Record<string, unknown>)
            .filter((other) => other.activity === spec.activity && (other.exact_location ?? "") === (spec.exact_location ?? "") && (other.quantity_unit ?? "") === (spec.quantity_unit ?? ""));
          const total = sameWork.reduce((sum, other) => sum + (Number(other.quantity) || 0), 0);
          if (total > 0) copy.quantity = String(Math.round(total * 1000) / 1000);
        }
        setRegisterSpec(copy);
        const buildings = source.building_ids?.length ? source.building_ids : source.building_id ? [source.building_id] : [];
        if (buildings.length) { setRegisterBuildingIds(buildings); setRegisterBuildingId(buildings[0]!); }
        setRegisterLocationNodeId(source.location_node_id ?? "");
      }
    } else if (registerForm.type === "agreement") {
      // Rows 11 and 12: one action owner and due date when an action is required.
      const owner = one("action_owner_ref");
      setRegisterForm((current) => ({ ...current, dueDate: one("action_required") === "Yes" ? one("due_date") : "", responsiblePartyId: owner.startsWith("party:") ? owner.slice(6) : current.responsiblePartyId }));
    }
  };
  const registerSpecValues: SpecValues = sheetRegister ? sheetRegisterValues : registerForm.type === "delivery" && registerLines.some((line) => line.quantity.trim())
    ? { ...registerSpec, delivered_quantity: String(deliveredQuantity) }
    : registerForm.type === "lessons_learned"
      ? { ...registerSpec, project_phase: lessonForm.projectPhase, action_owner: lessonForm.responsiblePerson }
      : registerForm.type === "change_order"
        ? { ...registerSpec, originator: changeOrder.requestedBy, cost_impact: changeOrder.costImpact, time_impact: changeOrder.extensionDays, time_impact_unit: "Calendar Days" }
        : registerSpec;
  // Works: the building / area row is the screen's own building and location picker.
  const registerSpecSkip: string[] = sheetRegister ? (["works_ongoing", "works_completed"].includes(registerForm.type) ? ["building_area"] : []) : registerForm.type === "lessons_learned"
    ? ["project_phase", "action_owner"]
    : registerForm.type === "change_order" ? ["originator", "cost_impact", "time_impact", "time_impact_unit"] : [];
  const registerSpecProblems = [
    ...(registerSpecForm ? specMissing(registerSpecForm, registerSpecValues, language, registerSpecSkip) : []),
    // Materials Delivery 9.2: a traced material needs its certificate.
    ...(registerForm.type === "delivery" && traceableMaterial(registerSpecValues) && !registerCertificates.length && !editingRegisterId ? [text("Certificate / test certificate", "Certificaat / testcertificaat")] : []),
  ];
  // Section 3 is marked "photo required" on the client's own form, and section 5 asks for
  // one the moment the completion box is started.
  const delayReportFormReady = !delayReportRegister || (
    delayReportReady(delayForm)
    && Boolean(registerNamedPhotos.delay_status)
    && (!delayCompletionStarted(delayForm) || Boolean(registerNamedPhotos.delay_completion))
  );
  const lessonFormReady = !lessonsLearnedRegister || (
    lessonForm.issue.trim().length >= 3
    && lessonForm.cause.trim().length >= 3
    && lessonForm.solution.trim().length >= 3
    && lessonForm.expectedResults.trim().length >= 3
    && lessonForm.followUpAction.trim().length >= 3
    // Both pictures are marked required on the client's own form: the problem as it was
    // found, and the result after the improvement.
    && Boolean(registerNamedPhotos.lesson_issue)
    && Boolean(registerNamedPhotos.lesson_result)
  );
  // WCR, RFI, RFA and WIR are forms the contractor draws up and signs. CODECO only
  // records them and signs the response, so "sign as the author" is not CODECO's to tick.
  const submittedRegister = externalSubmissionRegisterTypes.includes(registerForm.type);
  /**
   * "Add contractor sign": every register form the supervisor draws up ends with the
   * contractor's signature next to their own. A change order, a delay report and an
   * agreement already carry their own contractor box; a lesson learned is reviewed
   * internally; a contractor's own submission is already signed by the contractor.
   */
  const registerContractorSignatureApplies = sheetRegister
    // A sheet form ends with the contractor's signature beside the author's, except the lesson
    // ("Contractor signature is not required by default", LESSON-REVIEW) and Works Ongoing / Completed:
    // "There is no contractor signature on Works Ongoing or Works Completed" (package v5 key decision 2,
    // mockups 02 and 03 show the supervisor's card only).
    ? !lessonsLearnedRegister && !changeOrderRegister && registerForm.type !== "works_ongoing" && registerForm.type !== "works_completed"
    : !changeOrderRegister && !delayReportRegister && !agreementRegister && !lessonsLearnedRegister && !submittedRegister;
  // Who the parties of an agreement can be: the own company, the signed-in supervisor
  // and every party of this project.
  const agreementPartyOptions = Array.from(new Set([
    "CODECO N.V.",
    currentUserName,
    ...parties.map((party) => party.name),
  ].filter(Boolean)));
  // An agreement is written as a sentence, so its own text is also its register line; a
  // lesson learned reads the same way off its own issue text.
  const sheetText = (key: string) => (typeof registerSpecValues[key] === "string" ? String(registerSpecValues[key]).trim() : "");
  // Sheets without a title row (delivery, TI, PDR) read back by what they are about.
  const registerTitleDerived = sheetRegister && registerForm.type === "delivery"
    ? sheetText("material_specification").slice(0, 120)
    : sheetRegister && registerForm.type === "technical_instruction"
    ? [sheetText("instruction_category") || sheetText("instruction_type"), registerForm.details.trim().split(/\r?\n/)[0]].filter(Boolean).join(" · ").slice(0, 120)
    : sheetRegister && (registerForm.type === "works_ongoing" || registerForm.type === "works_completed")
    ? [sheetText("activity"), registerForm.type === "works_ongoing" ? (Array.isArray(registerSpecValues.work_items) ? registerSpecValues.work_items.filter((item): item is string => typeof item === "string").join(", ") : "") || sheetText("work_item") : (Array.isArray(registerSpecValues.completed_items) ? registerSpecValues.completed_items.filter((item): item is string => typeof item === "string").join(", ") : ""), sheetText("exact_location")].filter(Boolean).join(" · ").slice(0, 120)
    : sheetRegister && delayReportRegister
    ? [sheetText("affected_activity") || sheetText("affected_activity_text"), sheetText("delay_cause_category") || sheetText("delay_cause_type")].filter(Boolean).join(" · ").slice(0, 120)
    : sheetRegister
    ? registerForm.title.trim()
    : agreementRegister
    ? registerForm.title.trim() || registerForm.details.trim().split(/\r?\n/)[0].slice(0, 90)
    : lessonsLearnedRegister
    ? registerForm.title.trim() || lessonForm.issue.trim().split(/\r?\n/)[0].slice(0, 90)
    : delayReportRegister
    // A delay report is read back by the work that slipped and the days it slipped by.
    ? registerForm.title.trim() || [
      delayActivities.find((option) => option.id === delayForm.activity)?.[language === "en" ? "en" : "nl"] ?? "",
      delayForm.description.trim().split(/\r?\n/)[0],
    ].filter(Boolean).join(" · ").slice(0, 90)
    : registerForm.title.trim();
  // Excel v5.0 row 2.1: the Title is pre-filled from what was entered and stays editable.
  const registerTitleEditable = sheetRegister && ["works_ongoing", "works_completed", "delivery", "technical_instruction", "delay_report"].includes(registerForm.type);
  const registerTitle = registerTitleEditable ? (registerForm.title.trim() || registerTitleDerived) : registerTitleDerived;
  // What a sheet form still needs: the rows of the screen's own boxes, then the sheet's rows.
  const sheetRegisterMissing = sheetRegister ? [
    registerTitle.length < 3 ? text("title", "titel") : "",
    ["technical_instruction", "change_order", "agreement"].includes(registerForm.type) && registerForm.details.trim().length < 3 ? text("description", "omschrijving") : "",
  ].filter(Boolean) : [];

  // A module opens at its top. Keeping the scroll position of the page it came from opened
  // Project Docs and Assets halfway down on a phone, past everything there was to see.
  const previousTab = useRef(tab);
  useEffect(() => {
    if (previousTab.current === tab) return;
    previousTab.current = tab;
    window.scrollTo({ top: 0 });
  }, [tab]);

  /**
   * Entering a module (or starting a new record) ends an edit that is still open: its values must never be
   * saved over that record from another form. An issue left for the NCR form, or back, is emptied as well.
   */
  function leaveEditing(next: ProjectTab) {
    if (editingHseId) resetHseForm();
    if (editingRegisterId) {
      clearRegisterStaging(registerForm.type);
      setEditingRegisterId("");
    }
    const ncr = next === "ncr";
    if (editingFindingId || ((ncr || next === "findings") && (findingForm.type === "ncr") !== ncr)) resetFindingForm(ncr ? "ncr" : "issue");
  }

  // A module reached from outside — the bottom bar, a deadline row, the back button —
  // opens the same way as one chosen in the switcher.
  const previousRecordRoute = useRef({ tab, focusRecordId });
  useEffect(() => {
    const previous = previousRecordRoute.current;
    previousRecordRoute.current = { tab, focusRecordId };
    if (previous.tab === tab && previous.focusRecordId && !focusRecordId) return;
    if (internalTabChange.current) {
      internalTabChange.current = false;
      return;
    }
    setSubmittedFinding(null);
    setDismissedRecordId("");
    setViewedRecord(null);
    setPhotoFormOpen(false);
    setHseScope("");
    // A link to one record shows that record and a figure on the Overview its records; every other way in opens the module with its form.
    setShowForm(tab !== "home" && !focusRecordId && !openAsList);
    setActiveInspection(null);
    leaveEditing(tab);
  // Only another module or record ends an edit; the answers of the form may change meanwhile.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, focusRecordId]);

  const switchTab = (next: ProjectTab) => {
    leaveEditing(next);
    setTab(next);
    setHseScope("");
    setSubmittedFinding(null);
    // Opening a module means you came to record something: the entry form is there
    // right away. "New" stays as the toggle to get it out of the way.
    setShowForm(true);
    setActiveInspection(null);
  };

  // Every way into a module is the same way: the entry form is open. Reaching NCR and
  // then still having to press "New" was the client's own remark.
  /**
   * A shortcut elsewhere in the app can say which record it meant. It is applied once, on
   * arrival, so the module opens on that record instead of on whatever was chosen last.
   */
  const presetHandled = useRef("");
  useEffect(() => {
    const key = `${initialRecordPreset?.registerType ?? ""}:${initialRecordPreset?.hseEventType ?? ""}:${initialRecordPreset?.dailyWorkView ?? ""}`;
    if (key === "::" || presetHandled.current === key) return;
    presetHandled.current = key;
    const applyPreset = window.setTimeout(() => {
      leaveEditing(tab);
      if (initialRecordPreset?.registerType) {
        clearRegisterStaging(initialRecordPreset.registerType);
        setEditingRegisterId("");
      }
      if (initialRecordPreset?.hseEventType) {
        applyHsePreset(initialRecordPreset.hseEventType);
      }
      if (initialRecordPreset?.dailyWorkView) openDailyWork(initialRecordPreset.dailyWorkView);
      setShowForm(true);
      onRecordPresetConsumed?.();
    }, 0);
    return () => window.clearTimeout(applyPreset);
  }, [initialRecordPreset, onRecordPresetConsumed]);

  const openTask = (next: ProjectTab, createRecord = true, preset?: WorkspaceTilePreset) => {
    leaveEditing(next);
    setTab(next);
    setSubmittedFinding(null);
    // The client's own record screens open with their form ready and the "New" button
    // folds it away — that is how their document describes them. Arriving from a tile
    // still only navigates; nothing is submitted on the way in.
    setShowForm(createRecord || recordModuleTabs.includes(next));
    setActiveInspection(null);
    // A tile that promises a delivery, a technical instruction, a change order, an
    // agreement or an incident opens that record. Four tiles used to land on the same
    // register form holding whatever type happened to be chosen last.
    if (preset?.registerType) {
      clearRegisterStaging(preset.registerType);
      setEditingRegisterId("");
    }
    if (preset?.hseEventType) {
      applyHsePreset(preset.hseEventType);
    }
  };

  /**
   * A narrow, expiring link to one record. It is used both from the list and straight
   * after submitting, because an NCR only starts moving once the contractor has it.
   */
  const shareFinding = async (finding: Finding) => {
    let sharedToken = "";
    let shareId = "";
    let expiresAt = "";
    const okay = await run(async () => {
      const created = await createExternalShareLink(client, projectId, "finding", finding.id);
      shareId = created.share_id;
      sharedToken = created.token;
      expiresAt = created.expires_at;
    }, text("Secure external link created.", "Beveiligde externe link aangemaakt."));
    if (!okay || !shareId || !sharedToken || !expiresAt) return null;
    return { shareId, url: externalShareUrl(window.location.origin, sharedToken), expiresAt };
  };

  const openFinding = (scope: "issue" | "ncr", createRecord = true) => {
    openTask(scope === "ncr" ? "ncr" : "findings", createRecord);
  };

  // Planning for a colleague (Word 14, WD-192): who can be chosen, and the two writes.
  const executorsQuery = useQuery({ queryKey: ["inspection-executors", projectId], queryFn: () => loadInspectionExecutors(client, projectId), enabled: permissions.can("inspections.manage") && tab === "inspections" });
  const inspectionExecutors = executorsQuery.data ?? [];
  const executorName = (userId: string | null | undefined) => (userId ? inspectionExecutors.find((person) => person.id === userId)?.name ?? (userId === currentUserId ? text("you", "u") : text("a colleague", "een collega")) : text("nobody yet", "nog niemand"));
  const activeInspectionStatus = !activeInspection || inspectionOpen(activeInspection) ? text("In progress", "In uitvoering") : statusText(activeInspection.status, text);
  const planForColleague = async (executorId: string, plannedAt: string) => {
    const templateId = inspectionTemplateId || inspectionTemplates[0]?.id;
    const template = data.templates.find((item) => item.id === templateId);
    const inspectionBuildingName = buildings.find((building) => building.id === inspectionBuildingId)?.name ?? buildingName;
    const resolvedTitle = inspectionTitle.trim() || `${template?.name ?? text("Inspection", "Inspectie")} · ${inspectionBuildingName}`;
    if (!templateId) return false;
    return run(() => planInspection(client, { projectId, buildingId: inspectionBuildingId, buildingIds: inspectionBuildingIds, locationNodeId: inspectionLocationNodeId, templateId, title: resolvedTitle, plannedAt, executedBy: executorId }),
      executorId === currentUserId ? text("Inspection planned.", "Inspectie gepland.") : text("Inspection planned. The colleague has been notified.", "Inspectie gepland. De collega is op de hoogte gebracht."));
  };
  const moveInspection = (inspectionId: string, plannedAt: string, executorId: string) => run(() => rescheduleInspection(client, { inspectionId, plannedAt, executedBy: executorId }),
    executorId === currentUserId ? text("Inspection rescheduled.", "Inspectie verplaatst.") : text("Inspection rescheduled. The colleague has been notified.", "Inspectie verplaatst. De collega is op de hoogte gebracht."));

  const inspectionStart = useRef({ attempt: "", key: "" });
  const beginInspection = async () => {
    const templateId = inspectionTemplateId || inspectionTemplates[0]?.id;
    const template = data.templates.find((item) => item.id === templateId);
    const resolvedTitle = inspectionTitle.trim() || suggestedInspectionTitle;
    if (!templateId || inspectionStartNeeded.length) return;
    let created: Inspection | null = null;
    const okay = await run(async () => {
      // Card 1 of mockup 09 is stored with the inspection in the same server call; the server checks type,
      // category and discipline and pins the checklist's revision (Excel Inspections 7-10 and 14; V5-06).
      const spec = cleanSpecValues("inspection", { ...inspectionStartSpec, checklist_version: template ? `Rev ${template.version_number}` : "" });
      // The same start tried again is the same inspection, also when the first answer got lost on a weak connection.
      const attempt = JSON.stringify([templateId, resolvedTitle, spec, inspectionBuildingIds, inspectionLocationNodeId]);
      if (inspectionStart.current.attempt !== attempt) inspectionStart.current = { attempt, key: crypto.randomUUID() };
      const started = await startInspection(client, { startKey: inspectionStart.current.key, projectId, buildingId: inspectionBuildingId, buildingIds: inspectionBuildingIds, locationNodeId: inspectionLocationNodeId, reportId, templateId, title: resolvedTitle, spec });
      await pinRecord("inspection", started.id, inspectionDrawing);
      created = { ...started, spec: (started as Inspection).spec && Object.keys((started as Inspection).spec ?? {}).length ? (started as Inspection).spec : spec } as Inspection;
    }, () => text("Inspection started; complete every required checkpoint.", "Inspectie gestart; vul nu ieder verplicht controlepunt in.") + pinWarning.current);
    if (okay && created) {
      inspectionStart.current = { attempt: "", key: "" };
      inspectionAutosave.clear();
      savedInspectionProgress.current = null;
      setActiveInspection(created);
      setChecklistLoadedId((created as Inspection).id);
      // The contractor of a re-inspection is asked only once there are findings; it is kept until then.
      const contractor = Object.fromEntries(Object.entries(inspectionStartSpec).filter(([key]) => key.startsWith("responsible_contractor")));
      setInspectionSpec({ ...contractor, ...((created as Inspection).spec ?? {}) } as SpecValues);
      // The signature, witness and photos of the previous inspection never carry over.
      setInspectionSignature(null);
      setInspectionWitness({ ...emptyContractorSignature });
      setInspectionSendToApp(false);
      setInspectionPhotos([]);
      setInspectionPhotoError("");
      setInspectionStartSpec({});
      const automaticWeatherResult = projectStartAnswers
        ? projectStartAnswers.weatherCondition === "rain"
          || projectStartAnswers.weatherCondition === "heavy_rain"
          || projectStartAnswers.windCondition === "strong"
          ? "no"
          : "yes"
        : "";
      const weatherNote = projectStartAnswers
        ? text(
            `Automatically suggested from today's recorded weather: ${projectStartAnswers.temperatureC}°C, ${projectStartAnswers.weatherCondition.replaceAll("_", " ")}, wind ${projectStartAnswers.windCondition}.`,
            `Automatisch voorgesteld vanuit het vastgelegde weer van vandaag: ${projectStartAnswers.temperatureC}°C, ${reportWeather(projectStartAnswers.weatherCondition).toLowerCase()}, wind ${reportWind(projectStartAnswers.windCondition)}.`,
          )
        : "";
      setInspectionAnswers(Object.fromEntries((template?.items ?? []).map((item) => {
        const suggestedResult = item.response_type === "yes_no_na"
          ? automaticWeatherResult
          : automaticWeatherResult === "yes" ? "pass" : automaticWeatherResult === "no" ? "fail" : "";
        return [
          item.id,
          isAutomaticWeatherItem(item) && suggestedResult
            ? { result: suggestedResult, notes: weatherNote }
            : { result: "", notes: "" },
        ];
      })));
      setShowForm(false);
    }
  };

  /**
   * Reopens a checklist that is still open. Without this an inspection could be started
   * but never filled in: the list only showed it as "in progress".
   */
  const resumeInspection = async (inspection: Inspection) => {
    const template = data.templates.find((item) => item.id === inspection.template_id);
    if (!template) {
      setInspectionResumeError(text(
        "The checklist of this inspection is no longer published for this project.",
        "De checklist van deze inspectie is niet meer gepubliceerd voor dit project.",
      ));
      return;
    }
    setInspectionResumeError("");
    savedInspectionProgress.current = null;
    setChecklistLoadedId("");
    setActiveInspection(inspection);
    setInspectionBuildingId(inspection.building_id);
    setInspectionBuildingIds(inspection.building_ids?.length ? inspection.building_ids : [inspection.building_id]);
    setInspectionLocationNodeId(inspection.location_node_id ?? "");
    setInspectionDrawing(recordPinLocation(data.drawingPins ?? [], data.files, "inspection", inspection.id));
    setInspectionTitle(inspection.title);
    setInspectionSpec((inspection.spec ?? {}) as SpecValues);
    setInspectionSignature(signatureFromDetails(inspection.signed_by, inspection.signed_at, inspection.signature_image));
    setInspectionWitness({ ...emptyContractorSignature, name: typeof inspection.spec?.contractor_witness === "string" ? inspection.spec.contractor_witness : "" });
    setInspectionSendToApp(false);
    setInspectionPhotos([]);
    setInspectionPhotoError("");
    // Resuming replaces whatever was being read; the reader closes with it.
    setViewedRecord(null);
    setShowForm(false);
    setInspectionAnswers(Object.fromEntries(template.items.map((item) => [item.id, { result: "", notes: "" }])));
    try {
      const stored = await loadInspectionResponses(client, inspection.id);
      if (Object.keys(stored).length) savedInspectionProgress.current = null;
      // Keep every checkpoint present, then lay the saved answers over it.
      setInspectionAnswers((current) => ({ ...current, ...stored }));
    } catch {
      setInspectionResumeError(text(
        "Earlier answers could not be loaded. Answer the checkpoints again before completing.",
        "Eerdere antwoorden konden niet worden geladen. Vul de controlepunten opnieuw in vóór afronden.",
      ));
    }
    setChecklistLoadedId(inspection.id);
  };

  /**
   * A2: a rejected inspection is carried out again. The start card opens with the same checklist, location and
   * classification; the answers, result, photos and signatures are made anew.
   */
  const prepareReinspection = async (inspection: Inspection) => {
    if (!inspectionTemplates.some((template) => template.id === inspection.template_id)) {
      setInspectionResumeError(text(
        "The checklist of this inspection is no longer published for this project.",
        "De checklist van deze inspectie is niet meer gepubliceerd voor dit project.",
      ));
      return;
    }
    if (activeInspection && !await leaveInspection()) return;
    const draftId = `form:inspection-start:${projectId}`;
    if (await loadFormDraft(draftId) && !await askConfirm({ title: text("Replace the inspection you were preparing?", "De inspectie vervangen die je aan het voorbereiden was?"), action: text("Replace", "Vervangen"), danger: true })) return;
    inspectionAutosave.discard();
    await clearFormDraft(draftId);
    setInspectionResumeError("");
    setViewedRecord(null);
    setInspectionTitle("");
    setInspectionTemplateId(inspection.template_id);
    setInspectionBuildingId(inspection.building_id);
    setInspectionBuildingIds(inspection.building_ids?.length ? inspection.building_ids : [inspection.building_id]);
    setInspectionLocationNodeId(inspection.location_node_id ?? "");
    setInspectionDrawing(recordPinLocation(data.drawingPins ?? [], data.files, "inspection", inspection.id));
    setInspectionStartSpec(Object.fromEntries(Object.entries((inspection.spec ?? {}) as SpecValues).filter(([key]) => reinspectionKeys.test(key))));
    setShowForm(true);
    window.scrollTo({ top: 0 });
  };

  const installRecommendedAnchorPackage = () => run(
    async () => {
      for (const code of missingAnchorChecklistCodes) {
        await installChecklistLibraryTemplate(client, projectId, code);
      }
    },
    text("Checklists installed.", "Checklists geïnstalleerd."),
  );

  const existingMediaFolderId = (name: string, forBuildingId: string) => {
    const existing = data.mediaFolders.find((folder) => (!folder.building_id || folder.building_id === forBuildingId) && folder.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    return existing?.id ?? null;
  };

  const syncQueuedEvidenceNow = () => forceSyncOfflineUploads(client, projectId, {
    paused: text("Connection lost before the photos were confirmed. They are still on this device. Open the connection status and tap Send now.", "Verbinding verbroken vóór bevestiging van de foto's. Ze staan nog op dit apparaat. Open de verbindingsstatus en tik op Nu verzenden."),
    failed: (pendingCount) => text(`${pendingCount} photo upload(s) not confirmed. They are still on this device. Open the connection status and tap Send now.`, `${pendingCount} foto-upload(s) niet bevestigd. Ze staan nog op dit apparaat. Open de verbindingsstatus en tik op Nu verzenden.`),
  });

  /** The record is stored by now: photos that still wait on this device are a warning on the save, never a reason to save it twice. */
  const sendQueuedPhotos = async () => {
    if (!navigator.onLine) return;
    try {
      await syncQueuedEvidenceNow();
    } catch (caught) {
      pinWarning.current += ` ${userFacingError(caught, text)}`;
    }
  };

  /**
   * Puts the photos of a record that was just saved in the queue. When that fails (a full device, a file that cannot be
   * read) the form stays on that record: saving again used to make a second one. A record that only waits on this device
   * is taken off again, so the next try saves both.
   */
  const queueRecordPhotos = async (
    record: { id: string; queued: boolean; keepEditing: (id: string) => void },
    queuePhotos: (queue: typeof queueOfflineUpload) => Promise<void>,
  ) => {
    const uploadIds: string[] = [];
    try {
      await queuePhotos(async (input) => {
        const upload = await queueOfflineUpload(input);
        uploadIds.push(upload.id);
        return upload;
      });
    } catch (caught) {
      await Promise.all(uploadIds.map((id) => removeOfflineUpload(id).catch(() => undefined)));
      if (record.queued) {
        await removeOfflineRecord(record.id);
        throw caught;
      }
      record.keepEditing(record.id);
      const reason = userFacingError(caught, text);
      throw new Error(text(`The record is saved, its photos are not. Save again to add them. ${reason}`, `De registratie is opgeslagen, de foto's niet. Sla opnieuw op om ze toe te voegen. ${reason}`));
    }
  };

  const queueInspectionPhotos = async (inspection: Inspection) => {
    if (!inspectionPhotos.length) return;
    const effectiveReportId = await ensureProjectDayReport(client, projectId, reportId);
    const folderName = text("Inspections", "Inspecties");
    const photoBuildingId = inspection.building_id;
    const folderId = existingMediaFolderId(folderName, photoBuildingId);
    for (const photo of inspectionPhotos) {
      const prepared = prepareEvidencePhoto(photo.file);
      const caption = photoTitle(photo);
      await queueOfflineUpload({
        projectId,
        buildingId: photoBuildingId,
        reportId: effectiveReportId,
        folderId,
        folderName,
        kind: "photo",
        sourcePhoto: photo.untouched ?? (photo.file !== photo.original ? photo.original : undefined),
        file: prepared.blob,
        fileName: prepared.fileName,
        mimeType: prepared.mimeType,
        // The photo's own text wins; the checklist title is only the fallback.
        title: caption || inspection.title,
        description: photoUploadDescription(photo, "", language),
        locationLabel: buildings.find((building) => building.id === photoBuildingId)?.name ?? buildingName,
        locationNodeId: photo.details.locationNodeId || inspection.location_node_id,
        spec: photoSpecFromDetails(photo.details),
        capturedAt: fileMoment(photo.file),
        originalSize: photo.original.size,
        queuedSize: prepared.blob.size,
        compressed: prepared.compressed,
        recordLink: { organizationId, recordType: "inspection", recordId: inspection.id, relationship: "evidence" },
      });
    }
    // On the queue now: a second save must not queue them again.
    setInspectionPhotos([]);
    setInspectionPhotoError("");
    await sendQueuedPhotos();
  };

  /** "Save draft" of an open checklist: the answers, the result, the pin and the photos. */
  const saveInspectionProgress = async (inspection: Inspection) => {
    const saved = await run(async () => {
    await saveInspectionAnswers(client, inspection, inspectionAnswers);
    await updateInspectionSpec(client, inspection.id, cleanSpecValues("inspection", inspectionSpecValues));
    await pinRecord("inspection", inspection.id, inspectionDrawing);
    await queueInspectionPhotos(inspection);
    }, () => text("Checklist progress saved.", "Voortgang van de checklist opgeslagen.") + pinWarning.current);
    if (saved) checklistAutosave.clear();
    return saved;
  };

  const inspectionProgress = JSON.stringify([inspectionAnswers, inspectionSpec, inspectionDrawing, inspectionSignature, inspectionWitness]);
  /** What is stored of the open checklist; null until the opened answers are on screen. */
  const savedInspectionProgress = useRef<string | null>(null);
  useEffect(() => {
    savedInspectionProgress.current ??= inspectionProgress;
  }, [activeInspection, inspectionProgress]);
  /** Leaves the open checklist; asks first when something on it is not stored. */
  const leaveInspection = async () => {
    if (activeInspection && (inspectionPhotos.length || inspectionProgress !== savedInspectionProgress.current)
      && !await askConfirm({ title: text("Leave this inspection?", "Deze inspectie verlaten?"), note: text("What you filled in since the last save is lost.", "Wat je sinds de laatste keer opslaan hebt ingevuld, gaat verloren."), action: text("Leave", "Verlaten"), danger: true })) return false;
    checklistAutosave.clear();
    setActiveInspection(null);
    setInspectionPhotos([]);
    return true;
  };

  /**
   * From a checklist straight into the formal report. The client asked for the option to
   * pick an NCR from the inspection screen; the NCR then opens with this checklist as its
   * reference, so the two records point at each other from the start.
   */
  const raiseNcrFromInspection = async (inspection: Inspection) => {
    // The answers given so far are stored first: leaving for the NCR form must not lose the checklist.
    if (inspectionOpen(inspection) && !await saveInspectionProgress(inspection)) return;
    const failed = activeTemplate?.items.filter((item) => inspectionAnswers[item.id]?.result === "fail" || inspectionAnswers[item.id]?.result === "no") ?? [];
    // First: entering the NCR module empties an issue that was on the form, and must not empty what is filled in here.
    switchTab("ncr");
    setFindingForm((current) => ({
      ...current,
      type: "ncr",
      referenceChecklist: inspection.inspection_number,
      title: current.title || inspection.title,
      description: current.description || (failed.length
        ? `${text("Failed checkpoints:", "Afgekeurde controlepunten:")}\n${failed.map((item) => `- ${checklistText(item.prompt, language)}`).join("\n")}`
        : ""),
    }));
    setFindingBuildingId(inspection.building_id);
    setFindingBuildingIds(inspection.building_ids?.length ? inspection.building_ids : [inspection.building_id]);
    setFindingLocationNodeId(inspection.location_node_id ?? "");
    window.scrollTo({ top: 0 });
  };

  const submitInspection = async () => {
    if (!activeInspection || !activeTemplate) return;
    if (inspectionStillNeeded.length) return;
    const okay = await run(
      async () => {
        const inspectionToFinish = await updateInspectionRecord(client, {
          projectId,
          id: activeInspection.id,
          buildingId: inspectionBuildingIds[0] ?? activeInspection.building_id,
          buildingIds: inspectionBuildingIds.length ? inspectionBuildingIds : [activeInspection.building_id],
          locationNodeId: inspectionLocationNodeId || activeInspection.location_node_id || undefined,
          title: inspectionTitle.trim() || activeInspection.title,
        });
        // The signature is stored first: an inspection that is completed always carries the signature
        // of the person who walked it, even when the connection drops between the two steps.
        if (inspectionSignature && !activeInspection.signature_image) {
          await signInspection(client, activeInspection.id, inspectionSignature);
          setActiveInspection((current) => current ? { ...current, signed_by: inspectionSignature.name, signed_at: inspectionSignature.signedAt, signature_image: inspectionSignature.image } : current);
        }
        // The result and its findings are written before the checklist completes the record.
        await updateInspectionSpec(client, activeInspection.id, cleanSpecValues("inspection", inspectionSpecValues));
        // The answers of a finished inspection are fixed; the server refuses them.
        if (inspectionOpen(activeInspection)) {
          const finished = await finishInspection(client, inspectionToFinish, inspectionAnswers);
          // Completed from here on: when a later step fails, trying again must not offer the fixed answers once more.
          setActiveInspection((current) => current ? { ...current, status: finished.status, completed_at: finished.completed_at } : current);
        }
        await pinRecord("inspection", activeInspection.id, inspectionDrawing);
        // Before the witness: photos leave the form once they are queued, a second witness signature would be refused.
        await queueInspectionPhotos(activeInspection);
        // INSPECTION-WITNESS stage 2: the contractor's witness signature on this tablet, as an external representative.
        if (inspectionWitness.image && inspectionWitness.name.trim()) {
          await recordSignoffAction(client, {
            projectId, recordKind: "inspection", recordId: activeInspection.id, profile: "INSPECTION-WITNESS", stage: 2, action: "witness",
            actorRole: text("Contractor witness", "Getuige aannemer"), attestation: "external_representative", actorName: inspectionWitness.name.trim(),
            signatureImage: inspectionWitness.image,
          });
        } else if (inspectionSendToApp) {
          await requestPortalSignatures("inspection", activeInspection.id, inspectionTitle.trim() || activeInspection.title, [{ audience: "contractor", name: inspectionWitness.name }], String(inspectionSpecValues.responsible_contractor_ref ?? ""));
        }
      },
      () => (inspectionOpen(activeInspection) ? text("Inspection completed and signed.", "Inspectie afgerond en ondertekend.") : text("Inspection updated.", "Inspectie bijgewerkt.")) + pinWarning.current,
    );
    if (okay) {
      checklistAutosave.clear();
      setActiveInspection(null);
      setInspectionTitle("");
      setInspectionLocationNodeId("");
    }
  };

  /** Marks the points still open in a section as passed. A point already answered (a "No", a "Fail",
      an "N/A") is an exception somebody recorded and is never overwritten. */
  const approveChecklistSection = (items: ChecklistItem[]) => {
    setInspectionAnswers((answers) => ({
      ...answers,
      ...Object.fromEntries(items
        .filter((item) => (item.response_type === "yes_no_na" || item.response_type === "pass_fail_na") && !checklistItemAnswered(item, answers[item.id]))
        .map((item) => [
          item.id,
          {
            ...answers[item.id],
            result: item.response_type === "yes_no_na" ? "yes" : "pass",
            notes: answers[item.id]?.notes ?? "",
          },
        ])),
    }));
  };

  const maximumPhotos = 12;
  const addPhotosToStack = (
    files: FileList | null,
    setFiles: Dispatch<SetStateAction<PhotoEvidence[]>>,
    setError: Dispatch<SetStateAction<string>>,
  ) => {
    if (!files) return;
    const maximumMegabytes = data.settings?.max_file_size_mb ?? 100;
    // Read now: the input is emptied for the next photo as soon as this returns.
    const candidates = Array.from(files);
    // Judged by the bytes, like every other camera button: an Android camera that labels a
    // JPEG "image/jpg" or gives it no type was refused here although the photo was fine.
    void prepareCameraPhotos(candidates, maximumMegabytes * 1024 * 1024).then(({ photos: valid, refused }) => {
    setError(refused.length ? photoRefusalMessage(refused, text, maximumMegabytes) : "");
    setFiles((current) => {
      const keyed = new Map(current.map((photo) => [`${photo.original.name}:${photo.original.size}:${photo.original.lastModified}`, photo]));
      valid.forEach((file) => {
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        if (!keyed.has(key)) keyed.set(key, toPhotoEvidence(file));
      });
      if (keyed.size > maximumPhotos) queueMicrotask(() => setError(text(`A record holds ${maximumPhotos} photos. The others were not added.`, `Een registratie heeft ruimte voor ${maximumPhotos} foto's. De andere zijn niet toegevoegd.`)));
      return [...keyed.values()].slice(0, maximumPhotos);
    });
    });
  };

  const addFindingPhotos = (files: FileList | null) => addPhotosToStack(files, setFindingPhotos, setFindingPhotoError);

  // v5.0 "Form title": suggested as "<Type / Category> - <Location> - <date>" as soon as those are
  // chosen; it follows the suggestion until the user writes their own title.
  const findingTitleSuggestion = suggestTitle({
    typeOrCategory: findingForm.issueCategory || String(findingSpec.ncr_category ?? ""),
    location: findingCoversEveryBuilding ? "" : findingBuildingsLabel,
    date: issueDateLabel,
  });
  const lastFindingTitleSuggestion = useRef("");
  useEffect(() => {
    const previous = lastFindingTitleSuggestion.current;
    lastFindingTitleSuggestion.current = findingTitleSuggestion;
    if (!findingTitleSuggestion) return;
    setFindingForm((current) => (titleFollowsSuggestion(current.title, previous) && current.title !== findingTitleSuggestion ? { ...current, title: findingTitleSuggestion } : current));
  }, [findingTitleSuggestion]);

  // A portal request names a record the database knows, so one that waits on this device cannot have it yet.
  const signatureRequestLater = ` ${text("The signature request is not sent yet: open the record when you're online, choose Edit and tap the Not on site? button again.", "Het handtekeningverzoek is nog niet verzonden: open de registratie zodra je online bent, kies Bewerken en tik opnieuw op de knop Niet op de bouwplaats?.")}`;

  const addFinding = async () => {
    if (findingForm.description.trim().length < 3) return;
    // The client's issue screen has no title box: the record takes its log line from the
    // first sentence of the description. The NCR form keeps its own subject.
    // The workbook gives the issue its own Title row; an older draft without one still
    // takes the first sentence of the description.
    const findingTitle = findingScope === "ncr" || findingForm.title.trim().length >= 3
      ? findingForm.title
      : recordLogLine(findingForm.description, `${issueTileLabel(issueTile)}${issueCategoryOption ? ` · ${text(issueCategoryOption.en, issueCategoryOption.nl)}` : findingForm.issueCategory ? ` · ${findingForm.issueCategory}` : ""}`);
    if (findingTitle.trim().length < 3) return;
    // The primary building remains on the finding; the association list makes this one
    // numbered record visible under every selected building without cloning it.
    const online = typeof navigator === "undefined" || navigator.onLine;
    let createdRecordId = "";
    // The punchlist screen picks one building, or "All buildings". A finding always
    // belongs to a building in the database, so project-wide means the same numbered
    // record associated with every building — the association list carries that without
    // cloning the record.
    const selectedFindingBuildingIds = findingBuildingIds.length ? findingBuildingIds : [findingBuildingId];
    const projectWideFinding = buildings.length > 0 && selectedFindingBuildingIds.length === buildings.length;
    const primaryFindingBuildingId = selectedFindingBuildingIds[0] ?? findingBuildingId;
    const findingPhotoBuildingId = primaryFindingBuildingId;
    const findingBuildingName = projectWideFinding
      ? text("All buildings", "Alle gebouwen")
      : selectedFindingBuildingIds.map((selectedId) => buildings.find((building) => building.id === selectedId)?.name).filter(Boolean).join(" · ") || buildingName;
    // The module decides what is created here. Without this an NCR opened from the
    // module switcher would be stored as an ordinary deficiency and vanish from the
    // NCR list it was entered in.
    const findingType = findingScope === "ncr" ? "ncr" : findingForm.type === "ncr" ? "deficiency" : findingForm.type;
    const draft = {
      projectId,
      buildingId: primaryFindingBuildingId,
      buildingIds: selectedFindingBuildingIds,
      type: findingType,
      title: findingTitle,
      description: findingForm.description,
      severity: findingForm.severity,
      responsiblePartyId: findingForm.responsiblePartyId,
      assignedUserId: findingForm.responsibleUserId,
      responsiblePerson: findingForm.responsiblePerson,
      issueType: findingForm.issueType,
      issueCategory: issueCategoryOption ? text(issueCategoryOption.en, issueCategoryOption.nl) : findingForm.issueCategory,
      immediateActions: findingForm.immediateActions,
      immediateActionOther: findingForm.immediateActionOther,
      rootCause: findingForm.rootCause,
      latitude: findingForm.latitude.trim() === "" ? null : Number(findingForm.latitude),
      longitude: findingForm.longitude.trim() === "" ? null : Number(findingForm.longitude),
      locationLabel: findingBuildingName,
      impactSummary: findingForm.impactSummary,
      actionSteps: findingForm.actionSteps,
      escalationRequired: findingForm.escalationRequired,
      disposition: findingForm.disposition,
      expectedResolutionDate: findingForm.expectedResolutionDate,
      sourceCatalogSubject: findingForm.sourceCatalogSubject,
      referenceChecklist: findingForm.referenceChecklist,
      // The two lists at the head of the NCR form, stored as the words that stand on the
      // printed form rather than as an internal id.
      ncrCategory: ncrCategoryOption ? text(ncrCategoryOption.en, ncrCategoryOption.nl) : "",
      ncrWorkType: ncrWorkTypeOption ? text(ncrWorkTypeOption.en, ncrWorkTypeOption.nl) : "",
      recommendedAction: findingForm.recommendedAction || undefined,
      recommendedActionDetail: findingForm.recommendedActionDetail,
      remarks: findingForm.remarks,
      // Who drew the record up is stored with the record, so the register and the printed
      // form never have to guess it from whoever opens the file later.
      issuedBy: currentUserName,
      signedBy: findingForm.signedBy,
      signedAt: findingForm.signedAt,
      signedPosition: findingForm.signedPosition,
      signatureImage: findingForm.signatureImage || null,
      locationNodeId: findingLocationNodeId,
      extraIssueManagement: {
        spec: cleanSpecValues(findingSpecForm, findingSpecValues, data.settings?.spec_configuration),
        responsible_role: findingForm.responsibleRole || null,
        ...contractorSignatureDetails(findingForm.contractorSignature),
      },
    };
    // The record itself is created first whenever there is a connection. That is what
    // makes the link to the contractor available the moment the NCR is submitted; the
    // photos still travel over the offline queue and attach themselves to it.
    let created: Finding | null = null;
    let queuedOffline = false;
    const success = !online && findingPhotos.length
      ? text("Issue saved on this device. Sent when you're online.", "Issue opgeslagen op dit apparaat. Wordt verstuurd zodra je online bent.")
      : () => {
        const number = created?.finding_number || data.findings.find((item) => item.id === editingFindingId)?.finding_number;
        return `${findingType === "ncr" ? text("NCR saved.", "NCR opgeslagen.") : text("Issue saved.", "Issue opgeslagen.")}${number ? ` ${text("Number", "Nummer")} ${number}.` : ""}`;
      };
    const okay = await run(async () => {
      // Creating the day report needs the network. Without one the record keeps the report
      // it already knows about; the queue attaches it to today's report when it is sent.
      const effectiveReportId = online ? await ensureProjectDayReport(client, projectId, reportId) : reportId;
      // The record is written first, with or without a connection: without one it goes
      // to the device and appears in the list marked as waiting, so a supervisor sees
      // that the issue is registered instead of nothing at all.
      if (editingFindingId) {
        if (!online) throw new Error(text("Go online to edit an existing record.", "Ga online om een bestaande registratie te bewerken."));
        created = await updateFindingRecord(client, {
          projectId,
          id: editingFindingId,
          buildingId: primaryFindingBuildingId,
          buildingIds: selectedFindingBuildingIds,
          locationNodeId: draft.locationNodeId,
          title: findingTitle,
          description: draft.description,
          severity: draft.severity as Finding["severity"],
          priority: issuePriority as Finding["priority"],
          responsiblePartyId: draft.responsiblePartyId,
          assignedUserId: draft.assignedUserId,
          dueAt: draft.expectedResolutionDate ? `${draft.expectedResolutionDate}T23:59:59-03:00` : null,
          issueManagement: {
            // Everything stored earlier stays: an edit only replaces the boxes on screen.
            ...(data.findings.find((item) => item.id === editingFindingId)?.issue_management ?? {}),
            ncr_category: draft.ncrCategory,
            ncr_work_type: draft.ncrWorkType,
            signed_position: draft.signedPosition,
            ...draft.extraIssueManagement,
            issue_type: draft.issueType,
            issue_category: draft.issueCategory,
            immediate_actions: draft.immediateActions,
            immediate_action_other: draft.immediateActionOther,
            responsible_person: draft.responsiblePerson,
            root_cause: draft.rootCause,
            latitude: draft.latitude,
            longitude: draft.longitude,
            location_label: draft.locationLabel,
            impact_summary: draft.impactSummary,
            action_steps: draft.actionSteps,
            escalation_required: draft.escalationRequired,
            disposition: draft.disposition,
            expected_resolution_date: draft.expectedResolutionDate || null,
            source_catalog_subject: draft.sourceCatalogSubject,
            date_identified: findingForm.dateIdentified || null,
            reference_checklist: draft.referenceChecklist,
            recommended_action: draft.recommendedAction,
            recommended_action_detail: draft.recommendedActionDetail,
            remarks: draft.remarks,
            issued_by: currentUserName,
            issued_at: new Date().toISOString(),
            signed_by: draft.signedBy,
            signed_at: draft.signedAt || null,
            signature_image: draft.signatureImage,
          },
        });
        createdRecordId = editingFindingId;
      } else {
        const saved = await saveRecordOnlineOrQueue({
          kind: "finding",
          projectId,
          input: { ...draft, reportId: effectiveReportId },
          preview: {
            title: draft.title,
            description: draft.description,
            buildingId: primaryFindingBuildingId,
            locationNodeId: draft.locationNodeId || null,
            severity: draft.severity,
            priority: issuePriority,
            dueAt: draft.expectedResolutionDate ? `${draft.expectedResolutionDate}T23:59:59-03:00` : null,
            recordType: findingType,
          },
          pin: { recordType: "observation", location: findingDrawing },
          send: (idempotencyKey) => createFinding(client, { ...draft, reportId: effectiveReportId, idempotencyKey }),
        });
        queuedOffline = saved.queued;
        created = saved.record;
        createdRecordId = saved.id;
      }
      // V5-03: the pin follows the saved record (the pin of an offline record waits with it).
      if (editingFindingId || (created && !queuedOffline)) await pinRecord("observation", createdRecordId, findingDrawing);
      if (findingSendToApp && !findingForm.contractorSignature.image && (editingFindingId || (created && !queuedOffline))) {
        await requestPortalSignatures("finding", createdRecordId, findingForm.title, [{ audience: "contractor", name: findingForm.contractorSignature.name }],
          String(findingSpecValues.responsible_party_ref ?? findingForm.responsiblePartyId ?? ""));
      }
      if (findingPhotos.length) {
        const folderName = text("Findings", "Bevindingen");
        const findingFolderId = existingMediaFolderId(folderName, findingPhotoBuildingId);
        const groupId = crypto.randomUUID();
        await queueRecordPhotos({ id: createdRecordId, queued: queuedOffline, keepEditing: (id) => { findingAutosave.clear(); setEditingFindingId(id); } }, async (queue) => { for (const photo of findingPhotos) {
          const prepared = prepareEvidencePhoto(photo.file);
          // The photo's own words win over the record's; without them the register shows a
          // dozen identical titles for one issue.
          await queue({
            projectId,
            buildingId: findingPhotoBuildingId,
            reportId: effectiveReportId,
            folderId: findingFolderId,
            folderName,
            kind: "photo",
            sourcePhoto: photo.untouched ?? (photo.file !== photo.original ? photo.original : undefined),
            file: prepared.blob,
            fileName: prepared.fileName,
            mimeType: prepared.mimeType,
            title: photoTitle(photo) || findingTitle,
            description: photoUploadDescription(photo, findingForm.description, language),
            locationLabel: findingBuildingName,
            locationNodeId: photo.details.locationNodeId || findingLocationNodeId || null,
            spec: photoSpecFromDetails(photo.details),
            capturedAt: new Date(photo.file.lastModified || Date.now()).toISOString(),
            originalSize: photo.original.size,
            queuedSize: prepared.blob.size,
            compressed: prepared.compressed,
            findingGroup: {
              id: groupId,
              organizationId,
              // An already created record is only linked. A record that was written to the
              // device carries its local id, which the upload queue swaps for the real one
              // once the record queue has sent it. The draft below stays as the fallback
              // for uploads that were queued before records could wait on the device.
              findingId: created?.id,
              pendingRecordId: queuedOffline ? createdRecordId : undefined,
              draft: {
                organizationId,
                type: findingType,
                title: findingTitle,
                description: findingForm.description,
                severity: findingForm.severity,
                responsiblePartyId: findingForm.responsiblePartyId,
                assignedUserId: findingForm.responsibleUserId,
                responsiblePerson: findingForm.responsiblePerson,
                issueType: findingForm.issueType,
                issueCategory: issueCategoryOption ? text(issueCategoryOption.en, issueCategoryOption.nl) : "",
                immediateActions: findingForm.immediateActions,
                immediateActionOther: findingForm.immediateActionOther,
                rootCause: findingForm.rootCause,
                impactSummary: findingForm.impactSummary,
                actionSteps: findingForm.actionSteps,
                escalationRequired: findingForm.escalationRequired,
                disposition: findingForm.disposition,
                expectedResolutionDate: findingForm.expectedResolutionDate,
                sourceCatalogSubject: findingForm.sourceCatalogSubject,
                dateIdentified: findingForm.dateIdentified,
                referenceChecklist: findingForm.referenceChecklist,
                ncrCategory: ncrCategoryOption ? text(ncrCategoryOption.en, ncrCategoryOption.nl) : "",
                ncrWorkType: ncrWorkTypeOption ? text(ncrWorkTypeOption.en, ncrWorkTypeOption.nl) : "",
                recommendedAction: findingForm.recommendedAction || undefined,
                recommendedActionDetail: findingForm.recommendedActionDetail,
                remarks: findingForm.remarks,
                issuedBy: currentUserName,
                signedBy: findingForm.signedBy,
                signedAt: findingForm.signedAt,
                signedPosition: findingForm.signedPosition,
                signatureImage: findingForm.signatureImage || null,
                locationNodeId: findingLocationNodeId || undefined,
                buildingIds: selectedFindingBuildingIds,
              },
            },
          });
        } });
        // Record and photos are stored: closing the app while they are sent must not offer them again as a new record.
        findingAutosave.clear();
        await sendQueuedPhotos();
      }
    }, () => (typeof success === "string" ? success : success()) + pinWarning.current, findingSendToApp && !findingForm.contractorSignature.image ? signatureRequestLater : "");
    if (okay) {
      // The issue is filed, so the parked draft of it has nothing left to protect.
      clearRecordDraft("issue", projectId);
      findingAutosave.clear();
      resetFindingForm();
      setEditingFindingId("");
      setShowForm(false);
      // Right after submitting, the record itself offers the link to the contractor:
      // an NCR only works when the party that must correct it actually receives it.
      // The contractor link only exists for a record the database has actually numbered.
      setSubmittedFinding(queuedOffline ? null : created);
    }
  };

  // Every follow-up row of an incident or an agreement becomes its own action record, with its
  // owner and due date, linked to the record. The database creates them in the same transaction as
  // the save (also on offline replay) and writes the action id into the row (F08).

  const addHse = async () => {
    if (hseForm.description.trim().length < 3) return;
    // The client's screen has no title box: the record takes its log line from the first
    // sentence of what was observed, so the list still reads as a list.
    const hseTitle = hseForm.title.trim().length >= 3 ? hseForm.title.trim() : recordLogLine(hseForm.description, `${hseTileLabel(hseIssueTile)}${hseCategoryOption ? ` · ${text(hseCategoryOption.en, hseCategoryOption.nl)}` : ""}`);
    const hseLatitude = hseForm.latitude.trim() === "" ? null : Number(hseForm.latitude);
    const hseLongitude = hseForm.longitude.trim() === "" ? null : Number(hseForm.longitude);
    const hseDueAt = new Date(`${hseDueValue}-03:00`);
    const hseResponsibleRef = [hseSpecValues.person_involved_ref, hseSpecValues.action_owner_ref].map(String).find((reference) => reference.startsWith("party:"));
    // An incident's corrective actions are rows (action — owner — due); the record's own
    // corrective-action box keeps them as one readable text for lists and older reports.
    const hseCorrectiveSummary = hseSpecForm === "hse_incident"
      ? ((hseSpecValues.corrective_actions as SpecRow[] | undefined) ?? []).filter((row) => typeof row === "object" && row.action?.trim()).map((row) => [row.action, row.owner, row.due].filter(Boolean).join(" — ")).join("\n") || hseForm.correctiveAction
      : hseForm.correctiveAction;
    const hseExtra = {
      spec: cleanSpecValues(hseSpecForm, hseSpecValues, data.settings?.spec_configuration),
      responsible_role: hseForm.responsibleRole || null,
      ...contractorSignatureDetails(hseForm.contractorSignature),
    };
    const selectedHseBuildingIds = hseBuildingIds.length ? hseBuildingIds : [hseBuildingId];
    const primaryHseBuildingId = selectedHseBuildingIds[0] ?? hseBuildingId;
    const projectWideHse = selectedHseBuildingIds.length === buildings.length;
    const hsePhotoBuildingId = primaryHseBuildingId;
    const hseBuildingName = projectWideHse
      ? text("All buildings", "Alle gebouwen")
      : selectedHseBuildingIds.map((selectedId) => buildings.find((building) => building.id === selectedId)?.name).filter(Boolean).join(" · ") || buildingName;
    const hseOnline = typeof navigator === "undefined" || navigator.onLine;
    let savedHseNumber = data.hseEvents.find((item) => item.id === editingHseId)?.event_number ?? "";
    const okay = await run(
      async () => {
        const effectiveReportId = hseOnline ? await ensureProjectDayReport(client, projectId, reportId) : reportId;
        const input = {
            projectId,
            buildingId: primaryHseBuildingId,
            buildingIds: selectedHseBuildingIds,
            locationNodeId: hseLocationNodeId,
            reportId: effectiveReportId,
            type: hseForm.type,
            category: hseForm.category,
            title: hseTitle,
            description: hseForm.description,
            severity: hseForm.severity,
            confidential: hseForm.confidential,
            immediateMeasure: hseImmediateMeasure(hseForm),
            issueType: hseForm.issueType,
            issueCategory: hseCategoryOption ? text(hseCategoryOption.en, hseCategoryOption.nl) : hseForm.issueCategory,
            immediateActions: hseForm.immediateActions,
            immediateActionOther: hseForm.immediateActionOther,
            responsiblePerson: hseForm.responsiblePerson,
            responsibleUserId: hseForm.responsibleUserId,
            dueAt: Number.isNaN(hseDueAt.getTime()) ? null : hseDueAt.toISOString(),
            rootCause: hseForm.rootCause,
            correctiveAction: hseCorrectiveSummary,
            notes: hseForm.notes,
            latitude: hseLatitude,
            longitude: hseLongitude,
            locationLabel: hseBuildingName,
            signedBy: hseSignature?.name,
            signedAt: hseSignature?.signedAt,
            signatureImage: hseSignature?.image ?? null,
            extra: hseExtra,
        };
        let eventId = editingHseId;
        let eventQueued = false;
        if (editingHseId) {
          if (!hseOnline) throw new Error(text("Go online to edit an existing record.", "Ga online om een bestaande registratie te bewerken."));
          await updateHseRecord(client, {
            projectId,
            id: editingHseId,
            buildingId: primaryHseBuildingId,
            buildingIds: selectedHseBuildingIds,
            locationNodeId: hseLocationNodeId,
            type: hseForm.type,
            category: hseForm.category,
            title: hseTitle,
            description: hseForm.description,
            severity: hseForm.severity as HseEvent["severity"],
            confidential: hseForm.confidential,
            immediateMeasure: hseImmediateMeasure(hseForm),
            issueType: hseForm.issueType,
            issueCategory: hseCategoryOption ? text(hseCategoryOption.en, hseCategoryOption.nl) : hseForm.issueCategory,
            immediateActions: hseForm.immediateActions,
            immediateActionOther: hseForm.immediateActionOther,
            responsiblePerson: hseForm.responsiblePerson,
            responsibleUserId: hseForm.responsibleUserId,
            dueAt: Number.isNaN(hseDueAt.getTime()) ? null : hseDueAt.toISOString(),
            rootCause: hseForm.rootCause,
            correctiveAction: hseCorrectiveSummary,
            notes: hseForm.notes,
            latitude: hseLatitude,
            longitude: hseLongitude,
            locationLabel: hseBuildingName,
            signature: hseSignature,
            extra: hseExtra,
          });
        } else {
          const saved = await saveRecordOnlineOrQueue({
            kind: "hse",
            projectId,
            input,
            preview: {
              title: hseTitle,
              description: hseForm.description,
              buildingId: primaryHseBuildingId,
              locationNodeId: hseLocationNodeId || null,
              severity: hseForm.severity,
              priority: hsePriority,
              dueAt: Number.isNaN(hseDueAt.getTime()) ? null : hseDueAt.toISOString(),
              recordType: hseForm.type,
            },
            pin: { recordType: "hse_event", location: hseDrawing },
            send: (idempotencyKey) => createHseEvent(client, { ...input, idempotencyKey }),
          });
          eventId = saved.id;
          eventQueued = saved.queued;
          savedHseNumber = saved.record?.event_number ?? "";
          if (!saved.queued) await pinRecord("hse_event", eventId, hseDrawing);
          if (!saved.queued && hseSendToApp && !hseForm.contractorSignature.image) await requestPortalSignatures("hse_event", eventId, hseTitle, [{ audience: "contractor", name: hseForm.contractorSignature.name }], hseResponsibleRef);
        }
        if (editingHseId) await pinRecord("hse_event", editingHseId, hseDrawing);
        if (editingHseId && hseSendToApp && !hseForm.contractorSignature.image) await requestPortalSignatures("hse_event", editingHseId, hseTitle, [{ audience: "contractor", name: hseForm.contractorSignature.name }], hseResponsibleRef);
        if (hsePhotos.length && eventId) {
          const folderName = "HSE";
          const folderId = existingMediaFolderId(folderName, hsePhotoBuildingId);
          await queueRecordPhotos({ id: eventId, queued: eventQueued, keepEditing: (id) => { hseAutosave.clear(); setEditingHseId(id); } }, async (queue) => { for (const photo of hsePhotos) {
            const prepared = prepareEvidencePhoto(photo.file);
            const caption = photoTitle(photo);
            await queue({
              projectId,
              buildingId: hsePhotoBuildingId,
              reportId: effectiveReportId,
              folderId,
              folderName,
              kind: "photo",
              sourcePhoto: photo.untouched ?? (photo.file !== photo.original ? photo.original : undefined),
              file: prepared.blob,
              fileName: prepared.fileName,
              mimeType: prepared.mimeType,
              // The photo's own text wins; the record title is only the fallback.
              title: caption || hseTitle,
              description: photoUploadDescription(photo, hseForm.description, language),
              locationLabel: hseBuildingName,
              locationNodeId: photo.details.locationNodeId || hseLocationNodeId || null,
              spec: photoSpecFromDetails(photo.details),
              capturedAt: new Date(photo.file.lastModified || Date.now()).toISOString(),
              originalSize: photo.original.size,
              queuedSize: prepared.blob.size,
              compressed: prepared.compressed,
              recordLink: { organizationId, recordType: "hse", recordId: eventId, relationship: "evidence" },
            });
          } });
          // Record and photos are stored: closing the app while they are sent must not offer them again as a new record.
          hseAutosave.clear();
          await sendQueuedPhotos();
        }
      },
      // Only a save that really waits on the device says so; online the server has it already.
      typeof navigator !== "undefined" && !navigator.onLine
        ? text("Saved on this device. Photos are sent when you're online.", "Opgeslagen op dit apparaat. Foto's worden verzonden zodra je online bent.")
        : () => text("HSE saved.", "HSE opgeslagen.") + (savedHseNumber ? ` ${text("Number", "Nummer")} ${savedHseNumber}.` : "") + pinWarning.current,
      hseSendToApp && !hseForm.contractorSignature.image ? signatureRequestLater : "",
    );
    if (okay) {
      // The issue is filed, so the parked draft of it has nothing left to protect.
      clearRecordDraft("hse", projectId);
      hseAutosave.clear();
      resetHseForm();
      setEditingHseId("");
      setShowForm(false);
    }
  };

  /**
   * "Send to app" (Word v2.0 §7.3, §14): a party not on site is asked to sign the saved record in its own portal. The
   * request goes to the named company, else the responsible company of the record, else the only eligible one or the only contractor. With several
   * candidates and none named, nothing is sent and the save says so.
   */
  const requestPortalSignatures = async (
    recordType: "register_entry" | "finding" | "hse_event" | "inspection",
    recordId: string,
    title: string,
    requests: Array<{ audience: "contractor" | "client"; name: string }>,
    responsibleRef = "",
  ) => {
    for (const { audience, name } of requests) {
      // The contractor portal also serves suppliers: a delivery asks its supplier, every other form a contractor first.
      const preferred = recordType === "register_entry" && registerForm.type === "delivery" ? ["supplier"] : ["contractor", "subcontractor"];
      const eligible = parties.filter((party) => audience === "client" ? party.type === "client" : !["client", "supervisor"].includes(party.type))
        .sort((left, right) => Number(preferred.includes(right.type)) - Number(preferred.includes(left.type)));
      const party = eligible.find((item) => name.trim() && item.name.toLowerCase() === name.trim().toLowerCase())
        ?? eligible.find((item) => responsibleRef === `party:${item.id}` || responsibleRef === item.id)
        ?? [eligible, eligible.filter((item) => preferred.includes(item.type))].find((group) => group.length === 1)?.[0];
      if (!party && eligible.length) {
        // Never a guess: the request would show this record to a company that has nothing to do with it.
        pinWarning.current += ` ${audience === "client"
          ? text("The signature request was not sent: choose the client on the form and save again.", "Het handtekeningverzoek is niet verzonden: kies de opdrachtgever op het formulier en sla opnieuw op.")
          : text("The signature request was not sent: choose the contractor on the form and save again.", "Het handtekeningverzoek is niet verzonden: kies de aannemer op het formulier en sla opnieuw op.")}`;
        continue;
      }
      if (!party) {
        pinWarning.current += ` ${audience === "client" ? text("No client organisation on this project to send the signature request to.", "Geen opdrachtgever in dit project om het handtekeningverzoek naar te sturen.") : text("No contractor organisation on this project to send the signature request to.", "Geen aannemer in dit project om het handtekeningverzoek naar te sturen.")}`;
        continue;
      }
      try {
        await shareToPortal(client, { projectId, audience, partyId: party.id, recordType: recordType === "hse_event" ? "hse" : recordType, recordId, title: title || recordId, summary: "", requestedAction: "sign", priority: "normal", dueAt: null });
      } catch (caught) {
        pinWarning.current += ` ${text("The signature request was not sent", "Het handtekeningverzoek is niet verzonden")}: ${userFacingError(caught, text)}`;
      }
    }
  };
  const sendRegisterSignatureRequests = (recordId: string, title: string) => requestPortalSignatures("register_entry", recordId, title, [
    ...(registerSendToApp.contractor && registerContractorSignatureApplies && !registerContractorSignature.image ? [{ audience: "contractor" as const, name: registerContractorSignature.name }] : []),
    ...(registerSendToApp.client && agreementRegister && sheetRegister && !registerClientSignature.image ? [{ audience: "client" as const, name: registerClientSignature.name }] : []),
  ], String((registerForm.type === "delivery" ? registerSpecValues.supplier_ref : registerSpecValues.responsible_party_ref) ?? ""));

  const addRegisterEntry = async () => {
    if (registerTitle.length < 3) return;
    // Excel v5.0 Materials Delivery, Lessons Learned and Agreements Made have no location row and keep Project hidden
    // (auto, stored): a new record of these sheets is filed under the whole project, never asked for a building.
    const projectLevelSheet = projectLevelRegisterTypes.includes(registerForm.type) && !editingRegisterId && buildings.length > 0;
    const selectedRegisterBuildingIds = projectLevelSheet ? buildings.map((building) => building.id)
      : registerBuildingIds.length ? registerBuildingIds : [registerBuildingId];
    const registerRecordBuildingId = selectedRegisterBuildingIds[0] ?? registerBuildingId;
    const projectWideRegister = selectedRegisterBuildingIds.length === buildings.length;
    const registerPhotoBuildingId = registerRecordBuildingId;
    const registerBuildingName = projectWideRegister
      ? text("Whole project · all buildings", "Hele project · alle gebouwen")
      : selectedRegisterBuildingIds.map((selectedId) => buildings.find((building) => building.id === selectedId)?.name).filter(Boolean).join(" · ") || buildingName;
    const selectedDrawing = registerDrawings.find((drawing) => drawing.id === registerDrawingId);
    const editingRegister = data.registerEntries.find((entry) => entry.id === editingRegisterId);
    // Only the lines that were actually filled in; an empty extra line is not a delivery.
    const deliveryLines = registerLines.filter((line) => line.quantity.trim() !== "" && Number.isFinite(Number(line.quantity)));
    // The photos the form asked for by name, in the order the form asks for them.
    const namedRegisterPhotos = Object.entries(registerNamedPhotos)
      .flatMap(([role, photo]) => photo ? [{ role, photo }] : []);
    const baseDetails = controlledRegister
      ? {
        // A sheet without a title row (TI) is filed under the line it is read back by.
        ...createControlledDocumentDetails(sheetRegister ? { ...registerForm, title: registerTitle } : registerForm, {
          projectName,
          projectCode,
          buildingName: registerBuildingName,
          currentUserName,
        }),
        // A change order carries the client's own sections next to the shared document
        // header, so the register, the printed form and the reports read the same thing.
        ...(changeOrderRegister ? changeOrderDetails(changeOrder) : {}),
        ...(registerContractorSignatureApplies ? contractorSignatureDetails(registerContractorSignature) : {}),
        named_photos: namedRegisterPhotos.map(({ role, photo }) => ({
          role,
          label: namedPhotoLabel(role, "en"),
          caption: photoTitle(photo),
        })),
      }
      : {
        description: lessonsLearnedRegister ? lessonForm.issue.trim() : registerForm.details,
        outcome: registerOutcome || null,
        // Every line of the delivery, and the first one still as the plain quantity and
        // unit the register and the reports already read.
        lines: deliveryLines.map((line) => ({ quantity: Number(line.quantity), unit: line.unit.trim() || null, description: line.description.trim() || null })),
        ...(registerContractorSignatureApplies ? contractorSignatureDetails(registerContractorSignature) : {}),
        quantity: deliveryLines.length ? Number(deliveryLines[0].quantity) : null,
        unit: deliveryLines[0]?.unit.trim() || null,
        // An agreement carries the two parties that made it and their signatures. On the v5 sheet (mockup 15) these are
        // the contractor's and the client representative's acknowledgements next to the recording supervisor.
        ...(agreementRegister ? { ...agreementSignatureDetails(agreementForm), ...agreementRecordDetails(agreementRecord) } : {}),
        ...(agreementRegister && sheetRegister ? clientSignatureDetails(registerClientSignature) : {}),
        // Which of the named boxes actually carry a picture. The pictures themselves live
        // in the media library; the record says which box each one was taken in.
        named_photos: namedRegisterPhotos.map(({ role, photo }) => ({
          role,
          label: namedPhotoLabel(role, "en"),
          caption: photoTitle(photo),
        })),
        // A project delay report: what slipped, by how many calendar days, and where that
        // puts the finish date — with the two pictures that evidence it.
        ...(delayReportRegister ? delayReportDetails(delayForm) : {}),
        // A lesson learned: the issue, its cause, the fix, the expected result and the
        // follow-up, exactly as on the client's own form — minus the target date, which
        // was struck off it.
        ...(lessonsLearnedRegister ? {
          project_phase: lessonForm.projectPhase || null,
          issue: lessonForm.issue.trim(),
          cause: lessonForm.cause.trim(),
          solution_improvement: lessonForm.solution.trim(),
          expected_results: lessonForm.expectedResults.trim(),
          follow_up_action: lessonForm.followUpAction.trim(),
          responsible_person: lessonForm.responsiblePerson.trim(),
          lesson_status: lessonForm.status,
        } : {}),
      };
    const registerOnline = typeof navigator === "undefined" || navigator.onLine;
    let savedRegisterNumber = "";
    const okay = await run(
      async () => {
        // A document attachment is uploaded to private storage and lives inside the record
        // itself, so it cannot be added afterwards. Without a connection the register item
        // can still be written to the device — the attachment cannot, and saying so is
        // better than dropping the file silently.
        if (!registerOnline && (registerFiles.length || registerCertificates.length)) {
          throw new Error(text("Attachments need a connection. Remove them to save on this device, or go online.", "Bijlagen hebben verbinding nodig. Verwijder ze om op dit apparaat op te slaan, of ga online."));
        }
        // Photos attached to a delay report or a lesson learned (optional in the workbook, rows 20 / 18)
        // must reach the server with it.
        // A formal record that exists without them is what the QA sweep found (M20), so these two
        // are only saved with a connection, and only stay saved once the pictures are confirmed.
        // Since the PDR sheet (PR #22) its evidence is taken in the general photo field, not a
        // named box: either kind makes the photos part of the formal report (QA M20).
        const photosAreMandatory = !editingRegisterId && (delayReportRegister || lessonsLearnedRegister) && (namedRegisterPhotos.length + registerPhotos.length) > 0;
        if (photosAreMandatory && !registerOnline) {
          throw new Error(text("This form needs a connection: the attached photos must be confirmed before it is saved. Your entries stay on this screen.", "Dit formulier heeft verbinding nodig: de toegevoegde foto's moeten bevestigd zijn voordat het wordt opgeslagen. Je invoer blijft op dit scherm staan."));
        }
        const effectiveReportId = registerOnline ? await ensureProjectDayReport(client, projectId, reportId) : reportId;
        const uploadedFiles = [];
        for (const file of registerFiles) {
          const uploaded = await uploadProjectFile(client, {
            projectId,
            buildingId: registerPhotoBuildingId,
            category: "document",
            file,
          });
          uploadedFiles.push({
            file_id: uploaded.fileId,
            sha256: uploaded.sha256,
            name: file.name,
            mime_type: file.type || "application/octet-stream",
            size_bytes: file.size,
          });
        }
        for (const file of registerCertificates) {
          const uploaded = await uploadProjectFile(client, { projectId, buildingId: registerPhotoBuildingId, category: "document", file });
          uploadedFiles.push({
            file_id: uploaded.fileId,
            sha256: uploaded.sha256,
            name: file.name,
            mime_type: file.type || "application/octet-stream",
            size_bytes: file.size,
            kind: "certificate",
          });
        }
        const registerInput = {
          projectId,
          buildingId: registerRecordBuildingId,
          buildingIds: selectedRegisterBuildingIds,
          locationNodeId: registerLocationNodeId,
          reportId: effectiveReportId,
          type: registerForm.type,
          title: registerTitle,
          responsiblePartyId: registerForm.responsiblePartyId,
          dueAt: registerForm.dueDate || null,
          details: detailsForEdit(editingRegister?.details, {
            ...baseDetails,
            ...(registerSpecForm ? { spec: cleanSpecValues(registerSpecForm, registerSpecValues, data.settings?.spec_configuration) } : {}),
            ...(controlledRegister && editingRegister ? { issue_date: String(editingRegister.details?.issue_date || documentIssueDate) } : {}),
            attachment_files: uploadedFiles.length ? uploadedFiles : editingRegister?.details?.attachment_files ?? [],
            drawing_file_id: selectedDrawing?.id ?? editingRegister?.details?.drawing_file_id ?? null,
            drawing_name: selectedDrawing?.original_name ?? editingRegister?.details?.drawing_name ?? null,
            ...(registerDrawingLocation ? { drawing_location: registerDrawingLocation } : {}),
          }),
          signedBy: controlledRegister ? registerForm.signedBy : registerSignature?.name,
          signedAt: controlledRegister ? registerForm.signedAt : registerSignature?.signedAt,
          signatureImage: controlledRegister ? registerForm.signatureImage || null : registerSignature?.image ?? null,
        };
        let entry: Pick<RegisterEntry, "id" | "entry_number">;
        if (editingRegisterId) {
          if (!registerOnline) throw new Error(text("Go online to edit an existing record.", "Ga online om een bestaande registratie te bewerken."));
          const updated = await updateRegisterRecord(client, {
            projectId,
            id: editingRegisterId,
            buildingId: registerRecordBuildingId,
            buildingIds: selectedRegisterBuildingIds,
            locationNodeId: registerLocationNodeId,
            title: registerTitle,
            dueAt: registerForm.dueDate || null,
            details: registerInput.details,
            signature: signatureFromDetails(registerInput.signedBy, registerInput.signedAt, registerInput.signatureImage),
            expectedVersion: editingRegister?.version,
          });
          entry = updated;
        } else {
          const savedEntry = await saveRecordOnlineOrQueue({
            kind: "register",
            projectId,
            input: registerInput,
            preview: {
              title: registerTitle,
              description: String(baseDetails.description ?? ""),
              buildingId: registerRecordBuildingId,
              locationNodeId: registerLocationNodeId || null,
              severity: "medium",
              priority: "normal",
              dueAt: registerForm.dueDate || null,
              recordType: registerForm.type,
            },
            pin: { recordType: "register_entry", location: registerDrawingLocation },
            send: (idempotencyKey) => createRegisterEntry(client, { ...registerInput, idempotencyKey }),
          });
          // A queued item has no number yet; the database assigns it when the item is sent.
          entry = savedEntry.record ?? { id: savedEntry.id, entry_number: "" };
        }
        // V5-03: the record's pin on the chosen drawing revision (kept in details.drawing_location for offline records).
        if (editingRegisterId || entry.entry_number) await pinRecord("register_entry", entry.id, registerDrawingLocation);
        // "Send to app": a party not on site is asked to sign in its portal (a "signature requested" notification).
        if (entry.entry_number || editingRegisterId) await sendRegisterSignatureRequests(entry.id, registerTitle);
        // The agreement's action (rows 11 and 12) becomes an action record of its own in the database (F08).
        // Site photos belong to a register item as much as documents do. The photos the
        // form asked for by name are filed the same way and in the same folder, but keep
        // the name of the box they were taken in, so the report can tell them apart.
        if (registerPhotos.length || namedRegisterPhotos.length) {
          const folderName = text("Register evidence", "Registerbewijs");
          const folderId = existingMediaFolderId(folderName, registerPhotoBuildingId);
          const filedPhotos = [
            ...namedRegisterPhotos.map(({ role, photo }) => ({ photo, role })),
            ...registerPhotos.map((photo) => ({ photo, role: "" })),
          ];
          const queuedPhotoIds: string[] = [];
          await queueRecordPhotos({ id: entry.id, queued: !editingRegisterId && !entry.entry_number, keepEditing: (id) => { registerAutosave.clear(); setEditingRegisterId(id); } }, async (queue) => { for (const { photo, role } of filedPhotos) {
            const prepared = prepareEvidencePhoto(photo.file);
            const written = photoTitle(photo);
            const caption = role
              ? [namedPhotoLabel(role, language), written].filter(Boolean).join(" · ")
              : written;
            const queuedPhoto = await queue({
              projectId,
              buildingId: registerPhotoBuildingId,
              reportId: effectiveReportId,
              folderId,
              folderName,
              kind: "photo",
              sourcePhoto: photo.untouched ?? (photo.file !== photo.original ? photo.original : undefined),
              file: prepared.blob,
              fileName: prepared.fileName,
              mimeType: prepared.mimeType,
              title: caption || `${entry.entry_number} · ${registerForm.title.trim()}`.slice(0, 120),
              description: photoUploadDescription(photo, "", language),
              locationLabel: registerBuildingName,
              locationNodeId: photo.details.locationNodeId || registerLocationNodeId || null,
              spec: photoSpecFromDetails(photo.details),
              capturedAt: new Date(photo.file.lastModified || Date.now()).toISOString(),
              originalSize: photo.original.size,
              queuedSize: prepared.blob.size,
              compressed: prepared.compressed,
              recordLink: { organizationId, recordType: "register_entry", recordId: entry.id, relationship: "evidence" },
            });
            queuedPhotoIds.push(queuedPhoto.id);
          } });
          // Record and photos are stored: closing the app while they are sent must not offer them again as a new record.
          // Discard, not clear: a record that is withdrawn below gets its draft back.
          registerAutosave.discard();
          if (!photosAreMandatory) await sendQueuedPhotos();
          else if (navigator.onLine) {
            try {
              await syncQueuedEvidenceNow();
            } catch {
              // The required pictures did not arrive: the record is withdrawn again, the pictures
              // are taken off the queue and the form keeps everything that was typed, so nothing
              // formal is left behind without its evidence.
              const withdrawn = await withdrawWorkspaceRecord(client, "register_entry", entry.id, "Verplichte foto's niet bevestigd; niet opgeslagen.").then(() => true, () => false);
              if (withdrawn) {
                registerAutosave.saveNow();
                await Promise.all(queuedPhotoIds.map((id) => removeOfflineUpload(id)));
                throw new Error(text("Not saved: the attached photos were not confirmed. Check the connection and save again; your entries are still here.", "Niet opgeslagen: de toegevoegde foto's zijn niet bevestigd. Controleer de verbinding en sla opnieuw op; je invoer staat er nog."));
              }
              // The record stands and its photos wait in the queue: this is a save, or saving again would make a second record.
              pinWarning.current += ` ${text("The photos are still on this device and are sent later.", "De foto's staan nog op dit apparaat en worden later verstuurd.")}`;
            }
          }
        }
        if (!editingRegisterId && registerForm.type === "punch_list") {
          const punchInput = {
            projectId,
            buildingId: registerPhotoBuildingId,
            locationNodeId: registerLocationNodeId,
            reportId: effectiveReportId,
            type: "deficiency",
            title: registerForm.title,
            description: registerForm.details,
            severity: "medium",
            responsiblePartyId: registerForm.responsiblePartyId,
            issueType: "quality",
            actionSteps: text("Correct this punch-list item and submit visual evidence.", "Herstel dit punt van de punchlist en lever visueel bewijs."),
            // A queued register item has no number yet, so the reference stays empty
            // instead of pointing at nothing.
            sourceCatalogSubject: entry.entry_number,
          };
          // The punch item is stored: a finding that fails is a warning, or saving again would make a second item.
          await saveRecordOnlineOrQueue({
            kind: "finding",
            projectId,
            input: punchInput,
            preview: {
              title: registerForm.title,
              description: registerForm.details,
              buildingId: registerPhotoBuildingId,
              locationNodeId: registerLocationNodeId || null,
              severity: "medium",
              priority: "normal",
              dueAt: null,
              recordType: "deficiency",
            },
            send: (idempotencyKey) => createFinding(client, { ...punchInput, idempotencyKey }),
          }).catch((caught) => {
            pinWarning.current += ` ${text("The issue that belongs to it was not made", "Het bijbehorende issue is niet aangemaakt")}: ${userFacingError(caught, text)}`;
          });
        }
        savedRegisterNumber = entry.entry_number;
        return entry;
      },
      () => text(`${registerNames[registerForm.type] ?? "Record"} saved.`, `${registerNames[registerForm.type] ?? "Registratie"} opgeslagen.`) + (savedRegisterNumber ? ` ${text("Number", "Nummer")} ${savedRegisterNumber}.` : "") + pinWarning.current,
      registerSendToApp.contractor || registerSendToApp.client ? signatureRequestLater : "",
    );
    if (okay) {
      registerAutosave.clear();
      setRegisterForm({ ...emptyControlledDocumentDraft, type: registerForm.type });
      setEditingRegisterId("");
      setRegisterSpec({});
      setAgreementForm({ ...emptyAgreementSignature });
      setAgreementRecord({ ...emptyAgreementRecord });
      setChangeOrder({ ...emptyChangeOrder });
      setDelayForm({ ...emptyDelayReport });
      setLessonForm({ ...emptyLessonLearned });
      setRegisterFiles([]);
      setRegisterCertificates([]);
    setRegisterCertificates([]);
      setRegisterSignature(null);
      setRegisterContractorSignature({ ...emptyContractorSignature });
      setRegisterClientSignature({ ...emptyContractorSignature });
      setRegisterSendToApp({ contractor: false, client: false });
      setRegisterOutcome("");
      setRegisterLines([{ quantity: "", unit: "", description: "" }]);
      setRegisterPhotos([]);
      setRegisterNamedPhotos({});
      setRegisterPhotoError("");
      setRegisterDrawingId("");
      setRegisterLocationNodeId("");
      setShowForm(false);
    }
  };

  const boqSelectionRef = useRef(0);
  const inspectBoqFile = async (file: File | null) => {
    const selection = ++boqSelectionRef.current;
    setBoqFile(file);
    setBoqItems([]);
    setBoqError("");
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw new Error("Het CSV-bestand is te groot (maximaal 5 MB).");
      const content = await file.text();
      if (selection !== boqSelectionRef.current) return;
      setBoqItems(parseBoqCsv(content, text));
    } catch (caught) {
      if (selection === boqSelectionRef.current) setBoqError(userFacingError(caught, text));
    }
  };

  const importBoq = async () => {
    if (!boqItems.length) return;
    const okay = await run(
      () => importProjectBoq(client, { projectId, buildingId: boqBuildingId, reportId, items: boqItems }),
      text(`${boqItems.length} BOQ lines imported.`, `${boqItems.length} BOQ-regels geïmporteerd.`),
    );
    if (okay) {
      setBoqFile(null);
      setBoqItems([]);
      setBoqError("");
    }
  };

  const moduleEnabled = (module: string) => data.settings?.modules?.[module] !== false;
  /** What the other modules recorded today, for the quality and safety blocks of the day log. */
  const todayInSuriname = reportDateInSuriname();
  const isToday = (...values: Array<string | null | undefined>) => values.some((value) => Boolean(value) && reportDateInSuriname(new Date(value!)) === todayInSuriname);
  /** A record belongs to the building being reported, also when it is filed under several. */
  const dayLogTodayFor = (logBuildingId: string): DayLogToday => {
    const inBuilding = (record: { building_ids?: string[]; building_id?: string | null }) => recordInBuilding(record, buildingId === ALL_BUILDINGS ? ALL_BUILDINGS : logBuildingId, ALL_BUILDINGS);
    return {
    inspections: data.inspections
      .filter((inspection) => inBuilding(inspection) && isToday(inspection.started_at, inspection.completed_at, inspection.planned_at))
      .map((inspection) => ({ id: inspection.id, code: inspection.inspection_number, title: inspection.title, status: inspection.status })),
    findings: data.findings
      .filter((finding) => inBuilding(finding) && finding.status !== "cancelled" && isToday(finding.created_at))
      .map((finding) => ({ id: finding.id, code: finding.finding_number, title: finding.title, type: finding.finding_type === "ncr" ? "ncr" as const : "issue" as const })),
    hse: data.hseEvents
      .filter((event) => inBuilding(event) && event.status !== "cancelled" && isToday(event.occurred_at))
      .map((event) => ({ id: event.id, code: event.event_number, title: event.title, eventType: event.event_type })),
    };
  };
  /** The counted days of the Workforce register: one line per day and building. */
  const reportDates = new Map((data.dayReports ?? []).map((report) => [report.id, report.report_date]));
  const workforceNumbers = new Map((data.dayReports ?? []).map((report) => [report.id, report.workforce_number ?? ""]));
  const workforceDays = Array.from((data.attendance ?? []).reduce((days, entry) => {
    const key = `${entry.day_report_id}:${entry.building_id}`;
    const day = days.get(key) ?? { key, reportId: entry.day_report_id, buildingId: entry.building_id, headcount: 0, visitors: 0, signedBy: "", entryIds: [] as string[] };
    day.entryIds.push(entry.id);
    if (entry.entry_type === "visitor") day.visitors += 1;
    else if (isOnSiteWorkforce(entry.entry_type, entry.spec)) day.headcount += Number(entry.headcount) || 0;
    day.signedBy = day.signedBy || entry.signed_by || "";
    days.set(key, day);
    return days;
  }, new Map<string, { key: string; reportId: string; buildingId: string; headcount: number; visitors: number; signedBy: string; entryIds: string[] }>()).values())
    .map((day) => {
      const reportDate = reportDates.get(day.reportId) ?? "";
      return {
        ...day,
        reportDate,
        recordNumber: workforceNumbers.get(day.reportId) ?? "",
        date: reportDate ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(new Date(`${reportDate}T12:00:00-03:00`)) : "",
      };
    })
    .sort((left, right) => right.reportDate.localeCompare(left.reportDate));

  // The client's Workspace page names (Word file, image 15) for the forms that share the register screen.
  const sourcePhotoIds = photoSourceIds(data.visualCaptures);
  const workspacePageTitles: Record<string, string> = {
    works_ongoing: text("Works ongoing", "Werkzaamheden gaande"),
    works_completed: text("Works completed", "Werkzaamheden afgerond"),
    delay_report: text("Project Delay Report (PDR)", "Vertragingsrapport (PDR)"),
    delivery: text("Materials delivery", "Materiaallevering"),
    technical_instruction: text("Technical instructions", "Technische instructies"),
    change_order: text("Change order (CO)", "Change order (CO)"),
    lessons_learned: text("Lessons Learned (LL)", "Geleerde lessen (LL)"),
    agreement: text("Agreements Made", "Gemaakte afspraken"),
  };
  // A Workspace tab opened on one of the client's forms lists that form's records only (OPUS-F02):
  // Works ongoing used to list every delivery, agreement, change order and instruction of the project.
  const registerListType = (focusRecordId && data.registerEntries.find((entry) => entry.id === focusRecordId)?.register_type) || registerForm.type;
  const registerListFilter = !externalSubmissionIntent && (registerTypeChosen || focusRecordId) && workspacePageTitles[registerListType] ? registerListType : "";
  const inRegisterList = (entry: { register_type: string }) => !registerListFilter || entry.register_type === registerListFilter;
  const controlledEntries = data.registerEntries.filter((entry) => inRegisterList(entry) && isControlledDocumentType(entry.register_type) && (externalSubmissionIntent || !externalSubmissionRegisterTypes.includes(entry.register_type)));
  const projectSections: Array<[Exclude<ProjectTab, "home">, string, number]> = ([
    ["inspections", text("Inspections", "Inspecties"), data.inspections.length],
    // Every tile and module header counts the form's records, like Records & Photos does; the open ones are counted on the page itself (OPUS-F11).
    ["findings", text("Issues", "Issues"), data.findings.filter((finding) => finding.finding_type !== "ncr").length],
    ["ncr", "NCR", data.findings.filter((finding) => finding.finding_type === "ncr").length],
    ["hse", hseListScope === "hse_incident" || (showForm && hseSpecForm === "hse_incident") ? text("HSE incident registration", "HSE-incidentregistratie") : "HSE", listedHse.length],
    // The page is named after what was asked for: one block of the day, or the whole day log.
    ["daily", !dayLogFocus ? text("Day log", "Daglog") : dailyWorkView === "works_completed" ? text("Works completed", "Werkzaamheden afgerond") : dailyWorkView === "delays" ? text("Delays", "Vertragingen") : text("Works ongoing", "Werkzaamheden gaande"), (data.dailyWork ?? []).length],
    ["workforce", text("Workforce", "Workforce"), workforceDays.length],
    ["documents", text("Project Documents", "Projectdocumenten"), data.files.filter((file) => file.status === "available" && !["photo", "evidence"].includes(file.category ?? "")).length + data.registerEntries.filter((entry) => ["document", "drawing", "specification", "contract", "boq"].includes(entry.register_type)).length],
    // F17: a Workspace page opened on one of the client's forms carries that form's name (images 8 and 12).
    // F17: a saved record opened from the archive or a link is headed by its own form's name.
    ["registers", workspacePageTitles[(focusRecordId && data.registerEntries.find((entry) => entry.id === focusRecordId)?.register_type) || registerForm.type] ?? text("Formal documents & registers", "Formele documenten & registers"), data.registerEntries.filter(inRegisterList).length],
    ["visual", text("Visual evidence", "Visueel bewijs"), data.visualCaptures.length],
    ["drawings", text("Drawings", "Tekeningen"), data.files.filter((file) => file.category === "drawing" && file.status === "available").length],
    ["tools", text("Calculator & notes", "Rekenmachine & notities"), data.registerEntries.filter((entry) => ["notepad", "agreement"].includes(entry.register_type)).length],
    ["files", text("Photos", "Foto's"), data.files.filter((file) => isPhotoFile(file) && !sourcePhotoIds.has(file.id)).length],
    ["assets", text("Assets", "Middelen"), data.files.length + data.inspections.length + data.findings.length + data.hseEvents.length + data.registerEntries.length + (data.dayReports ?? []).length],
  ] as Array<[Exclude<ProjectTab, "home">, string, number]>).filter(([sectionId]) => ({
    inspections: moduleEnabled("inspections"),
    findings: moduleEnabled("quality"),
    ncr: moduleEnabled("quality"),
    hse: moduleEnabled("hse"),
    daily: true,
    workforce: true,
    documents: moduleEnabled("documents"),
    registers: moduleEnabled("documents"),
    visual: moduleEnabled("visual_evidence"),
    drawings: moduleEnabled("documents"),
    tools: moduleEnabled("documents"),
    files: moduleEnabled("visual_evidence"),
    assets: moduleEnabled("documents") || moduleEnabled("visual_evidence"),
  })[sectionId]);
  const activeSectionLabel = projectSections.find(([id]) => id === tab)?.[1];
  // Word 5.4: "Open log" on each Workspace tab opens that form's log in Records & Photos → Form Logs.
  const registerLogType = (focusRecordId && data.registerEntries.find((entry) => entry.id === focusRecordId)?.register_type) || registerForm.type;
  const activeFormLog: string | null = tab === "inspections" ? "inspection"
    : tab === "findings" ? "issue"
    : tab === "ncr" ? "ncr"
    : tab === "hse" ? (showForm ? hseSpecForm : hseListScope || hseSpecForm)
    : tab === "workforce" ? "workforce"
    : tab === "files" ? "photo"
    : tab === "daily" ? (dayLogFocus ? (dailyWorkView === "works_completed" ? "works_completed" : dailyWorkView === "delays" ? "delay_report" : "works_ongoing") : null)
    : tab === "registers" ? ({ works_ongoing: "works_ongoing", works_completed: "works_completed", delay_report: "delay_report", delivery: "delivery", technical_instruction: "technical_instruction", change_order: "change_order", lessons_learned: "lessons_learned", agreement: "agreement" } as Record<string, string>)[registerLogType] ?? null
    : null;
  const openFormLog = () => {
    if (!activeFormLog) return;
    try { window.sessionStorage.setItem("codeco.open-form-log", activeFormLog); } catch { /* the log then opens on its first form */ }
    window.dispatchEvent(new CustomEvent("codeco:open-nav", { detail: "records" }));
  };
  const activeSectionCount = projectSections.find(([id]) => id === tab)?.[2] ?? 0;
  const canCreateRecord = recordModuleTabs.includes(tab) && mayCreateHere;
  // The line in plain words under the module's title: the same one its Workspace tile carries.
  const plainRegisterKeys: Record<string, PlainWordKey> = { works_ongoing: "works-ongoing", works_completed: "works-completed", delay_report: "delay-report", delivery: "materials-delivery", technical_instruction: "technical-instructions", change_order: "change-order", lessons_learned: "lessons-learned", agreement: "agreements-made" };
  const moduleLines: Record<Exclude<ProjectTab, "home">, PlainWordKey> = {
    inspections: "inspections", findings: "issues", ncr: "ncr", workforce: "workforce", documents: "documents", visual: "visual", drawings: "drawings", tools: "tools", files: "photos", assets: "assets",
    hse: hseListScope === "hse_incident" || (showForm && hseSpecForm === "hse_incident") ? "hse-incident" : "hse",
    daily: !dayLogFocus ? "day-log" : dailyWorkView === "works_completed" ? "works-completed" : dailyWorkView === "delays" ? "delays" : "works-ongoing",
    registers: plainRegisterKeys[registerLogType] ?? "registers",
  };
  const dayLogButton = tab === "registers" && (registerForm.type === "works_ongoing" || registerForm.type === "works_completed") && !editingRegisterId ? <button className="ui-button ui-button--quiet ui-button--md workspace-day-log" type="button" onClick={() => { openDailyWork(registerForm.type === "works_completed" ? "works_completed" : "works_ongoing"); switchTab("daily"); setShowForm(true); }}>
                <FileText size={15} aria-hidden="true" /> <span className="workspace-day-log-label">{text("Day log for the whole day", "Daglog voor de hele dag")}</span>
              </button>
    : tab === "daily" && dailyWorkView !== "delays" ? <button className="ui-button ui-button--quiet ui-button--md workspace-day-log" type="button" onClick={() => openTask("registers", true, { registerType: dailyWorkView === "works_completed" ? "works_completed" : "works_ongoing" })}>
                <Plus size={15} aria-hidden="true" /> <span className="workspace-day-log-code" aria-hidden="true">{dailyWorkView === "works_completed" ? "WC" : "WO"}</span><span className="workspace-day-log-label">{dailyWorkView === "works_completed" ? text("Add a completed-activity record (WC)", "Afgeronde activiteit vastleggen (WC)") : text("Add an activity record (WO)", "Activiteit vastleggen (WO)")}</span>
              </button> : null;
  const openLogButton = activeFormLog ? <button className="ui-button ui-button--quiet ui-button--md workspace-open-log" type="button" onClick={openFormLog}><ScrollText size={15} aria-hidden="true" /> <span className="workspace-open-log-label">{text("Open log", "Open logboek")}</span></button> : null;
  const startNewRecord = () => { if (editingFindingId || editingHseId || editingRegisterId) leaveEditing(tab); setShowForm(true); };
  const startButton = canCreateRecord && !showForm && !activeInspection
    ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={startNewRecord}><Plus size={15} aria-hidden="true" /> {text("New record", "Nieuwe registratie")}</button> : null;
  // The photo row of a register sheet (Photos / documents, Evidence, Attachments).
  const registerSheetPhotos = (
    <>
      <AttachmentButtons
        cameraAccept={photoAccept}
        fileAccept={photoAccept}
        hint={registerPhotos.length ? text(`${registerPhotos.length} photos ready`, `${registerPhotos.length} foto’s klaar`) : photoCaptureHint}
        onFiles={(files) => addPhotosToStack(files, setRegisterPhotos, setRegisterPhotoError)}
      />
      <PhotoEvidenceList
        photos={registerPhotos}
        setPhotos={setRegisterPhotos}
        markupContext={{ ...markupOptions, defaultBuildingId: registerBuildingId }}
      />
      {registerPhotoError ? <p className="field-error" role="alert">{registerPhotoError}</p> : null}
    </>
  );

  // "Sign, submit & notify": the submit button opens the signing popup while the record is unsigned.
  const findingSigning = useSignedSubmit({
    value: signatureFromDetails(findingForm.signedBy, findingForm.signedAt, findingForm.signatureImage),
    onChange: (signature) => setFindingForm((current) => ({ ...current, signedBy: signature?.name ?? "", signedAt: signature?.signedAt ?? "", signatureImage: signature?.image ?? "" })),
    submit: () => void addFinding(),
    title: findingScope === "ncr" ? text("Sign and issue this NCR", "Onderteken en geef deze NCR uit") : text("Sign and report this issue", "Onderteken en meld dit issue"),
    declaration: findingScope === "ncr"
      ? text("By signing you issue this non-conformance report to the contractor named in the form.", "Met je handtekening geef je dit non-conformance report uit aan de aannemer in het formulier.")
      : text("By signing you report this issue under your own name.", "Met je handtekening meld je dit issue onder je eigen naam."),
    nameSuggestion: currentUserName,
    nameOptions: documentIssuerOptions,
  });
  const hseSigning = useSignedSubmit({
    value: hseSignature,
    onChange: setHseSignature,
    submit: () => void addHse(),
    title: text("Sign and submit this HSE record", "Onderteken en dien deze HSE-registratie in"),
    declaration: text("I confirm this HSE record is complete and accurate.", "Ik bevestig dat deze HSE-registratie volledig en juist is."),
    nameSuggestion: currentUserName,
    lockName: true,
    locked: Boolean(data.hseEvents.find((item) => item.id === editingHseId)?.signature_image),
  });
  // Developer package v5 (Word 6.1): completing an inspection opens the signing popup; the checklist cannot be completed unsigned.
  const inspectionSigning = useSignedSubmit({
    value: inspectionSignature,
    onChange: setInspectionSignature,
    submit: () => void submitInspection(),
    title: text("Sign and complete this inspection", "Onderteken en rond deze inspectie af"),
    declaration: text("By signing you confirm that you checked every point of this checklist yourself.", "Met je handtekening bevestig je dat je elk punt van deze checklist zelf hebt gecontroleerd."),
    nameSuggestion: currentUserName,
    lockName: true,
    locked: Boolean(activeInspection?.signature_image),
    required: true,
  });
  const registerSigning = useSignedSubmit({
    value: controlledRegister ? signatureFromDetails(registerForm.signedBy, registerForm.signedAt, registerForm.signatureImage) : registerSignature,
    onChange: (signature) => {
      if (!controlledRegister) { setRegisterSignature(signature); return; }
      setRegisterForm((current) => ({ ...current, signedBy: signature?.name ?? "", signedAt: signature?.signedAt ?? "", signatureImage: signature?.image ?? "" }));
      if (registerForm.type === "change_order") {
        setChangeOrder((current) => ({ ...current, supervisionSignedBy: signature?.name ?? "", supervisionSignedAt: signature?.signedAt ?? "", supervisionSignatureImage: signature?.image ?? "", supervisionName: signature?.name || "" }));
      }
    },
    submit: () => void addRegisterEntry(),
    title: registerForm.type === "change_order" ? text("Sign and issue this change order", "Onderteken en geef deze wijzigingsopdracht uit") : text("Sign and submit", "Onderteken en dien in"),
    declaration: registerForm.type === "change_order"
      ? text("By signing you issue and approve this change order on behalf of supervision.", "Met je handtekening geef je deze wijzigingsopdracht uit en keur je die goed namens de supervisie.")
      : text("By signing you confirm this record under your own name.", "Met je handtekening bevestig je deze registratie onder je eigen naam."),
    nameSuggestion: submittedRegister ? registerForm.issuerName.trim() : currentUserName,
    lockName: !submittedRegister,
    locked: Boolean(editingDocument?.signature_image || editingDocument?.details?.signature_image),
    enabled: !agreementRegister && !(submittedRegister && !registerForm.issuerName.trim()),
  });
  /** The signatures of a register form. On an Excel sheet form they stand in its last card, "Sign-off / review workflow"
      (mockups 01-15); on the other register forms they close the form. */
  const registerSignoffNode = (): ReactNode => 
              (sheetRegister && agreementRegister ? (
                // Mockup 15 and Sign-off Workflow AGREEMENT-ACK-SUPERVISION ("Recording Supervision user + acknowledging
                // parties"): the recording supervisor signs; the contractor and the client representative acknowledge, on this
                // tablet or in their own app. The acknowledgements never block saving.
                <RecordSignatures>
                  <RecordSignatureField
                    value={registerSignature}
                    onChange={setRegisterSignature}
                    nameSuggestion={currentUserName}
                    role={text("Recording supervisor", "Vastleggende supervisor")}
                    declaration={text("I confirm the information in this record is correct and complete.", "Ik bevestig dat de gegevens in deze registratie juist en volledig zijn.")}
                  />
                  <ContractorSignatureField
                    idPrefix="agreement"
                    // Mockup 15 heads the contractor's card with the company.
                    title={parties.find((party) => ["contractor", "subcontractor"].includes(party.type))?.name}
                    value={registerContractorSignature}
                    partyNames={parties.filter((party) => !["client", "supervisor"].includes(party.type)).map((party) => party.name)}
                    locked={Boolean(editingDocument?.details?.contractor_signature_image)}
                    declaration={text("By signing, the contractor acknowledges this agreement as it is written above.", "Met deze handtekening erkent de aannemer deze afspraak zoals die hierboven staat.")}
                    onChange={setRegisterContractorSignature}
                    sendToApp={{ checked: registerSendToApp.contractor, onChange: (checked) => setRegisterSendToApp((current) => ({ ...current, contractor: checked })) }}
                  />
                  <ContractorSignatureField
                    idPrefix="agreement"
                    party="client"
                    value={registerClientSignature}
                    partyNames={parties.filter((party) => party.type === "client").map((party) => party.name)}
                    locked={Boolean(editingDocument?.details?.client_signature_image)}
                    onChange={setRegisterClientSignature}
                    sendToApp={{ checked: registerSendToApp.client, onChange: (checked) => setRegisterSendToApp((current) => ({ ...current, client: checked })) }}
                  />
                </RecordSignatures>
              ) : changeOrderRegister && !sheetRegister ? (
                <div className="record-form-sections change-order-sections">
                    <RecordFormSection
                      number={5}
                      title={text("Acknowledgement & agreement", "Erkenning & akkoord")}
                    >
                      <div className="form-grid-2">
                        <label className="form-field"><span>{text("Contractor representative", "Vertegenwoordiger aannemer")}</span><input style={inputWithMicStyle} list="change-order-contractors" value={changeOrder.contractorRepresentative} onChange={(event) => setChangeOrder({ ...changeOrder, contractorRepresentative: event.target.value })} placeholder={text("Enter name", "Voer naam in")} /><DictateButton style={micInputStyle} onText={(transcript) => setChangeOrder((current) => ({ ...current, contractorRepresentative: appendDictation(current.contractorRepresentative, transcript) }))} /><datalist id="change-order-contractors">{parties.map((party) => <option value={party.name} key={party.id} />)}</datalist></label>
                        <label className="form-field"><span>{text("Position", "Functie")}</span><input style={inputWithMicStyle} value={changeOrder.contractorPosition} onChange={(event) => setChangeOrder({ ...changeOrder, contractorPosition: event.target.value })} placeholder={text("Enter position", "Voer functie in")} /><DictateButton style={micInputStyle} onText={(transcript) => setChangeOrder((current) => ({ ...current, contractorPosition: appendDictation(current.contractorPosition, transcript) }))} /></label>
                      </div>
                      <SignatureField
                        label={text("Signature · contractor representative", "Handtekening · vertegenwoordiger aannemer")}
                        declaration={text(
                          "By signing you acknowledge this change and agree to proceed according to its impact on time, if any.",
                          "Met je handtekening erken je deze wijziging en ga je akkoord met de uitvoering volgens het effect op de tijd, indien van toepassing.",
                        )}
                        hint={text("Signature, name and date are stored with the change order.", "Handtekening, naam en datum worden bij de wijzigingsopdracht bewaard.")}
                        nameSuggestion={changeOrder.contractorRepresentative}
                        value={signatureFromDetails(changeOrder.contractorSignedBy, changeOrder.contractorSignedAt, changeOrder.contractorSignatureImage)}
                        onChange={(signature) => setChangeOrder({
                          ...changeOrder,
                          contractorSignedBy: signature?.name ?? "",
                          contractorSignedAt: signature?.signedAt ?? "",
                          contractorSignatureImage: signature?.image ?? "",
                          contractorRepresentative: signature?.name || changeOrder.contractorRepresentative,
                        })}
                      />
                      <label className="form-field"><span>{text("Contractor remarks (optional)", "Opmerkingen aannemer (optioneel)")}</span><textarea rows={2} maxLength={500} value={changeOrder.contractorRemarks} onChange={(event) => setChangeOrder({ ...changeOrder, contractorRemarks: event.target.value })} placeholder={text("Enter remarks (if any).", "Voer eventuele opmerkingen in.")} /><DictateButton onText={(transcript) => setChangeOrder((current) => ({ ...current, contractorRemarks: appendDictation(current.contractorRemarks, transcript) }))} /></label>
                    </RecordFormSection>

                    <RecordFormSection
                      number={6}
                      title={text("Approval · supervision", "Goedkeuring · supervisie")}
                    >
                      {/* The supervision approval is the issuer's signature on a change order: one signature,
                          under the account's own name, not a second one asked at the bottom of the form. */}
                      <SignatureField
                        label={text("Signature · supervision (issuer)", "Handtekening · supervisie (uitgever)")}
                        declaration={text(
                          "By signing you issue and approve this change order on behalf of supervision.",
                          "Met je handtekening geef je deze wijzigingsopdracht uit en keur je die goed namens de supervisie.",
                        )}
                        hint={text("Signed under your own name; it cannot be changed afterwards.", "Ondertekend onder je eigen naam; daarna niet meer te wijzigen.")}
                        nameSuggestion={currentUserName}
                        lockName
                        locked={Boolean(editingDocument?.signature_image || editingDocument?.details?.signature_image)}
                        value={signatureFromDetails(changeOrder.supervisionSignedBy, changeOrder.supervisionSignedAt, changeOrder.supervisionSignatureImage)}
                        onChange={(signature) => {
                          setChangeOrder({
                            ...changeOrder,
                            supervisionSignedBy: signature?.name ?? "",
                            supervisionSignedAt: signature?.signedAt ?? "",
                            supervisionSignatureImage: signature?.image ?? "",
                            supervisionName: signature?.name || "",
                          });
                          setRegisterForm((current) => ({ ...current, signedBy: signature?.name ?? "", signedAt: signature?.signedAt ?? "", signatureImage: signature?.image ?? "" }));
                        }}
                      />
                    </RecordFormSection>
                </div>
              ) : controlledRegister ? (
                <RecordSignatures>
                {/* The document is signed here, with a written signature, at the moment it
                    is drawn up or the moment the received form is recorded. */}
                  <SignatureField
                  label={submittedRegister
                    ? text("Signature on the submitted form", "Handtekening op het ingediende formulier")
                    // Mockups 10 and 11 name the signer by role: the issuing supervisor, the originator of a change.
                    : registerForm.type === "technical_instruction" ? text("Issuing supervisor", "Uitgevende supervisor")
                    : registerForm.type === "change_order" ? text("Originator", "Initiatiefnemer")
                    : text("Sign as the author of this document", "Ondertekenen als opsteller van dit document")}
                  party={submittedRegister ? undefined : { label: text("Supervision", "Supervisie"), tone: "supervision" }}
                  declaration={submittedRegister
                    ? text("Record the signature on the received form. CODECO signs in the formal response.", "Leg de handtekening op het ontvangen formulier vast. CODECO tekent bij de formele reactie.")
                    : text("By signing you issue this document under your own name.", "Met je handtekening geef je dit document onder je eigen naam uit.")}
                  hint={text("Signature, name and time are stored with the document.", "Handtekening, naam en tijdstip worden bij het document bewaard.")}
                  nameSuggestion={submittedRegister ? registerForm.issuerName.trim() : currentUserName}
                  nameOptions={[]}
                  lockName={!submittedRegister}
                  locked={Boolean(editingDocument?.signature_image || editingDocument?.details?.signature_image)}
                  disabled={submittedRegister && !registerForm.issuerName.trim()}
                  disabledHint={text("Fill in who submitted the form first.", "Vul eerst in wie het formulier heeft ingediend.")}
                  value={signatureFromDetails(registerForm.signedBy, registerForm.signedAt, registerForm.signatureImage)}
                  onChange={(signature) => setRegisterForm({
                    ...registerForm,
                    signedBy: signature?.name ?? "",
                    signedAt: signature?.signedAt ?? "",
                    signatureImage: signature?.image ?? "",
                  })}
                />
                {submittedRegister ? <p className="form-helper">{text("Drawn up and signed by the submitting party. CODECO signs in the formal response below.", "Opgesteld en ondertekend door de indienende partij. CODECO tekent bij de formele reactie hieronder.")}</p> : null}
                  {changeOrderRegister && !submittedRegister ? (
                    // Mockup 11: the Project Manager approves after the notification, in the approval action (V5-07).
                    <SignatureField
                      label={text("PM approval", "Goedkeuring PM")}
                      party={{ label: text("Project Manager", "Projectmanager"), tone: "supervision" }}
                      badge={text("Pending", "Wacht")}
                      padLabel={text("Signs after notification", "Tekent na de melding")}
                      declaration={text("The Project Manager approves or rejects this change.", "De projectmanager keurt deze wijziging goed of af.")}
                      disabled
                      disabledHint={text("Signs after notification · approves or rejects · status: Pending PM Approval", "Tekent na de melding · keurt goed of af · status: Wacht op goedkeuring PM")}
                      value={null}
                      onChange={() => undefined}
                    />
                  ) : null}
                  {registerContractorSignatureApplies ? (
                    <ContractorSignatureField
                      idPrefix="register"
                      party={registerForm.type === "delivery" ? "supplier" : "contractor"}
                      title={registerForm.type === "delay_report" ? text("Responsible party response", "Reactie verantwoordelijke partij") : registerForm.type === "technical_instruction" ? text("Contractor receipt", "Ontvangst aannemer") : undefined}
                      note={registerForm.type === "technical_instruction" ? text("Required · receipt only, not commercial acceptance", "Verplicht · alleen ontvangst, geen commerciële acceptatie") : registerForm.type === "delivery" ? text("Optional · or attach signed delivery note", "Optioneel · of voeg de getekende pakbon toe") : registerForm.type === "delay_report" ? text("Optional · separate response", "Optioneel · aparte reactie") : undefined}
                      value={registerContractorSignature}
                      partyNames={parties.map((party) => party.name)}
                      locked={Boolean(editingDocument?.details?.contractor_signature_image)}
                      onChange={setRegisterContractorSignature}
                      sendToApp={{ checked: registerSendToApp.contractor, onChange: (checked) => setRegisterSendToApp((current) => ({ ...current, contractor: checked })) }}
                    />
                  ) : null}
                </RecordSignatures>
              ) : !agreementRegister ? (
                <RecordSignatures>
                  <RecordSignatureField
                    value={registerSignature}
                    onChange={setRegisterSignature}
                    nameSuggestion={currentUserName}
                    role={({
                      works_ongoing: text("Reporting supervisor", "Rapporterende supervisor"),
                      works_completed: text("Recording supervisor", "Vastleggende supervisor"),
                      delivery: text("Receiving supervisor", "Ontvangende supervisor"),
                      delay_report: text("Reporting supervisor", "Rapporterende supervisor"),
                      lessons_learned: text("Author", "Opsteller"),
                    } as Record<string, string>)[registerForm.type]}
                    declaration={text(
                      "I confirm that this register entry reflects what was recorded on site.",
                      "Ik bevestig dat dit registeritem weergeeft wat op de bouwplaats is vastgelegd.",
                    )}
                  />
                  {registerContractorSignatureApplies ? (
                    <ContractorSignatureField
                      idPrefix="register"
                      party={registerForm.type === "delivery" ? "supplier" : "contractor"}
                      title={registerForm.type === "delay_report" ? text("Responsible party response", "Reactie verantwoordelijke partij") : registerForm.type === "technical_instruction" ? text("Contractor receipt", "Ontvangst aannemer") : undefined}
                      note={registerForm.type === "technical_instruction" ? text("Required · receipt only, not commercial acceptance", "Verplicht · alleen ontvangst, geen commerciële acceptatie") : registerForm.type === "delivery" ? text("Optional · or attach signed delivery note", "Optioneel · of voeg de getekende pakbon toe") : registerForm.type === "delay_report" ? text("Optional · separate response", "Optioneel · aparte reactie") : undefined}
                      value={registerContractorSignature}
                      partyNames={parties.map((party) => party.name)}
                      locked={Boolean(editingDocument?.details?.contractor_signature_image)}
                      onChange={setRegisterContractorSignature}
                      sendToApp={{ checked: registerSendToApp.contractor, onChange: (checked) => setRegisterSendToApp((current) => ({ ...current, contractor: checked })) }}
                    />
                  ) : null}
                </RecordSignatures>
              ) : null);

  return (
    <>
      {tab === "home" ? (
        <>
          <ProjectWorkspaceHome
            counts={{
              inspections: data.inspections.length,
              issues: data.findings.filter((finding) => finding.finding_type !== "ncr").length,
              ncr: data.findings.filter((finding) => finding.finding_type === "ncr").length,
              // HSE and HSE incident are two forms (Word 3): each tile counts its own records (OPUS-F09).
              hse: data.hseEvents.filter((event) => !isHseIncident(event)).length,
              hseIncidents: data.hseEvents.filter(isHseIncident).length,
              worksOngoing: data.registerEntries.filter((entry) => entry.register_type === "works_ongoing").length,
              worksCompleted: data.registerEntries.filter((entry) => entry.register_type === "works_completed").length,
              workforceDays: workforceDays.length,
              // The tile opens the photo library, which lists photos and 360° images together.
              photos: data.visualCaptures.filter((capture) => capture.status === "active").length,
              deliveries: data.registerEntries.filter((entry) => entry.register_type === "delivery").length,
              agreements: data.registerEntries.filter((entry) => entry.register_type === "agreement").length,
              technicalInstructions: data.registerEntries.filter((entry) => entry.register_type === "technical_instruction").length,
              changeOrders: data.registerEntries.filter((entry) => entry.register_type === "change_order").length,
              lessons: data.registerEntries.filter((entry) => entry.register_type === "lessons_learned").length,
              delayReports: data.registerEntries.filter((entry) => entry.register_type === "delay_report").length,
              // What is late, counted the way the overview and the deadline page do.
              deadlines: [
                ...projectActions.map(workItemFromAction),
                ...data.findings.map(workItemFromFinding),
                ...data.registerEntries.filter(isWorklistRegister).map(workItemFromRegister),
              ].filter((item) => isOverdueItem(item)).length,
            }}
            modules={data.settings?.modules ?? {}}
            records={recordDirectory}
            buildings={buildings}
            initialSearch={workspaceSearch}
            keepSearch={keepWorkspaceSearch}
            openRecord={(recordTab, recordId, kind) => {
              if (recordTab === "daily") openDailyWork(kind === "delay" ? "delays" : "works_completed");
              openProjectArea(recordTab as Parameters<typeof openProjectArea>[0], recordId);
            }}
            openPhotoLibrary={() => { setPhotoFormOpen(true); switchTab("files"); }}
            openTask={openTask}
            openWorkforce={() => switchTab("workforce")}
            openFinding={openFinding}
            openDailyWork={(view) => { openDailyWork(view); switchTab("daily"); }}
            openActionCenter={openActionCenter}
            openRapidVerify={openRapidVerify}
          />
        </>
      ) : (
        <>
          <div className={`workspace-section-controls${(showForm || tab === "workforce") && tab !== "documents" ? " workspace-section-controls--form" : ""}`}>
            {/* Project Documents is a main menu (Word 2), not a Workspace form: it has no way "back" to the Workspace (OPUS-F13). */}
            {tab !== "documents" ? <button className="workspace-back-button" type="button" onClick={() => void leaveInspection().then((left) => { if (left) { setPhotoFormOpen(false); if (backToRecords) backToRecords(); else switchTab("home"); } })}><ArrowLeft size={17} aria-hidden="true" /> <span className="workspace-back-label">{backToRecords ? text("Records & Photos", "Registraties & foto's") : text("Workspace", "Werkruimte")}</span></button> : null}
            <div className="workspace-current-module" aria-live="polite">
              {/* The module's own title: a heading, so it is announced and navigable. */}
              <h1>{activeSectionLabel}</h1>
              <b>{activeSectionCount}</b>
            </div>
            <p className="workspace-module-line">{plainWord(moduleLines[tab], text)}</p>
            {/* Mockups 01-15: the record's state beside the title while a form is open (shown on a desktop, final-pass.css OPUS-D10).
                The day log shows its own state and the drawings are no form: "Draft" would be untrue there. */}
            {(showForm || tab === "workforce") && !["documents", "daily", "drawings", "assets", "tools"].includes(tab) ? <span className="workspace-form-state">{editingRegisterId || editingFindingId || editingHseId ? text("Editing", "Bewerken") : text("Draft", "Concept")}</span> : null}
            {/* The Works tiles open the workbook's activity record; the one-box day log the client used before stays
                one tap away, in the header beside "Open log" (OPUS-D01). Over a list both stand in "More actions". */}
            {/* The day log also records one activity at a time, as a numbered WO / WC record of its own that joins the same day report. */}
            {dayLogButton && !showForm ? <MoreActions>{dayLogButton}{openLogButton}</MoreActions> : <>{dayLogButton}{openLogButton}</>}
            {/* The "Switch module" dropdown used to sit here. The client wrote next to it: "ik
                begrijp dit niet, misschien kan het weg". Every module is one tap away on the
                workspace itself, so there is no second, hidden way in any more. */}
            {canCreateRecord && !activeInspection ? <button className={`ui-button ${showForm ? "ui-button--secondary" : "ui-button--primary"} ui-button--md workspace-module-create`} type="button" aria-expanded={showForm} title={showForm ? text("Hide the form", "Formulier verbergen") : undefined} onClick={() => {
              if (editingFindingId || editingHseId || editingRegisterId || !showForm) startNewRecord(); else setShowForm(false);
            }}><Plus size={15} aria-hidden="true" /> <span className="workspace-module-create-label">{text("New", "Nieuw")}</span></button> : null}
          </div>
        </>
      )}

      {/* The record opens over the list it was tapped in. As a panel at the top of the tab
          it was simply off-screen on a phone: tapping "View" looked like nothing at all. */}
      {tab !== "home" && viewedRecord ? (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && closeViewedRecord()}>
        <aside className="modal record-readonly-panel" role="dialog" aria-modal="true" aria-label={text("Record details", "Registratiedetails")}>
          <div>
            <span className="record-number">{viewedRecord.code}</span>
            <h2>{viewedRecord.title}</h2>
            {viewedRecord.description ? <p>{viewedRecord.description}</p> : null}
            <small>{viewedRecord.meta}</small>
          </div>
          <span className={`task-status ui-status-badge ${statusBadgeClass(viewedRow?.status)}`}>{viewedRow ? statusText(viewedRow.status, text) : viewedRecord.status}</span>
          {(() => {
            // The specification's own fields of this record, and its sign-off history.
            const signoff = viewedRecordSignoff(viewedRecord);
            if (!signoff) return null;
            const facts = specFacts(signoff.form, signoff.values, language, { includeSensitive: permissions.can("hse.manage"), translate: (value) => specLabel(value, language) });
            return (
              <>
                <SpecLinkChips links={specLinks(signoff.form, signoff.values, language)} text={text} />
                {signoff.kind === "inspection" && permissions.can("inspections.manage") ? <InspectionSpecEditor key={viewedRecord.id} client={client} inspectionId={viewedRecord.id} completed={["passed", "failed"].includes(data.inspections.find((item) => item.id === viewedRecord.id)?.status ?? "")} values={signoff.values} busy={busy} run={run} /> : null}
                {facts.length ? (
                  <dl className="record-spec-facts">
                    {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                  </dl>
                ) : null}
                {signoff.profile ? (
                  <SignoffPanel
                    client={client}
                    projectId={projectId}
                    recordKind={signoff.kind}
                    recordId={viewedRecord.id}
                    profile={signoff.profile}
                    text={text}
                    language={language}
                    canReview={permissions.can("findings.verify") || permissions.can("reports.review") || (signoff.kind === "hse_event" && permissions.can("hse.manage")) || (signoff.kind === "inspection" && permissions.can("inspections.manage"))}
                    partyNames={parties.map((party) => party.name)}
                    // Change Order row 20: the approved amount and days default to the requested cost and time impact.
                    outcomeDefaults={signoff.form === "change_order" ? { approved_amount: String(signoff.values.cost_impact ?? ""), approved_days: String(signoff.values.time_impact ?? "") } : {}}
                    onChanged={() => void refresh()}
                  />
                ) : null}
              </>
            );
          })()}
          {/* The photos of the record, the same strip an issue shows in its list. */}
          {viewedRecord.kind !== "daily_work" ? <RecordPhotoStrip data={data} client={client} kind={viewedRecord.kind === "register_entry" ? "register" : viewedRecord.kind} recordId={viewedRecord.id} buildings={buildings} projectId={projectId} busy={busy} run={run} openPhotoMarking={(fileId) => { closeViewedRecord(); setVisualFileId(fileId); switchTab("visual"); }} /> : null}
          {/* Assign to a contractor or route to the client; the record itself stays here. */}
          {viewedRecord.kind !== "daily_work" ? (
            <PortalSharePanel
              client={client}
              projectId={projectId}
              recordType={viewedRecord.kind}
              recordId={viewedRecord.id}
              recordTitle={viewedRecord.title}
              parties={parties}
              approvedChange={approvedChangeOf(data, viewedRecord)}
              createAction={createShareAction}
            />
          ) : null}
          {viewedRecord.kind !== "daily_work" ? <RecordVerifications client={client} projectId={projectId} recordType={viewedRecord.kind} recordId={viewedRecord.id} /> : null}
          <div className="record-readonly-actions">
            {(viewedRecord.kind === "daily_work" ? permissions.can("records.edit") : viewedRow && mayEdit(viewedRecord.kind, viewedRow.status)) ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => {
              if (viewedRecord.kind === "inspection") {
                const record = data.inspections.find((item) => item.id === viewedRecord.id);
                if (record) { closeViewedRecord(); void resumeInspection(record); }
              } else if (viewedRecord.kind === "finding") {
                const record = data.findings.find((item) => item.id === viewedRecord.id);
                if (record) { closeViewedRecord(); editFinding(record); }
              } else if (viewedRecord.kind === "hse") {
                const record = data.hseEvents.find((item) => item.id === viewedRecord.id);
                if (record) { closeViewedRecord(); editHse(record); }
              } else if (viewedRecord.kind === "daily_work") {
                // A day has one closeout: editing it is the day log of that day, already open
                // above the list with what was saved.
                closeViewedRecord();
                setShowForm(true);
              } else {
                const record = data.registerEntries.find((item) => item.id === viewedRecord.id);
                if (record) editRegister(record);
              }
            }}><Pencil size={14} /> {text("Edit in form", "Bewerken in formulier")}</button> : null}
            {viewedRow && viewedRecord.kind !== "daily_work" && mayWithdraw(viewedRecord.kind, viewedRow.status, viewedRow.assigned_user_id) ? <MoreActions><button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => withdrawRecord(viewedRecord)}><Ban size={15} aria-hidden="true" /> {text("Withdraw", "Intrekken")}</button></MoreActions> : null}
            <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => closeViewedRecord()}><X size={14} /> {text("Close", "Sluiten")}</button>
          </div>
        </aside>
        </div>
      ) : null}

      {tab === "inspections" ? (
        <section className="operation-panel">
          {activeInspection && activeTemplate ? (
            <RecordFormShell code={activeInspection.inspection_number} title={activeInspection.title} icon={formIcons.inspection} status={activeInspectionStatus} busy={busy} className="wide sectioned-record-form inspection-form">
              <DraftNotice status={checklistAutosave.status} savedAt={checklistAutosave.savedAt} onDiscard={() => { checklistAutosave.discard(); void resumeInspection(activeInspection); }} />
              <FormAutoBar items={autoBarItems({
                idLabel: text("Inspection ID", "Inspectie-ID"),
                idValue: activeInspection.inspection_number,
                dateLabel: text("Inspection date/time", "Inspectiedatum/-tijd"),
                dateValue: activeInspection.started_at ? formatDate(activeInspection.started_at, locale) : `${issueDateLabel} · ${issueTime}`,
                byLabel: text("Inspected by", "Geïnspecteerd door"),
                byValue: activeInspection.executed_by && activeInspection.executed_by !== currentUserId ? executorName(activeInspection.executed_by) : currentUserName,
                statusValue: activeInspectionStatus,
                text,
              })} />
              {/* Mockup 09: one page of numbered cards, Inspection, Location, Checklist, Result and Sign-off. */}
              <section className="record-section spec-section sheet-form inspection-sheet" aria-label={text("Form", "Formulier")}>
                <div className="sheet-title-row" data-sheet-title>
                  <label className="form-field sheet-slot">
                    <span className="sheet-slot-label">{text("Title", "Titel")} <em className="record-section-required">*</em></span>
                    <input value={inspectionTitle} maxLength={120} onChange={(event) => setInspectionTitle(event.target.value)} placeholder={activeInspection.title} />
                  </label>
                </div>
                <SheetCard number={1} title={text("Inspection", "Inspectie")} hint={text("What is inspected?", "Wat wordt er gekeurd?")}>
                  <SpecFields form="inspection" values={inspectionSpecValues} onChange={setInspectionSpec} text={text} language={language} grid={inspectionClassificationGrid} />
                </SheetCard>
                <SheetCard number={2} title={text("Location", "Locatie")} hint={text("Pick the drawing and tap the spot", "Kies de tekening en tik de plek aan")}>
                  {/* Mockup 09: the shared Location block, also while the checklist is filled in; the exact location ends it. */}
                  <LocationDrawingSinkContext.Provider value={(reference, revisionRef) => setInspectionSpec((current) => String(current.drawing_reference ?? "").trim() ? current : { ...current, drawing_reference: reference, drawing_reference_ref: revisionRef })}>
                  <LocationDetailContext.Provider value={<SpecFields form="inspection" values={inspectionSpecValues} onChange={setInspectionSpec} text={text} language={language} only={["exact_location"]} />}>
                  <LocationBlock id="active-inspection" client={client} files={data.files} buildings={buildings} buildingId={inspectionBuildingId}
                    value={inspectionDrawing} onChange={setInspectionDrawing} onPlace={({ buildingId: drawingBuilding, levelNodeId }) => {
                      if (drawingBuilding && buildings.some((building) => building.id === drawingBuilding)) { setInspectionBuildingIds([drawingBuilding]); setInspectionBuildingId(drawingBuilding); }
                      setInspectionLocationNodeId(levelNodeId);
                    }}>
                  <div className="sheet-card-grid">
                    <div className="sheet-cell" style={{ "--span": 6 } as CSSProperties}>
                      <RecordBuildingsField
                        id="active-inspection-buildings"
                        buildings={buildings}
                        value={inspectionBuildingIds}
                        onChange={(next) => { setInspectionBuildingIds(next); setInspectionBuildingId(next[0] ?? inspectionBuildingId); setInspectionLocationNodeId(""); }}
                      />
                    </div>
                    <div className="sheet-cell" style={{ "--span": 6 } as CSSProperties}>
                      <LocationPicker id="active-inspection-location" nodes={data.locationNodes} buildingId={inspectionBuildingId} value={inspectionLocationNodeId} onChange={setInspectionLocationNodeId} requiredDepth={requiredLocationDepth} />
                    </div>
                  </div>
                  </LocationBlock>
                  </LocationDetailContext.Provider>
                  </LocationDrawingSinkContext.Provider>
                </SheetCard>
                <SheetCard number={3} title={text("Checklist", "Checklist")} hint={text("Answer every point · a comment on Fail", "Beantwoord elk punt · een opmerking bij Niet akkoord")}>
                  <p className="inspection-checklist-name"><strong>{activeTemplate.code ? `${activeTemplate.code} · ` : ""}{activeTemplate.name}</strong> <span>{text(`Rev ${activeTemplate.version_number}`, `Rev ${activeTemplate.version_number}`)}</span> <span className="form-auto-tag">{text("Auto", "Auto")}</span></p>
                  {/* Mockup 09: one tap for every open point, and filters for long checklists. */}
                  <div className="checklist-toolbar" role="toolbar" aria-label={text("Checklist tools", "Checklisthulpmiddelen")}>
                    <span className="checklist-tally">
                      {text(`${activeTemplate.items.filter((item) => ["yes", "pass"].includes(inspectionAnswers[item.id]?.result ?? "")).length} Pass`, `${activeTemplate.items.filter((item) => ["yes", "pass"].includes(inspectionAnswers[item.id]?.result ?? "")).length} akkoord`)}
                      {" · "}{text(`${checklistFailCount} Fail`, `${checklistFailCount} niet akkoord`)}
                      {" · "}{text(`${activeTemplate.items.filter((item) => inspectionAnswers[item.id]?.result === "na").length} N/A`, `${activeTemplate.items.filter((item) => inspectionAnswers[item.id]?.result === "na").length} n.v.t.`)}
                    </span>
                    <button type="button" className="ui-button ui-button--secondary ui-button--md" disabled={!inspectionOpen(activeInspection) || answeredChecklistItems === activeTemplate.items.length} onClick={() => approveChecklistSection(activeTemplate.items)}>
                      <CheckCircle2 size={14} /> {text("Set all open to Pass", "Alle open punten akkoord")}
                    </button>
                    <button type="button" className="ui-button ui-button--quiet ui-button--md" aria-pressed={checklistView === "open"} onClick={() => setChecklistView(checklistView === "open" ? "all" : "open")}><Filter size={15} aria-hidden="true" /> {text("Show open only", "Alleen open")}</button>
                    <button type="button" className="ui-button ui-button--quiet ui-button--md" aria-pressed={checklistView === "fails"} onClick={() => setChecklistView(checklistView === "fails" ? "all" : "fails")}><Filter size={15} aria-hidden="true" /> {text("Show fails only", "Alleen niet akkoord")}</button>
                    <button type="button" className="ui-button ui-button--quiet ui-button--md" aria-pressed={checklistCollapsed} onClick={() => setChecklistCollapsed(!checklistCollapsed)}><ChevronsUpDown size={15} aria-hidden="true" /> {checklistCollapsed ? text("Expand groups", "Groepen openen") : text("Collapse groups", "Groepen inklappen")}</button>
                  </div>
                  <div className="checklist-progress" aria-label={text("Checklist progress", "Checklistvoortgang")}>
                    <span><b>{answeredChecklistItems}</b> / {activeTemplate.items.length} {text("answered", "beantwoord")}{checklistFailCount ? <> · <em className="checklist-fail-count">{checklistFailCount} {text("Fail", "Niet akkoord")}</em></> : null}</span>
                    <span className="checklist-progress-track"><i style={{ width: `${activeTemplate.items.length ? Math.round((answeredChecklistItems / activeTemplate.items.length) * 100) : 0}%` }} /></span>
                  </div>
                  <div className="checklist-run">
                    {checklistSections.map(({ section, items }) => (
                      <section className="checklist-section" key={section}>
                        <header>
                          <span><strong>{checklistText(section, language)}</strong><small>{items.filter((item) => checklistItemAnswered(item, inspectionAnswers[item.id])).length} / {items.length}</small></span>
                          {inspectionOpen(activeInspection) && items.every((item) => item.response_type === "yes_no_na" || item.response_type === "pass_fail_na") && items.some((item) => !checklistItemAnswered(item, inspectionAnswers[item.id])) ? <button type="button" onClick={() => approveChecklistSection(items)}><CheckCircle2 size={14} /> {text("Approve section", "Sectie akkoord")}</button> : null}
                        </header>
                        {checklistCollapsed ? null : items.filter((item) => checklistView === "all"
                          || (checklistView === "open" && !checklistItemAnswered(item, inspectionAnswers[item.id]))
                          || (checklistView === "fails" && ["no", "fail"].includes(inspectionAnswers[item.id]?.result ?? ""))).map((item) => {
                          const current = inspectionAnswers[item.id] ?? { result: "", notes: "" };
                          const automaticWeather = isAutomaticWeatherItem(item);
                          const failed = current.result === "no" || current.result === "fail";
                          return (
                            <fieldset className={`checklist-question${automaticWeather ? " automatic" : ""}${failed ? " failed" : ""}`} disabled={!inspectionOpen(activeInspection)} key={item.id}>
                              <legend>{checklistText(item.prompt, language)}{item.required ? " *" : ""}</legend>
                              {automaticWeather ? <span className="checklist-auto-chip"><CloudSun size={13} /> {text("Weather prefilled · confirm", "Weer vooraf ingevuld · bevestig")}</span> : null}
                              {checklistGuidance(item) ? <small>{checklistText(checklistGuidance(item) ?? "", language)}</small> : null}
                              {item.response_type === "number" ? (
                                <label className="checklist-value-input"><input type="number" value={current.numericValue ?? ""} min={item.minimum_value ?? undefined} max={item.maximum_value ?? undefined} onChange={(event) => setInspectionAnswers((answers) => ({ ...answers, [item.id]: { ...current, result: event.target.value ? "value" : "", numericValue: event.target.value ? Number(event.target.value) : undefined } }))} />{item.unit ? <em>{item.unit}</em> : null}</label>
                              ) : item.response_type === "text" ? (
                                <input value={current.textValue ?? ""} onChange={(event) => setInspectionAnswers((answers) => ({ ...answers, [item.id]: { ...current, result: event.target.value.trim() ? "text" : "", textValue: event.target.value } }))} placeholder={text("Enter the required value", "Vul de vereiste waarde in")} />
                              ) : (
                                <div className="answer-options">
                                  {(item.response_type === "yes_no_na" ? [["yes", text("Yes", "Ja")], ["no", text("No", "Nee")], ["na", text("N/A", "N.v.t.")]] : [["pass", text("Pass", "Akkoord")], ["fail", text("Fail", "Niet akkoord")], ["na", text("N/A", "N.v.t.")]]).map(([value, label]) => (
                                    <label key={value}><input type="radio" name={item.id} value={value} checked={current.result === value} onChange={() => setInspectionAnswers((answers) => ({ ...answers, [item.id]: { ...current, result: value } }))} /> {label}</label>
                                  ))}
                                </div>
                              )}
                              {failed || current.notes ? <input className="checklist-remark" value={current.notes} onChange={(event) => setInspectionAnswers((answers) => ({ ...answers, [item.id]: { ...current, notes: event.target.value } }))} placeholder={text("Comment: what is wrong?", "Opmerking: wat is er mis?")} /> : null}
                            </fieldset>
                          );
                        })}
                      </section>
                    ))}
                  </div>
                </SheetCard>
                <SheetCard number={4} title={text("Result", "Resultaat")} hint={text("Outcome of the inspection", "Uitkomst van de inspectie")}>
                  <SpecFields form="inspection" values={inspectionSpecValues} onChange={setInspectionSpec} text={text} language={language} grid={inspectionResultGrid} />
                  {inspectionNeedsFindings ? (
                    <div className="inspection-findings" role="group" aria-label={text("Findings", "Bevindingen")}>
                      <p className="inspection-findings-note">{text("Shown when the result is not a pass", "Zichtbaar als het resultaat geen akkoord is")}</p>
                      <SpecFields form="inspection" values={inspectionSpecValues} onChange={setInspectionSpec} text={text} language={language} grid={inspectionFindingsGrid} />
                      {/* "Optie om NCR te kiezen vanuit hier" — a failed point can become the
                          formal report straight away, with the checklist as its reference. */}
                      <button className="ui-button ui-button--secondary ui-button--md inspection-ncr-button" type="button" onClick={() => raiseNcrFromInspection(activeInspection)}>
                        <ShieldAlert size={15} /> {text("Raise an NCR from this checklist", "NCR opstellen vanuit deze checklist")}
                      </button>
                    </div>
                  ) : (
                    <button className="ui-button ui-button--quiet ui-button--md inspection-ncr-button" type="button" onClick={() => raiseNcrFromInspection(activeInspection)}>
                      <ShieldAlert size={15} /> {text("Raise an NCR from this checklist", "NCR opstellen vanuit deze checklist")}
                    </button>
                  )}
                  <div className="inspection-photos">
                    <span className="sheet-slot-label">{text("Photo evidence", "Fotobewijs")}</span>
                    <label className="finding-photo-capture inspection-photo-capture">
                      <Camera size={22} />
                      <span><strong>{inspectionPhotos.length ? text(`${inspectionPhotos.length} photos ready`, `${inspectionPhotos.length} foto’s klaar`) : text("Take or choose a photo", "Maak of kies een foto")}</strong><small>{photoCaptureHint}</small></span>
                      <input type="file" accept={photoAccept} capture="environment" onChange={(event) => { addPhotosToStack(event.currentTarget.files, setInspectionPhotos, setInspectionPhotoError); event.currentTarget.value = ""; }} />
                    </label>
                    <PhotoEvidenceList
                      photos={inspectionPhotos}
                      setPhotos={setInspectionPhotos}
                      markupContext={{ ...markupOptions, defaultBuildingId: activeInspection.building_id }}
                    />
                    {inspectionPhotoError ? <p className="field-error" role="alert">{inspectionPhotoError}</p> : null}
                  </div>
                </SheetCard>
                <SheetCard number={5} title={text("Sign-off / review workflow", "Ondertekening / beoordelingsproces")} hint={<>INSPECTION-WITNESS-SUPERVISION · {text("Workflow status", "Workflowstatus")}: <strong>{activeInspectionStatus}</strong> · AUTO</>}>
                  <p className="sheet-workflow">
                    <span><span className="sheet-role sheet-role--supervision">{text("Supervision", "Supervisie")}</span> {text("records & signs result", "legt het resultaat vast en tekent")}<span aria-hidden="true"> →</span></span>
                    <span><span className="sheet-role sheet-role--other">{text("Contractor", "Aannemer")}</span> {text("acknowledges attendance / reacts", "bevestigt aanwezigheid / reageert")}<span aria-hidden="true"> →</span></span>
                    <span><span className="sheet-role sheet-role--supervision">{text("Supervision", "Supervisie")}</span> {text("accepts · or re-inspection", "accepteert · of herkeuring")}</span>
                  </p>
                  {/* Mockup 09: the Inspector card and the Contractor witness card. The person who walked the checklist signs;
                      the witness signs here or in the contractor app. The witness signature does not change the result. */}
                  {(
                    <div className="sheet-signoff">
                      <RecordSignatures>
                        <RecordSignatureField
                          declaration={text(
                            "By signing you confirm that you checked every point of this checklist yourself.",
                            "Met je handtekening bevestig je dat je elk punt van deze checklist zelf hebt gecontroleerd.",
                          )}
                          nameSuggestion={currentUserName}
                          role={text("Inspector", "Inspecteur")}
                          lockName
                          locked={Boolean(activeInspection.signature_image)}
                          value={inspectionSignature}
                          onChange={setInspectionSignature}
                          required
                        />
                        <ContractorSignatureField
                          idPrefix="inspection-witness"
                          title={text("Contractor witness", "Getuige aannemer")}
                          value={inspectionWitness}
                          partyNames={parties.filter((party) => !["client", "supervisor"].includes(party.type)).map((party) => party.name)}
                          declaration={text("By signing, the contractor confirms attending this inspection. It does not change the result.", "Met deze handtekening bevestigt de aannemer aanwezig te zijn geweest bij deze inspectie. Het verandert het resultaat niet.")}
                          note={text("Optional · does not change the result", "Optioneel · verandert het resultaat niet")}
                          onChange={(next) => { setInspectionWitness(next); setInspectionSpec((current) => ({ ...current, contractor_witness: next.name })); }}
                          sendToApp={{ checked: inspectionSendToApp, onChange: setInspectionSendToApp }}
                        />
                      </RecordSignatures>
                    </div>
                  )}
                </SheetCard>
              </section>
              <div className="record-form-actions checklist-sticky-actions">
                {inspectionStillNeeded.length ? <small className="confirm-needs"><strong>{text(`${inspectionStillNeeded.length} required left`, `Nog ${inspectionStillNeeded.length} verplicht`)}</strong>: {inspectionStillNeeded.join(" · ")}</small> : null}
                <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => void leaveInspection()}><X size={14} /> {text("Cancel", "Annuleren")}</button>
                <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => { if (!inspectionOpen(activeInspection)) { void leaveInspection(); return; } void saveInspectionProgress(activeInspection).then((saved) => { if (saved) setActiveInspection(null); }); }}><Save size={14} /> {text("Save draft", "Concept opslaan")}</button>
                <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || inspectionStillNeeded.length > 0} onClick={inspectionSigning.request}>{busy ? <Loader2 className="spin" size={15} /> : <PenLine size={15} />} {text("Sign, submit & notify", "Ondertekenen, indienen & melden")}</button>
              </div>
              {inspectionSigning.dialog}
            </RecordFormShell>
          ) : null}
          {showForm && !activeInspection ? (
            <RecordFormShell title={text("Start inspection", "Inspectie starten")} icon={formIcons.inspection} status={text("New", "Nieuw")} busy={busy} className="wide sectioned-record-form inspection-form">
              <FormAutoBar items={autoBarItems({
                idLabel: text("Inspection ID", "Inspectie-ID"),
                idValue: nextRecordId(data.inspections.map((inspection) => inspection.inspection_number), projectCode, "inspection", recordYear),
                dateLabel: text("Inspection date/time", "Inspectiedatum/-tijd"),
                dateValue: `${issueDateLabel} · ${issueTime}`,
                byLabel: text("Inspected by", "Geïnspecteerd door"),
                byValue: currentUserName,
                statusValue: text("Draft", "Concept"),
                text,
              })} />
              <DraftNotice status={inspectionAutosave.status} savedAt={inspectionAutosave.savedAt} onDiscard={() => { inspectionAutosave.discard(); setInspectionTitle(""); setInspectionTemplateId(""); setInspectionLocationNodeId(""); setInspectionStartSpec({}); setInspectionDrawing(null); }} />
              
              {anchorWorkPlanned && missingAnchorChecklistCodes.length ? (
                <div className="operation-alert success recommended-checklist-install">
                  <ClipboardCheck size={18} />
                  <div>
                    <strong>{text("Anchor work recognized", "Ankerwerk herkend")}</strong>
                    <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => void installRecommendedAnchorPackage()}>
                      {busy ? <Loader2 className="spin" size={15} /> : <Plus size={15} />}
                      {text("Prepare all 3 checklists", "Zet alle 3 checklists klaar")}
                    </button>
                  </div>
                </div>
              ) : null}
              {inspectionTemplates.length ? (
                <section className="record-section spec-section sheet-form inspection-sheet" aria-label={text("Form", "Formulier")}>
                  {/* Mockup 09 / Excel Inspections 5: the title is suggested as "<Type / Category> – <Location> – <date>"; it may be overwritten. */}
                  <div className="sheet-title-row" data-sheet-title>
                    <label className="form-field sheet-slot">
                      <span className="sheet-slot-label">{text("Title", "Titel")} <em className="record-section-required">*</em></span>
                      <input value={inspectionTitle} maxLength={120} onChange={(event) => setInspectionTitle(event.target.value)} placeholder={suggestedInspectionTitle} />
                    </label>
                  </div>
                  <SheetCard number={1} title={text("Inspection", "Inspectie")} hint={text("What is inspected?", "Wat wordt er gekeurd?")}>
                    <SpecFields form="inspection" values={inspectionStartSpec} onChange={setInspectionStartSpec} text={text} language={language} grid={inspectionClassificationGrid} />
                  </SheetCard>
                  <SheetCard number={2} title={text("Location", "Locatie")} hint={text("Pick the drawing and tap the spot", "Kies de tekening en tik de plek aan")}>
                    {/* V5-03: the shared Location block: drawing → building / level from the drawing → pin. */}
                    <LocationDrawingSinkContext.Provider value={(reference, revisionRef) => setInspectionStartSpec((current) => String(current.drawing_reference ?? "").trim() ? current : { ...current, drawing_reference: reference, drawing_reference_ref: revisionRef })}>
                    <LocationDetailContext.Provider value={<SpecFields form="inspection" values={inspectionStartSpec} onChange={setInspectionStartSpec} text={text} language={language} only={["exact_location"]} />}>
                    <LocationBlock id="inspection" client={client} files={data.files} buildings={buildings} buildingId={inspectionBuildingId}
                      value={inspectionDrawing} onChange={setInspectionDrawing} onPlace={({ buildingId: drawingBuilding, levelNodeId }) => {
                        if (drawingBuilding && buildings.some((building) => building.id === drawingBuilding)) { setInspectionBuildingIds([drawingBuilding]); setInspectionBuildingId(drawingBuilding); }
                        setInspectionLocationNodeId(levelNodeId);
                      }}>
                    <div className="sheet-card-grid">
                      <div className="sheet-cell" style={{ "--span": 6 } as CSSProperties}>
                        <RecordBuildingsField id="inspection-buildings" buildings={buildings} value={inspectionBuildingIds} onChange={(next) => { setInspectionBuildingIds(next); setInspectionBuildingId(next[0] ?? inspectionBuildingId); setInspectionLocationNodeId(""); }} />
                      </div>
                      <div className="sheet-cell" style={{ "--span": 6 } as CSSProperties}>
                        <LocationPicker id="inspection-location" nodes={data.locationNodes} buildingId={inspectionBuildingId} value={inspectionLocationNodeId} onChange={setInspectionLocationNodeId} requiredDepth={requiredLocationDepth} />
                      </div>
                    </div>
                    </LocationBlock>
                    </LocationDetailContext.Provider>
                    </LocationDrawingSinkContext.Provider>
                  </SheetCard>
                  <SheetCard number={3} title={text("Checklist", "Checklist")} hint={text("Pick your checklist · its items appear when you start", "Kies je checklist · de punten verschijnen bij het starten")}>
                    <div className="sheet-card-grid">
                      <div className="sheet-cell" style={{ "--span": 8 } as CSSProperties}>
                        <label className="form-field"><span>{text("Checklist", "Checklist")} <em className="record-section-required">*</em></span><select value={inspectionTemplateId || inspectionTemplates[0]?.id || ""} onChange={(event) => setInspectionTemplateId(event.target.value)}>{inspectionTemplates.map((template) => <option value={template.id} key={template.id}>{["LIB-101", "LIB-102", "LIB-103"].includes(template.code) ? "★ " : ""}{template.code ? `${template.code} · ` : ""}{checklistText(template.name, language)}</option>)}</select><small className="form-helper">{text("Recommended for today's work first", "Aanbevolen voor het werk van vandaag eerst")}</small></label>
                      </div>
                      <div className="sheet-cell" style={{ "--span": 4 } as CSSProperties}>
                        <div className="form-field">
                          <span>{text("Checklist version", "Checklistversie")} <span className="form-auto-tag">{text("Auto", "Auto")}</span></span>
                          <output className="inspection-checklist-version">{selectedInspectionTemplate ? `Rev ${selectedInspectionTemplate.version_number} · ${selectedInspectionTemplate.items.length} ${text("items", "punten")}` : "—"}</output>
                        </div>
                      </div>
                    </div>
                    {permissions.can("inspections.manage") ? <InspectionPlanForm executors={inspectionExecutors} busy={busy} ready={!(exactLocationRequired && !inspectionLocationNodeId)} onPlan={planForColleague} /> : null}
                  </SheetCard>
                  <div className="record-form-actions">
                    {inspectionStartNeeded.length ? <small className="confirm-needs"><strong>{text(`${inspectionStartNeeded.length} required left`, `Nog ${inspectionStartNeeded.length} verplicht`)}</strong>: {inspectionStartNeeded.join(" · ")} · {text("auto-saved", "automatisch bewaard")}</small> : null}
                    <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setShowForm(false)}><X size={14} /> {text("Cancel", "Annuleren")}</button>
                    <button className="ui-button ui-button--primary ui-button--md start-checklist-button" type="button" disabled={busy || inspectionStartNeeded.length > 0} onClick={() => void beginInspection()}><ClipboardCheck size={15} /> {text("Start checklist", "Checklist starten")}</button>
                  </div>
                </section>
              ) : <div className="operation-alert warning"><AlertTriangle size={18} /><div><strong>{text("No project checklist is published yet", "Nog geen projectchecklist gepubliceerd")}</strong><span>{text("Only an administrator can install checklists (Management).", "Alleen een beheerder kan checklists installeren (Beheer).")}</span></div></div>}
            </RecordFormShell>
          ) : null}
          {permissions.can("inspections.manage") ? <PlannedInspections inspections={data.inspections.filter((item) => item.status === "planned")} executors={inspectionExecutors} busy={busy} nameOf={executorName} onReschedule={moveInspection} /> : null}
          {inspectionResumeError ? <p className="field-error" role="alert">{inspectionResumeError}</p> : null}
          <SavedRecordsFold formOpen={showForm && !focusRecordId} count={data.inspections.length} storageKey={`inspections:${projectId}`}>
          {/* An inspection that is still open can be opened again from this list, so a
              started checklist can actually be filled in and completed. */}
          <RecordList focusRecordId={focusRecordId} empty={text("No inspections yet.", "Nog geen inspecties.")} start={startButton} extraFilters={data.inspections.length ? {
            total: data.inspections.length,
            note: `${text(`${filteredInspections.length} of ${data.inspections.length} inspections`, `${filteredInspections.length} van ${data.inspections.length} inspecties`)}${effectiveInspectionDate === todayKey ? text(" today", " vandaag") : ""}`,
            // Today is where the list starts, not a filter somebody chose: it leaves the filters folded.
            active: Boolean(inspectionFilterBuildingId || inspectionFilterLocationNodeId || inspectionFilterDate),
            clear: () => { setInspectionFilterBuildingId(""); setInspectionFilterLocationNodeId(""); setInspectionFilterDate(""); },
            fields: <>
              {/* The same building field as every other form on this screen. */}
              <BuildingPicker id="inspection-filter-building" buildings={buildings} value={inspectionFilterBuildingId || ALL_BUILDINGS} onChange={(next) => { setInspectionFilterBuildingId(next === ALL_BUILDINGS ? "" : next); setInspectionFilterLocationNodeId(""); }} allowAll />
              <label className="form-field"><span>{text("Exact location", "Exacte locatie")}</span><select value={inspectionFilterLocationNodeId} onChange={(event) => setInspectionFilterLocationNodeId(event.target.value)}><option value="">{text("All locations", "Alle locaties")}</option>{data.locationNodes.filter((node) => !inspectionFilterBuildingId || node.building_id === inspectionFilterBuildingId).map((node) => <option value={node.id} key={node.id}>{locationBreadcrumb(data.locationNodes, node.id)}</option>)}</select></label>
              {/* "Automatisch": the dates come from the inspections themselves, so a date
                  that has nothing on it cannot be chosen at all. */}
              <label className="form-field"><span>{text("Inspection date", "Inspectiedatum")}</span>
                <select value={effectiveInspectionDate} onChange={(event) => setInspectionFilterDate(event.target.value)}>
                  <option value="">{text("All dates", "Alle datums")}</option>
                  {inspectionDates.map((day) => <option value={day} key={day}>{day === todayKey ? text("Today · ", "Vandaag · ") : ""}{formatDate(`${day}T12:00:00-03:00`, locale)}</option>)}
                </select>
              </label>
            </>,
          } : undefined} rows={filteredInspections.map((inspection) => ({
            id: inspection.id,
            facets: specFacets(recordSpec(inspection as unknown as Record<string, unknown>)),
            icon: ClipboardCheck,
            title: inspection.title,
            meta: `${inspection.inspection_number} · ${recordContextLabel(inspection.building_id, inspection.location_node_id, inspection.building_ids)} · ${formatDate(inspection.completed_at ?? inspection.started_at ?? inspection.planned_at, locale)}${inspection.signed_by ? ` · ${text("signed by", "ondertekend door")} ${inspection.signed_by}` : ""}`,
            status: statusText(inspection.status, text),
            tone: statusTone(inspection.status),
            onOpen: () => viewInspection(inspection),
            onEdit: mayEdit("inspection", inspection.status) ? () => { void resumeInspection(inspection); window.scrollTo({ top: 0 }); } : undefined,
            editLabel: inspection.status === "in_progress" || inspection.status === "planned" ? text("Fill in checklist", "Checklist invullen") : undefined,
            next: ["failed", "ready_for_reinspection"].includes(inspection.status) && permissions.can("inspections.manage") ? <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => void prepareReinspection(inspection)}><RotateCcw size={14} /> {text("Start re-inspection", "Herkeuring starten")}</button> : undefined,
            actions: inspection.status !== "planned" ? <RecordReportExport client={client} projectId={projectId} recordId={inspection.id} form="inspection" /> : undefined,
            onWithdraw: mayWithdraw("inspection", inspection.status) ? () => withdrawRecord({ kind: "inspection", id: inspection.id, code: inspection.inspection_number, title: inspection.title, status: inspection.status, meta: recordContextLabel(inspection.building_id, inspection.location_node_id, inspection.building_ids) }) : undefined,
          }))} />
          {effectiveInspectionDate && filteredInspections.length < data.inspections.length ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setInspectionFilterDate("")}><CalendarRange size={15} aria-hidden="true" /> {text("Show all dates", "Toon alle datums")}</button> : null}
          </SavedRecordsFold>
        </section>
      ) : null}

      {tab === "findings" || tab === "ncr" ? (
        <section className="operation-panel">
          {/*
            * The client's own issue screen: the same numbered sections as the HSE screen,
            * with the kinds an issue is filed under and the register it lands in. The NCR
            * module keeps the client's paper NCR form, below.
            */}
          {showForm && findingScope === "issue" ? (
            <div className="operation-form wide sectioned-record-form">
              <div className="operation-form-heading sectioned-record-heading">
                <button className="record-back-button" type="button" onClick={() => { resetFindingForm(); setShowForm(false); }} aria-label={text("Leave this screen", "Dit scherm verlaten")}><ArrowLeft size={18} /></button>
                <div>
                  <h2><formIcons.issue className="record-form-heading-icon" size={20} aria-hidden="true" />{text("Create issue", "Issue registreren")}</h2>
                </div>
                <button className={`record-sync-chip${online ? "" : " offline"}`} type="button" disabled={busy} onClick={syncWaitingRecordsNow} title={text("Send what is still waiting on this device", "Verstuur wat nog op dit apparaat wacht")}>{online ? <CloudSun size={15} /> : <WifiOff size={15} />}<span><strong>{syncChip.label}</strong></span></button>
                <button className="ui-button ui-button--secondary ui-button--md record-heading-draft" type="button" disabled={Boolean(editingFindingId)} onClick={findingAutosave.saveNow}><Save size={14} /> {text("Save draft", "Concept opslaan")}</button>
              </div>
              <FormAutoBar items={autoBarItems({
                idLabel: text("Issue ID", "Issue ID"),
                idValue: nextIssueNumber,
                idNote: text("Provisional · fixed on submit", "Voorlopig · vast bij indienen"),
                dateLabel: text("Date/time identified", "Datum/tijd vastgesteld"),
                dateValue: <AutoBarDate form={"issue"} values={findingSpecValues} onChange={changeFindingSpec} fallback={`${issueDateLabel} · ${issueTime}`} />,
                byLabel: text("Reported by", "Gemeld door"),
                byValue: currentUserName,
                statusValue: issueStatusLabel,
                text,
              })} />
              <DraftNotice status={findingAutosave.status} savedAt={findingAutosave.savedAt} onDiscard={() => { findingAutosave.discard(); const stored = data.findings.find((item) => item.id === editingFindingId); if (stored) editFinding(stored); else resetFindingForm(); }} />
              {issueParkedDraft && findingAutosave.status === "idle" ? (
                <p className="form-helper record-draft-notice">
                  <Save size={13} /> {text("A saved draft of this screen is waiting on this device.", "Op dit apparaat staat een opgeslagen concept van dit scherm.")}
                  <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => { setFindingForm(issueParkedDraft); clearRecordDraft("issue", projectId); }}><Undo2 size={14} aria-hidden="true" /> {text("Put it back", "Terugzetten")}</button>
                  <button className="ui-button ui-button--danger ui-button--sm" type="button" onClick={() => clearRecordDraft("issue", projectId)}><Trash2 size={14} aria-hidden="true" /> {text("Throw it away", "Weggooien")}</button>
                </p>
              ) : null}

              {/* The Issue sheet of the specification workbook, row by row in its order. */}
              <SpecFields
                dateInAutoBar
                form="issue"
                skip={findingSpecSkip}
                values={findingSpecValues}
                onChange={changeFindingSpec}
                text={text}
                language={language}
                signoff={(
                <RecordSignatures>
                <SignatureField
                  label={text("Recording supervisor", "Vastleggende supervisor")} party={{ label: text("Supervision", "Supervisie"), tone: "supervision" }}
                  declaration={text(
                    "By signing you report this issue under your own name.",
                    "Met je handtekening meld je dit issue onder je eigen naam.",
                  )}
                  hint={text("Signature, name and time are stored with the report.", "Handtekening, naam en tijdstip worden bij het rapport bewaard.")}
                  nameSuggestion={currentUserName}
                  nameOptions={documentIssuerOptions}
                  value={signatureFromDetails(findingForm.signedBy, findingForm.signedAt, findingForm.signatureImage)}
                  onChange={(signature) => setFindingForm({
                    ...findingForm,
                    signedBy: signature?.name ?? "",
                    signedAt: signature?.signedAt ?? "",
                    signatureImage: signature?.image ?? "",
                  })}
                />
                <ContractorSignatureField
                  idPrefix="issue"
                  value={findingForm.contractorSignature}
                  partyNames={parties.map((party) => party.name)}
                  locked={Boolean(editingFindingId && data.findings.find((item) => item.id === editingFindingId)?.issue_management?.contractor_signature_image)}
                  onChange={(contractorSignature) => setFindingForm((current) => ({ ...current, contractorSignature }))}
                  sendToApp={{ checked: findingSendToApp, onChange: setFindingSendToApp }}
                />
                </RecordSignatures>
                )}
                slots={{
                  title: <input aria-label={text("Title", "Titel")} placeholder={text("Short title", "Korte titel")} value={findingForm.title} maxLength={160} onChange={(event) => setFindingForm({ ...findingForm, title: event.target.value })} />,
                  description: (
                    <label className="form-field record-description-field">
                      <textarea aria-label={text("Description", "Omschrijving")} rows={5} maxLength={1000} value={findingForm.description} onChange={(event) => setFindingForm({ ...findingForm, description: event.target.value })} />
                      <div className="record-field-foot">
                        <DictateButton onText={(transcript) => setFindingForm((current) => ({ ...current, description: appendDictation(current.description, transcript) }))} />
                        <span className="record-counter">{findingForm.description.length} / 1000</span>
                      </div>
                    </label>
                  ),
                  location: (
                    <LocationBlock id="issue" client={client} files={data.files} buildings={buildings} buildingId={findingBuildingId}
                      value={findingDrawing} onChange={setFindingDrawing} onPlace={placeFindingFromDrawing}>
                      <BuildingMultiPicker id="finding-buildings" buildings={buildings} value={findingBuildingIds} onChange={chooseFindingBuildings} />
                      <LocationPicker id="finding-location" nodes={data.locationNodes} buildingId={findingBuildingId} value={findingLocationNodeId} onChange={setFindingLocationNodeId} requiredDepth={requiredLocationDepth} />
                    </LocationBlock>
                  ),
                  attachments: (
                    <>
                      <AttachmentButtons
                        cameraAccept={photoAccept}
                        fileAccept={photoAccept}
                        onFiles={addFindingPhotos}
                        hint={photoStripHint}
                      >
                        <PhotoEvidenceList
                          photos={findingPhotos}
                          setPhotos={setFindingPhotos}
                          markupContext={{ ...markupOptions, defaultBuildingId: findingBuildingId }}
                          layout="gallery"
                        />
                      </AttachmentButtons>
                      {findingPhotoError ? <p className="field-error" role="alert">{findingPhotoError}</p> : null}
                    </>
                  ),
                }}
              />
              <div className="record-form-actions">
                <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => { resetFindingForm(); setShowForm(false); }}><X size={14} /> {text("Cancel", "Annuleren")}</button>
                <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={Boolean(editingFindingId)} onClick={findingAutosave.saveNow}><Save size={14} /> {text("Save draft", "Concept opslaan")}</button>
                <StillNeeded items={[
                  exactLocationRequired && !findingCoversEveryBuilding && !findingLocationNodeId ? text("exact location", "exacte locatie") : "",
                  !online && !findingPhotos.length ? text("a photo (you are offline)", "een foto (je bent offline)") : "",
                  !findingForm.issueCategory ? text("category", "categorie") : "",
                  findingForm.title.trim().length < 3 ? text("title", "titel") : "",
                  findingForm.description.trim().length < 3 ? text("description", "omschrijving") : "",
                  ...findingSpecProblems,
                ]} />
                <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || (exactLocationRequired && !findingCoversEveryBuilding && !findingLocationNodeId) || (!online && !findingPhotos.length) || !findingForm.issueCategory || findingForm.title.trim().length < 3 || findingForm.description.trim().length < 3 || findingSpecProblems.length > 0} onClick={findingSigning.request}><PenLine size={15} /> {!online ? text("Sign, send when online", "Ondertekenen, verzenden zodra online") : text("Sign, submit & notify", "Ondertekenen, indienen & melden")}</button>{findingSigning.dialog}
              </div>
            </div>
          ) : null}
          {showForm && findingScope === "ncr" ? (
            <div className="operation-form wide sectioned-record-form snap-assign-form ncr-record-form">
              <div className="operation-form-heading"><div><h2><formIcons.ncr className="record-form-heading-icon" size={20} aria-hidden="true" />{text("Non-conformance report", "Non-conformance report")}</h2></div>{!online ? <span className="experimental-badge"><WifiOff size={13} /> {text("Queues offline", "Offline wachtrij")}</span> : null}</div>
              {/* The head of the form is always first: project, contractor, date, author and
                  number, filled by the app - the same head every other form has. */}
              <FormAutoBar items={autoBarItems({
                idLabel: text("NCR number", "NCR-nummer"),
                idValue: text("On submit", "Bij indienen"),
                dateLabel: text("Date raised", "Datum gemeld"),
                dateValue: <AutoBarDate form={"ncr"} values={findingSpecValues} onChange={changeFindingSpec} fallback={`${issueDateLabel} · ${issueTime}`} />,
                byLabel: text("Raised by", "Gemeld door"),
                byValue: currentUserName,
                statusValue: text("Open", "Open"),
                text,
              })} />
              {/* The NCR sheet of the specification workbook, row by row in its order. */}
              <SpecFields
                dateInAutoBar
                form="ncr"
                skip={findingSpecSkip}
                values={findingSpecValues}
                onChange={changeFindingSpec}
                text={text}
                language={language}
                signoff={(
                <RecordSignatures>
                  <div className="record-signature-with-position">
                  <SignatureField
                    label={text("NCR issuer", "Uitgever NCR")} party={{ label: text("Supervision", "Supervisie"), tone: "supervision" }}
                    declaration={text(
                      "By signing you issue this non-conformance report to the contractor named above.",
                      "Met je handtekening geef je dit non-conformance report uit aan de hierboven genoemde aannemer.",
                    )}
                    hint={text("Signature, name and date are stored with the report.", "Handtekening, naam en datum worden bij het rapport bewaard.")}
                    nameSuggestion={currentUserName}
                    nameOptions={documentIssuerOptions}
                    value={signatureFromDetails(findingForm.signedBy, findingForm.signedAt, findingForm.signatureImage)}
                    onChange={(signature) => setFindingForm({
                      ...findingForm,
                      signedBy: signature?.name ?? "",
                      signedAt: signature?.signedAt ?? "",
                      signatureImage: signature?.image ?? "",
                    })}
                  />
                  </div>
                  <ContractorSignatureField
                    idPrefix="ncr"
                    title={text("Contractor receipt", "Ontvangst aannemer")}
                    note={text("Required · receipt only, not admission of liability", "Verplicht · alleen ontvangst, geen erkenning van aansprakelijkheid")}
                    value={findingForm.contractorSignature}
                    partyNames={parties.map((party) => party.name)}
                    locked={Boolean(editingFindingId && data.findings.find((item) => item.id === editingFindingId)?.issue_management?.contractor_signature_image)}
                    onChange={(contractorSignature) => setFindingForm((current) => ({ ...current, contractorSignature }))}
                    sendToApp={{ checked: findingSendToApp, onChange: setFindingSendToApp }}
                  />
                </RecordSignatures>
                )}
                slots={{
                  title: <input aria-label={text("Title", "Titel")} placeholder={text("Short title", "Korte titel")} value={findingForm.title} maxLength={160} onChange={(event) => setFindingForm({ ...findingForm, title: event.target.value })} />,
                  description: (
                    <label className="form-field record-description-field">
                      <textarea aria-label={text("Non-conformance description", "Omschrijving van de afwijking")} rows={5} value={findingForm.description} onChange={(event) => setFindingForm({ ...findingForm, description: event.target.value })} />
                      <DictateButton onText={(transcript) => setFindingForm((current) => ({ ...current, description: appendDictation(current.description, transcript) }))} />
                    </label>
                  ),
                  location: (
                    <LocationBlock id="ncr" client={client} files={data.files} buildings={buildings} buildingId={findingBuildingId}
                      value={findingDrawing} onChange={setFindingDrawing} onPlace={placeFindingFromDrawing}>
                      <BuildingMultiPicker id="ncr-buildings" buildings={buildings} value={findingBuildingIds} onChange={chooseFindingBuildings} />
                      <LocationPicker id="finding-location" nodes={data.locationNodes} buildingId={findingBuildingId} value={findingLocationNodeId} onChange={setFindingLocationNodeId} requiredDepth={requiredLocationDepth} />
                    </LocationBlock>
                  ),
                  attachments: (
                    <>
                      <AttachmentButtons
                        cameraAccept={photoAccept}
                        fileAccept={photoAccept}
                        hint={findingPhotos.length ? text(`${findingPhotos.length} photos ready`, `${findingPhotos.length} foto’s klaar`) : photoCaptureHint}
                        onFiles={(files) => addFindingPhotos(files)}
                      />
                      <PhotoEvidenceList
                        photos={findingPhotos}
                        setPhotos={setFindingPhotos}
                        markupContext={{ ...markupOptions, defaultBuildingId: findingBuildingId }}
                      />
                      {findingPhotoError ? <p className="field-error" role="alert">{findingPhotoError}</p> : null}
                    </>
                  ),
                }}
              />
              <div className="record-form-actions">
              <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => { resetFindingForm(); setShowForm(false); }}><X size={14} /> {text("Cancel", "Annuleren")}</button>
              <StillNeeded items={[
                exactLocationRequired && !findingCoversEveryBuilding && !findingLocationNodeId ? text("exact location", "exacte locatie") : "",
                !online && !findingPhotos.length ? text("a photo (you are offline)", "een foto (je bent offline)") : "",
                findingForm.title.trim().length < 3 ? text("title", "titel") : "",
                findingForm.description.trim().length < 3 ? text("description", "omschrijving") : "",
                ...findingSpecProblems,
              ]} />
              <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || (exactLocationRequired && !findingCoversEveryBuilding && !findingLocationNodeId) || (!online && !findingPhotos.length) || findingForm.title.trim().length < 3 || findingForm.description.trim().length < 3 || findingSpecProblems.length > 0} onClick={findingSigning.request}><PenLine size={15} /> {!online ? text("Sign, send when online", "Ondertekenen, verzenden zodra online") : text("Raise & notify contractor", "Uitgeven & aannemer melden")}</button>{findingSigning.dialog}
              </div>
            </div>
          ) : null}
          {/* Submitting is not the end of an NCR: the contractor has to receive it and
              send the correction back, so the link stands right where you submitted. */}
          {submittedFinding ? (
            <SubmittedRecordShare
              finding={submittedFinding}
              scope={findingScope}
              projectName={projectName}
              projectCode={projectCode}
              buildingName={buildings.find((building) => building.id === submittedFinding.building_id)?.name ?? buildingName}
              contractorName={parties.find((party) => party.id === submittedFinding.responsible_party_id)?.name ?? ""}
              busy={busy}
              share={shareFinding}
              close={() => setSubmittedFinding(null)}
            />
          ) : null}
          <div className="punchlist-command">
            <div className="punchlist-stages">
              {[
                ["open", text("Open", "Open")],
                ["in_progress", text("In progress", "In uitvoering")],
                ["ready_for_verification", text("Pending verification", "Wacht op verificatie")],
                ["closed", statusText("closed", text)],
              ].map(([stage, label], index) => <button className={!scopedFindings.some((item) => findingStages[stage].includes(item.status)) ? "is-zero" : index === 2 ? "attention" : index === 3 ? "complete" : ""} type="button" aria-pressed={activeStage === stage} onClick={() => setFindingStage({ scope: findingScope, stage: activeStage === stage ? "" : stage })} key={stage}><span>{index + 1}</span><strong>{scopedFindings.filter((item) => findingStages[stage].includes(item.status)).length}</strong><small>{label}</small></button>)}
            </div>
            {droppedFindings ? <p className="form-helper">{text(`${droppedFindings} rejected or withdrawn`, `${droppedFindings} afgewezen of ingetrokken`)}</p> : null}
          </div>
          <SavedRecordsFold formOpen={showForm && !focusRecordId} count={stagedFindings.length} storageKey={`${findingScope}:${projectId}`} reveal={activeStage}>
          <FindingList
            data={data}
            client={client}
            run={run}
            projectId={projectId}
            openPhotoMarking={(fileId) => { setVisualFileId(fileId); switchTab("visual"); }}
            findings={stagedFindings}
            emptyText={activeStage ? text("Nothing with this status.", "Niets met deze status.") : findingScope === "ncr" ? text("No NCRs yet.", "Nog geen NCR's.") : text("No issues yet.", "Nog geen issues.")}
            start={activeStage ? null : startButton}
            mayEdit={mayEdit}
            mayWithdraw={mayWithdraw}
            progressUpdates={data.findingProgressUpdates}
            visualAnnotations={data.visualAnnotations}
            externalShareLinks={data.externalShareLinks ?? []}
            currentUserId={currentUserId}
            projectName={projectName}
            projectCode={projectCode}
            buildings={buildings}
            locationNodes={data.locationNodes}
            currentUserName={currentUserName}
            resolveUserName={resolveUserName}
            parties={parties}
            busy={busy}
            focusRecordId={focusRecordId}
            transition={(finding, nextStatus, note, finalMeasure, correction, verificationSignedBy, verificationSignatureImage, verification) => run(() => transitionFinding(client, finding.id, nextStatus, note, finalMeasure, correction, verificationSignedBy, verificationSignatureImage, verification), text(`${finding.finding_number}: status is now ${statusText(nextStatus, text)}.`, `${finding.finding_number}: status is nu ${statusText(nextStatus, text)}.`))}
            decide={(finding, choice) => run(
              () => decideIssue(client, projectId, finding, choice, currentUserName),
              choice.action === "verify"
                ? text(`Issue ${finding.finding_number} is verified and closed.`, `Issue ${finding.finding_number} is geverifieerd en gesloten.`)
                : text(`Issue ${finding.finding_number} went back for correction.`, `Issue ${finding.finding_number} is teruggestuurd voor correctie.`),
            )}
            recordProgress={(finding, progressPercent, disposition, note) => run(
              () => recordFindingProgress(client, { findingId: finding.id, progressPercent, disposition, note }),
              text(`Progress recorded. 100% still needs verification.`, `Voortgang vastgelegd. 100% moet nog worden geverifieerd.`),
            )}
            share={shareFinding}
            revoke={(shareId) => run(
              () => revokeExternalShareLink(client, shareId),
              text("External link revoked.", "Externe link ingetrokken."),
            )}
            linkVisual={(finding) => {
              setVisualFindingId(finding.id);
              switchTab("visual");
            }}
            linkDrawing={(finding) => {
              setDrawingFindingId(finding.id);
              switchTab("drawings");
            }}
            viewRecord={viewFinding}
            editRecord={editFinding}
            withdrawRecord={(finding) => withdrawRecord({ kind: "finding", id: finding.id, code: finding.finding_number, title: finding.title, status: finding.status, meta: recordContextLabel(finding.building_id, finding.location_node_id, finding.building_ids), description: finding.description })}
          />
          </SavedRecordsFold>
          {permissions.can("files.manage") ? <div className="punchlist-cycle-card">
            <strong>{findingScope === "ncr" ? text("Mark an NCR on a photo", "Een NCR op een foto markeren") : text("Mark an issue on a photo", "Een issue op een foto markeren")}</strong>
            {/* "Alleen maar foto's kunnen plaatsen, geen 360°": an issue is marked on a photo. */}
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => setTab("visual")}><Camera size={14} /> {text("Choose photo", "Foto kiezen")}</button>
          </div> : null}
        </section>
      ) : null}
      {tab === "hse" ? (
        <section className="operation-panel">
          {showForm ? (
            <RecordFormShell
              code={data.hseEvents.find((item) => item.id === editingHseId)?.event_number ?? nextHseNumber}
              title={editingHseId ? text("Edit HSE observation / issue", "HSE-observatie / issue bewerken") : text("HSE observation / issue", "HSE-observatie / issue")}
              icon={hseForm.type === "incident" ? formIcons.hse_incident : formIcons.hse}
              status={hseStatusLabel}
              busy={busy}
              className="wide sectioned-record-form"
              headerAside={<>
                <button className="record-back-button" type="button" onClick={() => { resetHseForm(); setShowForm(false); }} aria-label={text("Leave this screen", "Dit scherm verlaten")}><ArrowLeft size={18} /></button>
                <button className={`record-sync-chip${online ? "" : " offline"}`} type="button" disabled={busy} onClick={syncWaitingRecordsNow} title={text("Send what is still waiting on this device", "Verstuur wat nog op dit apparaat wacht")}>{online ? <CloudSun size={15} /> : <WifiOff size={15} />}<span><strong>{syncChip.label}</strong></span></button>
                <button className="ui-button ui-button--secondary ui-button--md record-heading-draft" type="button" disabled={Boolean(editingHseId)} onClick={hseAutosave.saveNow}><Save size={14} /> {text("Save draft", "Concept opslaan")}</button>
              </>}
            >
              {/* The head of the client's own screen: what the app already knows before a
                  single box is filled in. "Ik vermoed dat dag, datum & tijd zelf komen" —
                  they do, and so do the reporter, the project, the site and the weather. */}
              <FormAutoBar items={autoBarItems({
                idLabel: hseForm.issueType === "incident" || hseForm.issueType === "near_miss" ? text("Incident ID", "Incident-ID") : text("HSE report ID", "HSE-meldingsnummer"),
                idValue: nextHseNumber,
                idNote: text("Provisional · fixed on submit", "Voorlopig · vast bij indienen"),
                // Excel v5.0: the HSE observation's own date in the auto bar; the incident shows when it is reported (row 4).
                dateLabel: hseSpecForm === "hse_incident" ? text("Reported date/time", "Datum/tijd gemeld") : text("Date/time observed", "Datum/tijd waargenomen"),
                dateValue: <AutoBarDate form={hseSpecForm} values={hseSpecValues} onChange={changeHseSpec} fallback={`${issueDateLabel} · ${issueTime}`} />,
                byLabel: text("Reported by", "Gemeld door"),
                byValue: currentUserName,
                statusValue: hseStatusLabel,
                text,
              })} />
              {/* "Ik vermoed dat dag, datum & tijd zelf komen" — the form says so out loud. */}
              <DraftNotice status={hseAutosave.status} savedAt={hseAutosave.savedAt} onDiscard={() => { hseAutosave.discard(); const stored = data.hseEvents.find((item) => item.id === editingHseId); if (stored) editHse(stored); else resetHseForm(); }} />
              {hseParkedDraft && hseAutosave.status === "idle" ? (
                <p className="form-helper record-draft-notice">
                  <Save size={13} /> {text("A saved draft of this screen is waiting on this device.", "Op dit apparaat staat een opgeslagen concept van dit scherm.")}
                  <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={() => { setHseForm(hseParkedDraft); clearRecordDraft("hse", projectId); }}><Undo2 size={14} aria-hidden="true" /> {text("Put it back", "Terugzetten")}</button>
                  <button className="ui-button ui-button--danger ui-button--sm" type="button" onClick={() => clearRecordDraft("hse", projectId)}><Trash2 size={14} aria-hidden="true" /> {text("Throw it away", "Weggooien")}</button>
                </p>
              ) : null}

              {/* The HSE sheet, or the HSE Incident Registration sheet, row by row in its order. */}
              <SpecFields
                dateInAutoBar
                form={hseSpecForm}
                skip={hseSpecSkip}
                values={hseSpecValues}
                onChange={changeHseSpec}
                text={text}
                language={language}
                signoff={(
                <RecordSignatures>
                <RecordSignatureField
                  value={hseSignature}
                  onChange={setHseSignature}
                  nameSuggestion={currentUserName}
                  lockName
                  locked={Boolean(data.hseEvents.find((item) => item.id === editingHseId)?.signature_image)}
                  declaration={text("I confirm this HSE record is complete and accurate.", "Ik bevestig dat deze HSE-registratie volledig en juist is.")}
                  role={text("Recording supervisor", "Vastleggende supervisor")}
                />
                {/* "Contractor ook tekenen!" */}
                <ContractorSignatureField
                  idPrefix="hse"
                  value={hseForm.contractorSignature}
                  partyNames={parties.map((party) => party.name)}
                  locked={Boolean(data.hseEvents.find((item) => item.id === editingHseId)?.contractor_signature_image)}
                  onChange={(contractorSignature) => setHseForm((current) => ({ ...current, contractorSignature }))}
                  sendToApp={{ checked: hseSendToApp, onChange: setHseSendToApp }}
                  title={hseSpecForm === "hse_incident" ? text("Responsible party response", "Reactie verantwoordelijke partij") : undefined}
                  note={hseSpecForm === "hse_incident" ? text("Optional · action response", "Optioneel · reactie op acties") : text("If required · receipt and response", "Indien nodig · ontvangst en reactie")}
                />
                </RecordSignatures>
                )}
                slots={{
                  title: <input aria-label={hseSpecForm === "hse" ? text("Title", "Titel") : text("Incident title", "Titel incident")} placeholder={text("Short title", "Korte titel")} value={hseForm.title} maxLength={160} onChange={(event) => setHseForm({ ...hseForm, title: event.target.value })} />,
                  description: (
                    <label className="form-field record-description-field">
                      <textarea aria-label={hseSpecForm === "hse" ? text("Observation / hazard description", "Omschrijving observatie / gevaar") : text("Detailed event description", "Gedetailleerde omschrijving van de gebeurtenis")} rows={5} maxLength={1000} value={hseForm.description} onChange={(event) => setHseForm({ ...hseForm, description: event.target.value })} />
                      <div className="record-field-foot">
                        <DictateButton onText={(transcript) => setHseForm((current) => ({ ...current, description: appendDictation(current.description, transcript) }))} />
                        <span className="record-counter">{hseForm.description.length} / 1000</span>
                      </div>
                    </label>
                  ),
                  location: (
                    <LocationBlock id="hse" client={client} files={data.files} buildings={buildings} buildingId={hseBuildingId}
                      value={hseDrawing} onChange={setHseDrawing} onPlace={({ buildingId: drawingBuilding, levelNodeId }) => {
                        if (drawingBuilding && buildings.some((building) => building.id === drawingBuilding)) { setHseBuildingIds([drawingBuilding]); setHseBuildingId(drawingBuilding); }
                        setHseLocationNodeId(levelNodeId);
                      }}>
                      <RecordBuildingsField id="hse-buildings" buildings={buildings} value={hseBuildingIds} onChange={(next) => { setHseBuildingIds(next); setHseBuildingId(next[0] ?? hseBuildingId); setHseLocationNodeId(""); }} />
                      <LocationPicker id="hse-location" nodes={data.locationNodes} buildingId={hseBuildingId} value={hseLocationNodeId} onChange={setHseLocationNodeId} requiredDepth={requiredLocationDepth} />
                    </LocationBlock>
                  ),
                  photos: (
                    <>
                      <div className="record-evidence-strip">
                        <PhotoEvidenceList
                          photos={hsePhotos}
                          setPhotos={setHsePhotos}
                          markupContext={{ ...markupOptions, defaultBuildingId: hseBuildingId }}
                          layout="gallery"
                        />
                        <AttachmentButtons
                          cameraAccept={photoAccept}
                          fileAccept={photoAccept}
                          onFiles={(files) => addPhotosToStack(files, setHsePhotos, setHsePhotoError)}
                        />
                      </div>
                      <small className="record-photo-hint">{photoStripHint}</small>
                      {hsePhotoError ? <p className="field-error" role="alert">{hsePhotoError}</p> : null}
                    </>
                  ),
                }}
              />
              {/* No Excel v5.0 row asks to mark an HSE record confidential (injury data is restricted by design): an older
                  record keeps its flag; a new one does not offer it. */}
              {/* The bar of the client's screen: leave it, park it, count the evidence,
                  submit it. */}
              <div className="record-form-actions">
                <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => { resetHseForm(); setShowForm(false); }}><X size={14} /> {text("Cancel", "Annuleren")}</button>
                <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={Boolean(editingHseId)} onClick={hseAutosave.saveNow}><Save size={14} /> {text("Save draft", "Concept opslaan")}</button>
                <StillNeeded items={[
                  exactLocationRequired && !hseLocationNodeId ? text("exact location", "exacte locatie") : "",
                  !hseForm.issueCategory ? text("category", "categorie") : "",
                  hseForm.title.trim().length < 3 ? text("title", "titel") : "",
                  hseForm.description.trim().length < 3 ? text("description", "omschrijving") : "",
                  ...hseSpecProblems,
                ]} />
                <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || (exactLocationRequired && !hseLocationNodeId) || !hseForm.issueCategory || hseForm.title.trim().length < 3 || hseForm.description.trim().length < 3 || hseSpecProblems.length > 0} onClick={hseSigning.request}><PenLine size={15} /> {text("Sign, submit & notify", "Ondertekenen, indienen & melden")}</button>{hseSigning.dialog}
              </div>
            </RecordFormShell>
          ) : null}
          {/* The line under a record says what was filled in on the screen: the heading,
              the category, who has to act and by when. A box that is only asked for and
              never read back reads as a box that was not stored. */}
          <SavedRecordsFold formOpen={showForm && !focusRecordId} count={listedHse.length} storageKey={`hse:${projectId}`}>
          <RecordList focusRecordId={focusRecordId} empty={text("No HSE records yet.", "Nog geen HSE-registraties.")} start={startButton} rows={listedHse.map((event) => ({
            id: event.id,
            facets: specFacets(recordSpec(event as unknown as Record<string, unknown>)),
            icon: event.event_type === "incident" ? formIcons.hse_incident : formIcons.hse,
            title: event.confidential ? `${event.title} · ${text("confidential", "vertrouwelijk")}` : event.title,
            meta: [
              event.event_number,
              event.hse_category ? hseCategoryLabels[event.hse_category] ?? event.hse_category : "",
              event.issue_category || "",
              recordContextLabel(event.building_id, event.location_node_id, event.building_ids),
              typeText(event.event_type, text),
              event.severity === "critical" ? severityText(event.severity, text) : "",
              formatDate(event.occurred_at, locale),
              event.responsible_person ? text(`for ${event.responsible_person}`, `voor ${event.responsible_person}`) : "",
              event.due_at ? `${text("deadline", "deadline")} ${formatDate(event.due_at, locale)}` : "",
              event.root_cause ? `${text("cause", "oorzaak")}: ${optionText(recordRootCauses, event.root_cause, text)}` : "",
            ].filter(Boolean).join(" · "),
            status: statusText(event.status, text),
            tone: statusTone(event.status),
            onOpen: () => viewHse(event),
            onEdit: mayEdit("hse", event.status) ? () => editHse(event) : undefined,
            actions: <RecordReportExport client={client} projectId={projectId} recordId={event.id} form={["incident", "near_miss", "stop_work"].includes(event.event_type) ? "hse_incident" : "hse"} />,
            onWithdraw: mayWithdraw("hse", event.status) ? () => withdrawRecord({ kind: "hse", id: event.id, code: event.event_number, title: event.title, status: event.status, meta: recordContextLabel(event.building_id, event.location_node_id, event.building_ids), description: event.description }) : undefined,
          }))} />
          </SavedRecordsFold>
        </section>
      ) : null}

      {tab === "registers" ? (
        <section className="operation-panel">
          {showForm ? (
            <RecordFormShell
              code={data.registerEntries.find((item) => item.id === editingRegisterId)?.entry_number}
              title={registerNames[registerForm.type] ?? text("Project register item", "Projectregistratie")}
              icon={registerIcon(registerForm.type)}
              status={editingRegisterId ? text("Editing", "Bewerken") : text("Draft", "Concept")}
              busy={busy}
              className={registerFormClassName}
              headerAside={controlledRegister ? <span className="controlled-document-badge">{projectCode} · {registerContextLabel}</span> : null}
            >

              {/* The form says what is being recorded — Materials delivery, Agreement,
                  RFI — instead of a general register heading with the answer hidden in a
                  dropdown below it. */}
              {/* "Zelfde als HSE": the head of the client's own delay report is what the
                  app already knows before a single box is filled in — the project, where
                  it is, who is reporting it, and the day and time it is being written. */}
              {/* "Zelfde info als HSE en anderen": every form opens with the same head — number,
                  project, location, date and author — before a single box is filled in. */}
              {!controlledRegister ? (
                <>
                  <FormAutoBar items={autoBarItems({
                    idLabel: delayReportRegister ? text("PDR number", "PDR-nummer") : text("Record ID", "Registratienummer"),
                    idValue: editingDocument?.entry_number || (formCodes[registerForm.type as keyof typeof formCodes] ? nextRecordId(data.registerEntries.map((entry) => entry.entry_number), projectCode, registerForm.type, recordYear) : text("On submit", "Bij indienen")),
                    dateLabel: delayReportRegister ? text("Reported date/time", "Datum/tijd gemeld") : registerForm.type === "delivery" ? text("Delivery date/time", "Datum/tijd levering") : text("Date and time", "Datum en tijd"),
                    dateValue: <AutoBarDate form={sheetRegister ? registerSpecForm : null} values={registerSpecValues} onChange={changeRegisterSpec} fallback={`${issueDateLabel} · ${issueTime}`} />,
                    byLabel: delayReportRegister ? text("Reported by", "Gemeld door") : registerForm.type === "delivery" ? text("Received by", "Ontvangen door") : registerForm.type === "technical_instruction" ? text("Issued by", "Uitgegeven door") : text("Recorded by", "Vastgelegd door"),
                    byValue: currentUserName,
                    statusValue: text("Draft", "Concept"),
                    text,
                  })} />
                </>
              ) : null}
              {/* A controlled document starts with the project information and the dates:
                  that is the head of the paper form the client hands out. */}
              {controlledRegister && sheetRegister ? (
                <>
                  {/* Mockups 10 and 11: the same auto bar as every form (ID, the record's date, who issues it, status). */}
                  <FormAutoBar items={autoBarItems({
                    idLabel: registerForm.type === "change_order" ? text("Change order ID", "Wijzigingsopdracht-ID") : text("Instruction ID", "Instructie-ID"),
                    idValue: editingDocument?.entry_number || (formCodes[registerForm.type as keyof typeof formCodes] ? nextRecordId(data.registerEntries.map((entry) => entry.entry_number), projectCode, registerForm.type, recordYear) : text("On submit", "Bij indienen")),
                    dateLabel: registerForm.type === "change_order" ? text("Request date", "Aanvraagdatum") : text("Instruction date", "Instructiedatum"),
                    dateValue: <AutoBarDate form={registerSpecForm} values={registerSpecValues} onChange={changeRegisterSpec} fallback={documentIssueDateLabel} />,
                    byLabel: registerForm.type === "change_order" ? text("Prepared by", "Opgesteld door") : text("Issued by", "Uitgegeven door"),
                    byValue: registerForm.issuerName.trim() || currentUserName,
                    ...(registerForm.type === "change_order" ? { statusLabel: text("Approval status", "Goedkeuringsstatus") } : {}),
                    statusValue: registerForm.type === "change_order"
                      ? specLabel(String(registerSpecValues.approval_status || "Draft"), language)
                      : text("Draft", "Concept"),
                    text,
                  })} />
                  {/* Excel v5.0 "Issued by / Prepared by": auto-filled user, auto bar, read-only: the author is not changed here. */}
                </>
              ) : controlledRegister ? (
                <>
                <section className="controlled-document-context sectioned-record-context" aria-label={text("Project information", "Projectgegevens")}>
                  <div><small>{text("Form no · automatic", "Formuliernummer · automatisch")}</small><strong>{editingDocument?.entry_number || text("On submit", "Bij indienen")}</strong><span>{text("Unique project code", "Unieke projectcode")}</span></div>
                  <div><small>{text("Project", "Project")}</small><strong>{projectName}</strong><span>{projectCode}</span></div>
                  <div><small>{text("Applies to", "Geldt voor")}</small><strong>{registerContextLabel}</strong><span>{registerLocationNodeId ? locationBreadcrumb(data.locationNodes, registerLocationNodeId) : text("Building level", "Gebouwniveau")}</span></div>
                  <div><small>{text("Issue date and time", "Uitgiftedatum en -tijd")}</small><strong>{documentIssueDateLabel}</strong><span>{documentIssueTime}</span></div>
                  <div>
                    <small>{text("Drawn up by", "Opgemaakt door")}</small>
                    <strong>{registerForm.issuerName.trim() || currentUserName}</strong>
                    <span>{registerForm.signedBy ? text("Signed", "Ondertekend") : text("Not signed yet", "Nog niet ondertekend")}</span>
                    {!submittedRegister && !registerForm.signedBy ? (
                      <details className="controlled-document-author-edit">
                        <summary>{text("Change author", "Opsteller wijzigen")}</summary>
                        <label className="form-field">
                          <span>{text("Document author", "Opsteller document")}</span>
                          <input list="controlled-document-author-options" value={registerForm.issuerName || currentUserName} onChange={(event) => setRegisterForm({ ...registerForm, issuerName: event.target.value })} />
                          <datalist id="controlled-document-author-options">{documentIssuerOptions.map((name) => <option value={name} key={name} />)}</datalist>
                        </label>
                      </details>
                    ) : null}
                  </div>
                </section>

                </>
              ) : null}
              <DraftNotice status={registerAutosave.status} savedAt={registerAutosave.savedAt} onDiscard={() => { const stored = data.registerEntries.find((item) => item.id === editingRegisterId); if (stored) { registerAutosave.discard(); editRegister(stored); } else discardRegisterDraft(); }} />
              {controlledRegister && !sheetRegister ? (
                <div className="form-grid controlled-document-primary">
                  {/* The client's arrow runs from Discipline to the top of the form: it comes before the title. */}
                  {registerForm.type === "technical_instruction" ? <label className="form-field"><span>{text("Discipline", "Discipline")}</span><select value={registerForm.discipline} onChange={(event) => setRegisterForm({ ...registerForm, discipline: event.target.value })}><option value="architectural">{text("Architectural", "Architectonisch")}</option><option value="structural">{text("Structural", "Constructief")}</option><option value="electrical">{text("Electrical", "Elektrisch")}</option><option value="mechanical">{text("Mechanical", "Werktuigbouwkundig")}</option><option value="civil">{text("Civil", "Civiel")}</option><option value="hse">HSE</option></select></label> : null}
                  <label className="form-field"><span>{registerForm.type === "technical_instruction" ? text("Instruction title / reference", "Titel / referentie instructie") : text("Title / reference", "Titel / referentie")}</span><input value={registerForm.title} onChange={(event) => setRegisterForm({ ...registerForm, title: event.target.value })} /></label>
                  <label className="form-field"><span>{registerForm.type === "technical_instruction" ? text("Instruction description", "Omschrijving instructie") : text("Formal request / instruction / observation", "Formeel verzoek / instructie / observatie")}</span><textarea value={registerForm.details} onChange={(event) => setRegisterForm({ ...registerForm, details: event.target.value })} rows={5} /><DictateButton onText={(transcript) => setRegisterForm((current) => ({ ...current, details: appendDictation(current.details, transcript) }))} /></label>
                </div>
              ) : null}
              {sheetRegister ? (
                /* Delivery, Lessons Learned and Agreements have no location row (Excel v5.0, mockups 08/13/15): filed under the
                   project. Another sheet without a location row still asks which buildings the numbered record is filed under. */
                !["technical_instruction", "change_order", "delay_report", "works_ongoing", "works_completed", ...projectLevelRegisterTypes].includes(registerForm.type) ? <RecordBuildingsField id="register-buildings" buildings={buildings} value={registerBuildingIds} onChange={(next) => { setRegisterBuildingIds(next); setRegisterBuildingId(next[0] ?? registerBuildingId); setRegisterLocationNodeId(""); }} /> : null
              ) : <div className="form-grid-2">
                <RecordBuildingsField id="register-buildings" buildings={buildings} value={registerBuildingIds} onChange={(next) => { setRegisterBuildingIds(next); setRegisterBuildingId(next[0] ?? registerBuildingId); setRegisterLocationNodeId(""); }} />
                <LocationPicker id="register-location" nodes={data.locationNodes} buildingId={registerBuildingId} value={registerLocationNodeId} onChange={setRegisterLocationNodeId} requiredDepth={requiredLocationDepth} />
                {submittedRegister ? <details className="optional-text-entry register-type-switch" style={{ alignSelf: "start" }}>
                  <summary>{text("Record something else", "Iets anders vastleggen")}</summary>
                  {/* Switching format starts the other form empty. Carrying a delay's
                      baseline date into a change order is how a wrong date gets signed. */}
                  <label className="form-field"><span>{text("Register / document format", "Register / documentformaat")}</span><select value={registerForm.type} onChange={(event) => {
                    clearRegisterStaging(event.target.value);
                  }}>{Object.entries(registerNames).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                </details> : null}
                {/* A lesson learned is not tied to a spot on a drawing: struck off its form. */}
                {registerDrawings.length && registerForm.type !== "delivery" && !lessonsLearnedRegister ? (
                  <label className="form-field"><span>{text("Location on drawing", "Locatie op tekening")}</span>
                    <select value={registerDrawingId} onChange={(event) => setRegisterDrawingId(event.target.value)}>
                      <option value="">{text("No PDF selected", "Geen pdf gekozen")}</option>
                      {registerDrawings.map((drawing) => <option value={drawing.id} key={drawing.id}>{drawing.original_name}</option>)}
                    </select>
                    <button className="field-inline-link" type="button" onClick={() => switchTab("drawings")}><MapPin size={12} /> {text("Open the drawing to place a pin", "Open de tekening om een pin te plaatsen")}</button>
                  </label>
                ) : null}
              </div>}
              {controlledRegister && !sheetRegister ? (
                <label className="form-field controlled-document-deadline">
                  <span>{registerForm.type === "technical_instruction" ? text("Instruction deadline / required by", "Deadline instructie / uitvoeren uiterlijk") : text("Response / information required by", "Antwoord / informatie nodig uiterlijk")}</span>
                  <input type="date" min={editingRegisterId ? undefined : issueDate} value={registerForm.dueDate} onChange={(event) => setRegisterForm({ ...registerForm, dueDate: event.target.value })} />
                </label>
              ) : null}
              {activeRegisterPresets.length && !sheetRegister ? <div className="quick-issue-presets" aria-label={text("Choose a standard register item", "Kies een standaard registeritem")}>{activeRegisterPresets.map((preset) => <button className={registerForm.title === preset.title ? "active" : ""} type="button" onClick={() => setRegisterForm({ ...registerForm, ...preset })} key={preset.title}>{preset.title}</button>)}</div> : null}
              {sheetRegister && registerSpecForm ? (
                /* The workbook sheet of this form, row by row in its order. */
                <SpecFields
                  dateInAutoBar
                  form={registerSpecForm}
                  skip={registerSpecSkip}
                  values={registerSpecValues}
                  onChange={changeRegisterSpec}
                  text={text}
                  language={language}
                  signoff={registerSignoffNode()}
                  slots={{
                    // V5-03: the shared Location block (Form Steps & Location): drawing first, building and level follow it.
                    drawing_location: (
                      <LocationBlock id="register" client={client} files={data.files} buildings={buildings} buildingId={registerBuildingId}
                        value={registerDrawingLocation} onChange={setRegisterDrawingLocation} onPlace={placeRegisterFromDrawing} />
                    ),
                    title: <input aria-label={text("Title", "Titel")} placeholder={text("Short title", "Korte titel")} value={registerTitleEditable ? registerForm.title || registerTitleDerived : registerForm.title} maxLength={registerTitleEditable ? 120 : 160} onChange={(event) => setRegisterForm({ ...registerForm, title: event.target.value })} />,
                    description: (
                      <label className="form-field record-description-field">
                        <textarea aria-label={text("Description", "Omschrijving")} value={registerForm.details} rows={5} onChange={(event) => setRegisterForm({ ...registerForm, details: event.target.value })} />
                        <DictateButton onText={(transcript) => setRegisterForm((current) => ({ ...current, details: appendDictation(current.details, transcript) }))} />
                      </label>
                    ),
                    location: registerHasDrawingSlot ? (
                      <div className="sheet-location">
                        {registerPlaceFromDrawing ? (
                          <PlaceFromDrawing
                            building={buildings.find((building) => building.id === registerPlaceFromDrawing.buildingId)?.name ?? ""}
                            level={data.locationNodes.find((node) => node.id === registerPlaceFromDrawing.levelNodeId)?.name ?? ""}
                            onChange={() => setRegisterPlaceFromDrawing(null)} />
                        ) : <>
                        <RecordBuildingsField id="register-buildings" buildings={buildings} value={registerBuildingIds} onChange={(next) => { setRegisterBuildingIds(next); setRegisterBuildingId(next[0] ?? registerBuildingId); setRegisterLocationNodeId(""); }} />
                        <LocationPicker id="register-location" nodes={data.locationNodes} buildingId={registerBuildingId} value={registerLocationNodeId} onChange={setRegisterLocationNodeId} requiredDepth={requiredLocationDepth} />
                        </>}
                      </div>
                    ) : (
                      <LocationBlock id="register" client={client} files={data.files} buildings={buildings} buildingId={registerBuildingId}
                        value={registerDrawingLocation} onChange={setRegisterDrawingLocation} onPlace={placeRegisterFromDrawing}>
                        <RecordBuildingsField id="register-buildings" buildings={buildings} value={registerBuildingIds} onChange={(next) => { setRegisterBuildingIds(next); setRegisterBuildingId(next[0] ?? registerBuildingId); setRegisterLocationNodeId(""); }} />
                        <LocationPicker id="register-location" nodes={data.locationNodes} buildingId={registerBuildingId} value={registerLocationNodeId} onChange={setRegisterLocationNodeId} requiredDepth={requiredLocationDepth} />
                      </LocationBlock>
                    ),
                    photos: registerSheetPhotos,
                    certificate: registerForm.type === "delivery" ? (
                      <>
                        {/* Excel row 9.2: two buttons, "Take a picture" (camera) and "Add a file". */}
                        <AttachmentButtons cameraAccept="image/*" fileAccept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp,image/heic"
                          onFiles={(list) => setRegisterCertificates((current) => [...current, ...Array.from(list ?? [])])} />
                        {registerCertificates.length ? <div className="boq-preview">{registerCertificates.map((file) => <div key={`${file.name}:${file.lastModified}`}><FileText size={15} /><span>{file.name}</span><small>{Math.max(1, Math.round(file.size / 1024))} KB</small></div>)}</div> : null}
                      </>
                    ) : null,
                    attachments: (
                      <>
                        {/* Mockups 10 and 11: "Take a picture" and "Add a file"; a photo joins the photos, a document the attachments. */}
                        <AttachmentButtons
                          cameraAccept={photoAccept}
                          fileAccept={`${photoAccept},.pdf,.docx,.xlsx`}
                          hint={registerPhotos.length || registerFiles.length
                            ? text(`${registerPhotos.length} photo(s) · ${registerFiles.length} document(s) ready`, `${registerPhotos.length} foto('s) · ${registerFiles.length} document(en) klaar`)
                            : photoCaptureHint}
                          onFiles={(list) => {
                            const picked = Array.from(list ?? []);
                            const images = picked.filter((file) => file.type.startsWith("image/") || /\.heic$/i.test(file.name));
                            const documents = picked.filter((file) => !images.includes(file));
                            // START HERE "Field validation": listed file types, 20 MB each.
                            const refused = documents.filter((file) => fileProblem(file));
                            setRegisterPhotoError(refused.length
                              ? text(`Not added: ${refused.map((file) => file.name).join(", ")}. Allowed: JPG, PNG, HEIC, PDF, DOCX, XLSX up to 20 MB.`, `Niet toegevoegd: ${refused.map((file) => file.name).join(", ")}. Toegestaan: JPG, PNG, HEIC, PDF, DOCX, XLSX tot 20 MB.`)
                              : "");
                            if (documents.length) setRegisterFiles((current) => [...current, ...documents.filter((file) => !fileProblem(file))]);
                            if (images.length) {
                              const transfer = new DataTransfer();
                              images.forEach((file) => transfer.items.add(file));
                              addPhotosToStack(transfer.files, setRegisterPhotos, setRegisterPhotoError);
                            }
                          }}
                        />
                        <PhotoEvidenceList photos={registerPhotos} setPhotos={setRegisterPhotos} markupContext={{ ...markupOptions, defaultBuildingId: registerBuildingId }} />
                        {registerPhotoError ? <p className="field-error" role="alert">{registerPhotoError}</p> : null}
                        {registerFiles.length ? <div className="boq-preview">{registerFiles.map((file) => <div key={`${file.name}:${file.lastModified}`}><FileText size={15} /><span>{file.name}</span><small>{Math.max(1, Math.round(file.size / 1024))} KB</small></div>)}</div> : null}
                      </>
                    ),
                  }}
                />
              ) : delayReportRegister ? (
                /* The client's own Project Delay Report. The header above this — project,
                   location, reporter, date and time — is filled by the app, "zelfde als
                   HSE"; what follows is the delay itself, in the client's own sections. */
                <div className="record-form-sections delay-report-sections">
                  <RecordFormSection
                    number={1}
                    title={text("Delay details", "Details van de vertraging")}
                  >
                    <div className="form-grid-2">
                      <label className="form-field"><span>{text("Activity / work affected", "Activiteit / getroffen werk")}</span><select value={delayForm.activity} onChange={(event) => setDelayForm({ ...delayForm, activity: event.target.value })}><option value="">{text("Select activity / work", "Kies activiteit / werk")}</option>{delayActivities.map((option) => <option value={option.id} key={option.id}>{text(option.en, option.nl)}</option>)}</select></label>
                      {/* The duration is what moves the finish date, so it stands with the
                          dates it drives, not on the far side of the form. */}
                      <label className="form-field"><span>{text("Delay duration (calendar days)", "Duur van de vertraging (kalenderdagen)")}</span><input type="number" min="0" step="1" value={delayForm.durationDays} onChange={(event) => setDelayForm({ ...delayForm, durationDays: event.target.value, newExpectedFinishDate: delayRevisedFinishDate(delayForm.originalFinishDate, event.target.value) })} /></label>
                    </div>
                    <label className="form-field"><span>{text("Description of delay (brief)", "Omschrijving van de vertraging (kort)")}</span><textarea rows={3} maxLength={250} value={delayForm.description} onChange={(event) => setDelayForm({ ...delayForm, description: event.target.value })} placeholder={text("Describe the delay briefly.", "Beschrijf de vertraging kort.")} /><DictateButton onText={(transcript) => setDelayForm((current) => ({ ...current, description: appendDictation(current.description, transcript) }))} /></label>
                    <div className="form-grid-2 delay-choice-columns">
                      <div className="form-field">
                        <span>{text("Delay category", "Categorie van de vertraging")}</span>
                        <div className="record-action-grid">
                          {delayCategories.map((option) => (
                            <label className={`record-action-check${delayForm.categories.includes(option.id) ? " active" : ""}`} key={option.id}>
                              <input type="checkbox" checked={delayForm.categories.includes(option.id)} onChange={() => setDelayForm((current) => ({ ...current, categories: current.categories.includes(option.id) ? current.categories.filter((item) => item !== option.id) : [...current.categories, option.id] }))} />
                              {text(option.en, option.nl)}
                            </label>
                          ))}
                        </div>
                        {delayForm.categories.includes("other") ? <input className="delay-other-input" value={delayForm.categoryOther} maxLength={240} onChange={(event) => setDelayForm({ ...delayForm, categoryOther: event.target.value })} placeholder={text("Specify", "Omschrijf")} /> : null}
                      </div>
                      <div className="form-field">
                        <span>{text("Delay type", "Soort vertraging")}</span>
                        <div className="record-action-grid">
                          {delayTypes.map((option) => (
                            <label className={`record-action-check${delayForm.types.includes(option.id) ? " active" : ""}`} key={option.id}>
                              <input type="checkbox" checked={delayForm.types.includes(option.id)} onChange={() => setDelayForm((current) => ({ ...current, types: current.types.includes(option.id) ? current.types.filter((item) => item !== option.id) : [...current.types, option.id] }))} />
                              {text(option.en, option.nl)}
                            </label>
                          ))}
                        </div>
                        {delayForm.types.includes("other") ? <input className="delay-other-input" value={delayForm.typeOther} maxLength={240} onChange={(event) => setDelayForm({ ...delayForm, typeOther: event.target.value })} placeholder={text("Specify", "Omschrijf")} /> : null}
                      </div>
                    </div>
                    <div className="form-field">
                      <span>{text("Delay impact", "Impact van de vertraging")}</span>
                      <div className="record-action-grid">
                        {delayImpacts.map((option) => (
                          <label className={`record-action-check${delayForm.impacts.includes(option.id) ? " active" : ""}`} key={option.id}>
                            <input type="checkbox" checked={delayForm.impacts.includes(option.id)} onChange={() => setDelayForm((current) => ({ ...current, impacts: current.impacts.includes(option.id) ? current.impacts.filter((item) => item !== option.id) : [...current.impacts, option.id] }))} />
                            {text(option.en, option.nl)}
                          </label>
                        ))}
                      </div>
                    </div>
                  </RecordFormSection>

                  <RecordFormSection
                    number={2}
                    title={text("Delay dates", "Datums van de vertraging")}
                  >
                    <div className="form-grid-2">
                      <label className="form-field"><span>{text("Original finish date (baseline)", "Oorspronkelijke einddatum (baseline)")}</span><input type="date" value={delayForm.originalFinishDate} onChange={(event) => setDelayForm({ ...delayForm, originalFinishDate: event.target.value, newExpectedFinishDate: delayRevisedFinishDate(event.target.value, delayForm.durationDays) })} /></label>
                      {/* Calculated, never typed: two fields that can disagree about the
                          same fact are two chances to be wrong. */}
                      <label className="form-field"><span>{text("New expected finish date (revised) · calculated", "Nieuwe verwachte einddatum (herzien) · berekend")}</span><input type="date" value={delayForm.newExpectedFinishDate || delayRevisedFinishDate(delayForm.originalFinishDate, delayForm.durationDays)} readOnly /></label>
                    </div>
                  </RecordFormSection>

                  <RecordFormSection
                    number={3}
                    title={text("Status on original finish date", "Status op de oorspronkelijke einddatum")}
                  >
                    <div className="form-grid-2 named-photo-pair">
                      <div className="form-field">
                        <label className="form-field"><span>{text("Actual status on this date", "Werkelijke status op deze datum")}</span><select value={delayForm.statusOnFinishDate} onChange={(event) => setDelayForm({ ...delayForm, statusOnFinishDate: event.target.value })}><option value="">{text("Select status", "Kies status")}</option>{delayStatusOnFinishDate.map((option) => <option value={option.id} key={option.id}>{text(option.en, option.nl)}</option>)}</select></label>
                        {/* "Eventueel korte omschrijving": the status in one word, and room
                            for the sentence that explains it when one word is not enough. */}
                        <label className="form-field"><span>{text("Short description (optional)", "Korte omschrijving (optioneel)")}</span><textarea rows={2} maxLength={250} value={delayForm.statusDescription} onChange={(event) => setDelayForm({ ...delayForm, statusDescription: event.target.value })} /><DictateButton onText={(transcript) => setDelayForm((current) => ({ ...current, statusDescription: appendDictation(current.statusDescription, transcript) }))} /></label>
                      </div>
                      <NamedPhotoSlot
                        label={text("Actual photo on original finish date", "Foto op de oorspronkelijke einddatum")}
                        required
                        value={registerNamedPhotos.delay_status ?? null}
                        onChange={(photo) => setNamedPhoto("delay_status", photo)}
                        markupContext={{ ...markupOptions, defaultBuildingId: registerBuildingId }}
                        maxSizeMb={data.settings?.max_file_size_mb ?? 100}
                        defaults={{ category: "progress" }}
                      />
                    </div>
                  </RecordFormSection>

                  <RecordFormSection
                    number={4}
                    title={text("Contractor acknowledgement", "Erkenning door de aannemer")}
                  >
                    <label className="form-field"><span>{text("Proposed recovery plan (brief)", "Voorgesteld inloopplan (kort)")}</span><textarea rows={3} maxLength={250} value={delayForm.recoveryPlan} onChange={(event) => setDelayForm({ ...delayForm, recoveryPlan: event.target.value })} /><DictateButton onText={(transcript) => setDelayForm((current) => ({ ...current, recoveryPlan: appendDictation(current.recoveryPlan, transcript) }))} /></label>
                    <label className="form-field"><span>{text("Contractor representative", "Vertegenwoordiger aannemer")}</span><input style={inputWithMicStyle} list="delay-contractors" value={delayForm.contractorRepresentative} onChange={(event) => setDelayForm({ ...delayForm, contractorRepresentative: event.target.value })} placeholder={text("Enter name", "Voer naam in")} /><DictateButton style={micInputStyle} onText={(transcript) => setDelayForm((current) => ({ ...current, contractorRepresentative: appendDictation(current.contractorRepresentative, transcript) }))} /><datalist id="delay-contractors">{parties.map((party) => <option value={party.name} key={party.id} />)}</datalist></label>
                    <SignatureField
                      label={text("Signature · contractor representative", "Handtekening · vertegenwoordiger aannemer")}
                      declaration={text(
                        "By signing you acknowledge this delay and the recovery plan written above.",
                        "Met je handtekening erken je deze vertraging en het hierboven beschreven inloopplan.",
                      )}
                      hint={text("Signature, name and date are stored with the report.", "Handtekening, naam en datum worden bij het rapport bewaard.")}
                      nameSuggestion={delayForm.contractorRepresentative}
                      value={signatureFromDetails(delayForm.contractorSignedBy, delayForm.contractorSignedAt, delayForm.contractorSignatureImage)}
                      onChange={(signature) => setDelayForm({
                        ...delayForm,
                        contractorSignedBy: signature?.name ?? "",
                        contractorSignedAt: signature?.signedAt ?? "",
                        contractorSignatureImage: signature?.image ?? "",
                        contractorRepresentative: signature?.name || delayForm.contractorRepresentative,
                      })}
                    />
                  </RecordFormSection>

                  <RecordFormSection
                    number={5}
                    title={text("Completion verification", "Verificatie van de afronding")}
                  >
                    <div className="form-grid-2 named-photo-pair">
                      <div className="form-field">
                        <label className="form-field"><span>{text("Actual completed date", "Werkelijke afrondingsdatum")}</span><input type="date" value={delayForm.actualCompletedDate} onChange={(event) => setDelayForm({ ...delayForm, actualCompletedDate: event.target.value })} /></label>
                        {/* "STATUS!": a completion date on its own does not say whether the
                            recovery worked. */}
                        <label className="form-field"><span>{text("Status", "Status")}</span><select value={delayForm.completionStatus} onChange={(event) => setDelayForm({ ...delayForm, completionStatus: event.target.value })}><option value="">{text("Not completed yet", "Nog niet afgerond")}</option>{delayCompletionStatuses.map((option) => <option value={option.id} key={option.id}>{text(option.en, option.nl)}</option>)}</select></label>
                      </div>
                      <NamedPhotoSlot
                        label={text("Photo as evidence of completion", "Foto als bewijs van afronding")}
                        required={delayCompletionStarted(delayForm)}
                        hint={text("Required once this box is filled in.", "Verplicht zodra dit vak is ingevuld.")}
                        value={registerNamedPhotos.delay_completion ?? null}
                        onChange={(photo) => setNamedPhoto("delay_completion", photo)}
                        markupContext={{ ...markupOptions, defaultBuildingId: registerBuildingId }}
                        maxSizeMb={data.settings?.max_file_size_mb ?? 100}
                        defaults={{ category: "progress" }}
                      />
                    </div>
                    <label className="form-field"><span>{text("Remarks (optional)", "Opmerkingen (optioneel)")}</span><textarea rows={2} maxLength={500} value={delayForm.completionRemarks} onChange={(event) => setDelayForm({ ...delayForm, completionRemarks: event.target.value })} /><DictateButton onText={(transcript) => setDelayForm((current) => ({ ...current, completionRemarks: appendDictation(current.completionRemarks, transcript) }))} /></label>
                  </RecordFormSection>
                </div>
              ) : changeOrderRegister ? (
                /* The client's own Change Order form. A change order is a contract change,
                   so it is asked for as one: what changes, why, what exactly moves, and
                   what that does to the finish date. */
                <div className="record-form-sections change-order-sections">
                  <RecordFormSection
                    number={1}
                    title={text("Change description", "Omschrijving van de wijziging")}
                  >
                    {/* "Reason for change" is struck off: the formal request above already says why. */}
                    <div className="form-grid-2">
                      <label className="form-field"><span>{text("Change order type", "Type wijzigingsopdracht")}</span><select value={changeOrder.changeOrderType} onChange={(event) => setChangeOrder({ ...changeOrder, changeOrderType: event.target.value })}><option value="">{text("Select type", "Kies type")}</option>{changeOrderTypes.map((option) => <option value={option.id} key={option.id}>{text(option.en, option.nl)}</option>)}</select></label>
                      <label className="form-field"><span>{text("Requested by", "Aangevraagd door")}</span><input style={inputWithMicStyle} list="change-order-requesters" value={changeOrder.requestedBy} onChange={(event) => setChangeOrder({ ...changeOrder, requestedBy: event.target.value })} placeholder={text("Enter name", "Voer naam in")} /><DictateButton style={micInputStyle} onText={(transcript) => setChangeOrder((current) => ({ ...current, requestedBy: appendDictation(current.requestedBy, transcript) }))} /><datalist id="change-order-requesters">{documentIssuerOptions.map((name) => <option value={name} key={name} />)}{parties.map((party) => <option value={party.name} key={party.id} />)}</datalist></label>
                    </div>
                  </RecordFormSection>

                  <RecordFormSection
                    number={2}
                    title={text("Scope of change", "Omvang van de wijziging")}
                  >
                    <div className="record-action-grid">
                      {changeOrderScopeAreas.map((area) => (
                        <label className={`record-action-check${changeOrder.scopeAreas.includes(area.id) ? " active" : ""}`} key={area.id}>
                          <input
                            type="checkbox"
                            checked={changeOrder.scopeAreas.includes(area.id)}
                            onChange={() => setChangeOrder((current) => ({
                              ...current,
                              scopeAreas: current.scopeAreas.includes(area.id)
                                ? current.scopeAreas.filter((item) => item !== area.id)
                                : [...current.scopeAreas, area.id],
                            }))}
                          />
                          {text(area.en, area.nl)}
                        </label>
                      ))}
                    </div>
                    {changeOrder.scopeAreas.includes("other") ? (
                      <label className="form-field"><span>{text("Other · specify", "Overig · omschrijf")}</span><input style={inputWithMicStyle} value={changeOrder.scopeAreaOther} maxLength={240} onChange={(event) => setChangeOrder({ ...changeOrder, scopeAreaOther: event.target.value })} /><DictateButton style={micInputStyle} onText={(transcript) => setChangeOrder((current) => ({ ...current, scopeAreaOther: appendDictation(current.scopeAreaOther, transcript) }))} /></label>
                    ) : null}
                    {/* "Dit doe ik al bij formal request": what will change is written once, in
                        the formal request at the top of the form. */}
                    <div className="form-grid-2">
                      <NamedPhotoSlot
                        label={text("Photo (scope / reference)", "Foto (scope / referentie)")}
                        value={registerNamedPhotos.change_scope ?? null}
                        onChange={(photo) => setNamedPhoto("change_scope", photo)}
                        markupContext={{ ...markupOptions, defaultBuildingId: registerBuildingId }}
                        maxSizeMb={data.settings?.max_file_size_mb ?? 100}
                        defaults={{ category: "overview" }}
                      />
                    </div>
                  </RecordFormSection>
                </div>
              ) : controlledRegister ? null : agreementRegister ? (
                /* The client's own "Agreements Made" form, in its own four numbered
                   boxes: what was agreed, who owns it, who signs for it and — once the
                   work is done — the date and the picture that close it. */
                <div className="record-form-sections agreement-sections">
                  <RecordFormSection
                    number={1}
                    title={text("Agreement details", "Details van de afspraak")}
                  >
                    <div className="form-grid-2">
                      <label className="form-field"><span>{text("Subject / topic", "Onderwerp")}</span><input value={registerForm.title} onChange={(event) => setRegisterForm({ ...registerForm, title: event.target.value })} placeholder={text("Enter subject / topic", "Voer onderwerp in")} /></label>
                      <label className="form-field"><span>{text("Implement / execute by", "Uitvoeren uiterlijk")}</span><input type="date" value={registerForm.dueDate} onChange={(event) => setRegisterForm({ ...registerForm, dueDate: event.target.value })} /></label>
                    </div>
                    <label className="form-field"><span>{text("Description of agreement", "Omschrijving van de afspraak")}</span><textarea value={registerForm.details} onChange={(event) => setRegisterForm({ ...registerForm, details: event.target.value })} rows={5} /><DictateButton onText={(transcript) => setRegisterForm((current) => ({ ...current, details: appendDictation(current.details, transcript) }))} /></label>
                    <div className="form-grid-2">
                      <div className="form-field">
                        <span>{text("Priority", "Prioriteit")}</span>
                        <div className="quick-issue-presets">
                          {([["low", text("Low", "Laag")], ["normal", text("Medium", "Middel")], ["high", text("High", "Hoog")], ["critical", text("Critical", "Kritiek")]] as const).map(([value, label]) => (
                            <button className={agreementRecord.priority === value ? "active" : ""} type="button" onClick={() => setAgreementRecord({ ...agreementRecord, priority: value })} key={value}>{label}</button>
                          ))}
                        </div>
                      </div>
                      <NamedPhotoSlot
                        label={text("Photo / evidence (optional)", "Foto / bewijs (optioneel)")}
                        value={registerNamedPhotos.agreement_evidence ?? null}
                        onChange={(photo) => setNamedPhoto("agreement_evidence", photo)}
                        markupContext={{ ...markupOptions, defaultBuildingId: registerBuildingId }}
                        maxSizeMb={data.settings?.max_file_size_mb ?? 100}
                        defaults={{ category: "overview" }}
                      />
                    </div>
                  </RecordFormSection>

                  <RecordFormSection
                    number={2}
                    title={text("Action owner", "Eigenaar van de actie")}
                  >
                    <div className="form-grid-2">
                      <label className="form-field"><span>{text("Responsible party", "Verantwoordelijke partij")}</span><select value={registerForm.responsiblePartyId} onChange={(event) => setRegisterForm({ ...registerForm, responsiblePartyId: event.target.value })}><option value="">{text("Select party", "Kies partij")}</option>{parties.map((party) => <option value={party.id} key={party.id}>{party.name}</option>)}</select></label>
                      <div className="form-field">
                        <span>{text("Status", "Status")}</span>
                        <div className="quick-issue-presets">
                          {([["open", text("Open", "Open")], ["in_progress", text("In progress", "In uitvoering")], ["completed", text("Completed", "Afgerond")]] as const).map(([value, label]) => (
                            <button className={agreementRecord.status === value ? "active" : ""} type="button" onClick={() => setAgreementRecord({ ...agreementRecord, status: value })} key={value}>{label}</button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="form-grid-2">
                      <label className="form-field"><span>{text("Responsible person", "Verantwoordelijke persoon")}</span><input value={agreementRecord.responsiblePerson} onChange={(event) => setAgreementRecord({ ...agreementRecord, responsiblePerson: event.target.value })} placeholder={text("Enter name", "Voer naam in")} /></label>
                      <label className="form-field"><span>{text("Remarks (optional)", "Opmerkingen (optioneel)")}</span><textarea rows={3} maxLength={500} value={agreementRecord.remarks} onChange={(event) => setAgreementRecord({ ...agreementRecord, remarks: event.target.value })} /><DictateButton onText={(transcript) => setAgreementRecord((current) => ({ ...current, remarks: appendDictation(current.remarks, transcript) }))} /></label>
                    </div>
                  </RecordFormSection>

                  <RecordFormSection
                    number={3}
                    title={text("Agreement confirmation", "Bevestiging van de afspraak")}
                  >
                    <AgreementSignatureFields
                      options={agreementPartyOptions}
                      value={agreementForm}
                      onChange={setAgreementForm}
                      roleLabels={[text("Contractor representative", "Vertegenwoordiger aannemer"), text("Supervision (consultant)", "Supervisie (consultant)")]}
                    />
                  </RecordFormSection>

                  <RecordFormSection
                    number={4}
                    title={text("Completion", "Afronding")}
                  >
                    <div className="form-grid-2">
                      <label className="form-field"><span>{text("Actual completion date", "Werkelijke afrondingsdatum")}</span><input type="date" value={agreementRecord.actualCompletionDate} onChange={(event) => setAgreementRecord({ ...agreementRecord, actualCompletionDate: event.target.value })} /></label>
                      <NamedPhotoSlot
                        label={text("Photo as evidence", "Foto als bewijs")}
                        value={registerNamedPhotos.agreement_completion ?? null}
                        onChange={(photo) => setNamedPhoto("agreement_completion", photo)}
                        markupContext={{ ...markupOptions, defaultBuildingId: registerBuildingId }}
                        maxSizeMb={data.settings?.max_file_size_mb ?? 100}
                        defaults={{ category: "repair" }}
                      />
                    </div>
                    <div className="form-field">
                      <span>{text("Completion status", "Status van afronding")}</span>
                      <div className="quick-issue-presets">
                        {([["completed", text("Completed", "Afgerond")], ["partially_completed", text("Partially completed", "Deels afgerond")], ["not_completed", text("Not completed", "Niet afgerond")]] as const).map(([value, label]) => (
                          <button className={agreementRecord.completionStatus === value ? "active" : ""} type="button" onClick={() => setAgreementRecord({ ...agreementRecord, completionStatus: agreementRecord.completionStatus === value ? "" : value })} key={value}>{label}</button>
                        ))}
                      </div>
                      {/* "+ datum": a completion status without the date it was reached says
                          nothing a month later. Choosing one fills today's date unless a
                          date was already written. */}
                      {agreementRecord.completionStatus && !agreementRecord.actualCompletionDate ? (
                        <small>{text("Enter the completion date above.", "Vul hierboven de afrondingsdatum in.")}</small>
                      ) : null}
                    </div>
                    <label className="form-field"><span>{text("Remarks (optional)", "Opmerkingen (optioneel)")}</span><textarea rows={2} maxLength={500} value={agreementRecord.completionRemarks} onChange={(event) => setAgreementRecord({ ...agreementRecord, completionRemarks: event.target.value })} /><DictateButton onText={(transcript) => setAgreementRecord((current) => ({ ...current, completionRemarks: appendDictation(current.completionRemarks, transcript) }))} /></label>
                  </RecordFormSection>
                </div>
              ) : lessonsLearnedRegister ? (
                <>
                  {/* Capture, learn and improve: the client's own form, as one project
                      phase and four short questions instead of a free-text register line. */}
                  <label className="form-field"><span>{text("Project phase", "Projectfase")}</span><select value={lessonForm.projectPhase} onChange={(event) => setLessonForm({ ...lessonForm, projectPhase: event.target.value })}><option value="">{text("Choose a phase", "Kies een fase")}</option>{specLessonPhases.map((phase) => <option value={phase} key={phase}>{specLabel(phase, language)}</option>)}{lessonForm.projectPhase && !specLessonPhases.includes(lessonForm.projectPhase) ? <option value={lessonForm.projectPhase}>{(() => { const legacy = lessonProjectPhases.find((phase) => phase.id === lessonForm.projectPhase); return legacy ? text(legacy.en, legacy.nl) : lessonForm.projectPhase; })()}</option> : null}</select></label>
                  {/* "Nummeren & onder elkaar": the four questions are numbered and stacked. */}
                  <div className="numbered-question-list">
                    <label className="form-field"><span><b className="numbered-question-number" aria-hidden="true">1</b>{text("Issue", "Probleem")}</span><textarea rows={3} value={lessonForm.issue} onChange={(event) => setLessonForm({ ...lessonForm, issue: event.target.value })} /><DictateButton onText={(transcript) => setLessonForm((current) => ({ ...current, issue: appendDictation(current.issue, transcript) }))} /></label>
                    <label className="form-field"><span><b className="numbered-question-number" aria-hidden="true">2</b>{text("Cause", "Oorzaak")}</span><textarea rows={3} value={lessonForm.cause} onChange={(event) => setLessonForm({ ...lessonForm, cause: event.target.value })} /><DictateButton onText={(transcript) => setLessonForm((current) => ({ ...current, cause: appendDictation(current.cause, transcript) }))} /></label>
                    <label className="form-field"><span><b className="numbered-question-number" aria-hidden="true">3</b>{text("Solution / improvement", "Oplossing / verbetering")}</span><textarea rows={3} value={lessonForm.solution} onChange={(event) => setLessonForm({ ...lessonForm, solution: event.target.value })} /><DictateButton onText={(transcript) => setLessonForm((current) => ({ ...current, solution: appendDictation(current.solution, transcript) }))} /></label>
                    <label className="form-field"><span><b className="numbered-question-number" aria-hidden="true">4</b>{text("Expected results", "Verwacht resultaat")}</span><textarea rows={3} value={lessonForm.expectedResults} onChange={(event) => setLessonForm({ ...lessonForm, expectedResults: event.target.value })} /><DictateButton onText={(transcript) => setLessonForm((current) => ({ ...current, expectedResults: appendDictation(current.expectedResults, transcript) }))} /></label>
                  </div>
                  {/* The two pictures the client's own form marks required: the problem as
                      it was found, and the result after the improvement. A lesson nobody
                      can see is a lesson the next crew reads past. */}
                  <div className="form-grid-2 named-photo-pair">
                    <NamedPhotoSlot
                      label={text("Picture of issue", "Foto van het probleem")}
                      required
                      value={registerNamedPhotos.lesson_issue ?? null}
                      onChange={(photo) => setNamedPhoto("lesson_issue", photo)}
                      markupContext={{ ...markupOptions, defaultBuildingId: registerBuildingId }}
                      maxSizeMb={data.settings?.max_file_size_mb ?? 100}
                      defaults={{ category: "deficiency" }}
                    />
                    <NamedPhotoSlot
                      label={text("Picture of result", "Foto van het resultaat")}
                      required
                      value={registerNamedPhotos.lesson_result ?? null}
                      onChange={(photo) => setNamedPhoto("lesson_result", photo)}
                      markupContext={{ ...markupOptions, defaultBuildingId: registerBuildingId }}
                      maxSizeMb={data.settings?.max_file_size_mb ?? 100}
                      defaults={{ category: "repair" }}
                    />
                  </div>
                  {/* Follow-up: what still has to happen, who does it, and where it
                      stands — no target date, the client struck that field off the form. */}
                  <label className="form-field"><span>{text("Follow-up action", "Vervolgactie")}</span><textarea rows={2} value={lessonForm.followUpAction} onChange={(event) => setLessonForm({ ...lessonForm, followUpAction: event.target.value })} /><DictateButton onText={(transcript) => setLessonForm((current) => ({ ...current, followUpAction: appendDictation(current.followUpAction, transcript) }))} /></label>
                  <div className="form-grid-2">
                    <label className="form-field"><span>{text("Responsible person", "Verantwoordelijke")}</span><input value={lessonForm.responsiblePerson} onChange={(event) => setLessonForm({ ...lessonForm, responsiblePerson: event.target.value })} /></label>
                    <div className="form-field">
                      <span>{text("Status", "Status")}</span>
                      <div className="quick-issue-presets">
                        {([["open", text("Open", "Open")], ["in_progress", text("In progress", "In uitvoering")], ["closed", text("Closed", "Afgerond")]] as const).map(([value, label]) => (
                          <button className={lessonForm.status === value ? "active" : ""} type="button" onClick={() => setLessonForm({ ...lessonForm, status: value })} key={value}>{label}</button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                {/* A delivery, test or equipment line is judged and counted; that verdict
                    and the quantity are what the client needs in the register. */}
                {registerQuantityTypes.includes(registerForm.type) ? (
                  <div className="form-grid-2 register-outcome">
                    <div className="form-field">
                      <label htmlFor="register-outcome">{registerForm.type === "delivery" ? text("Does the delivered material comply?", "Voldoet het geleverde materiaal?") : text("Outcome", "Resultaat")}</label>
                      <div className="quick-issue-presets" id="register-outcome">
                        {([["compliant", text("Complies", "Voldoet")], ["not_compliant", text("Does not comply", "Voldoet niet")], ["partly", text("Partly · see note", "Deels · zie toelichting")]] as const).map(([value, label]) => (
                          <button className={registerOutcome === value ? "active" : ""} type="button" onClick={() => setRegisterOutcome(registerOutcome === value ? "" : value)} key={value}>{label}</button>
                        ))}
                      </div>
                    </div>
                    <div className="register-line-list">
                      {registerLines.map((line, index) => (
                        <div className="register-line" key={index}>
                          <label className="form-field"><span>{text("Quantity", "Hoeveelheid")}</span><input type="number" min="0" step="0.01" value={line.quantity} onChange={(event) => setRegisterLines((lines) => lines.map((item, position) => position === index ? { ...item, quantity: event.target.value } : item))} /></label>
                          <div className="form-field register-unit-field">
                            <label htmlFor={`register-unit-${index}`}>{text("Unit", "Eenheid")}</label>
                            <select id={`register-unit-${index}`} value={line.customUnit ? "other" : line.unit} onChange={(event) => {
                              const chosen = event.target.value;
                              setRegisterLines((lines) => lines.map((item, position) => position === index
                                ? chosen === "other" ? { ...item, unit: "", customUnit: true } : { ...item, unit: chosen, customUnit: false }
                                : item));
                            }}>
                              <option value="">{text("Choose", "Kies")}</option>
                              {deliveryUnits.map((unit) => <option value={unit} key={unit}>{unit}</option>)}
                              <option value="other">{text("Other", "Anders")}</option>
                            </select>
                            {line.customUnit ? <input aria-label={text("Other unit", "Andere eenheid")} value={line.unit} maxLength={24} onChange={(event) => setRegisterLines((lines) => lines.map((item, position) => position === index ? { ...item, unit: event.target.value } : item))} placeholder={text("Unit", "Eenheid")} /> : null}
                          </div>
                          <label className="form-field"><span>{text("Description · optional", "Omschrijving · optioneel")}</span><input style={inputWithMicStyle} value={line.description} onChange={(event) => setRegisterLines((lines) => lines.map((item, position) => position === index ? { ...item, description: event.target.value } : item))} placeholder={text("What was delivered on this line", "Wat op deze regel is geleverd")} /><DictateButton style={micInputStyle} onText={(transcript) => setRegisterLines((lines) => lines.map((item, position) => position === index ? { ...item, description: appendDictation(item.description, transcript) } : item))} /></label>
                          <button className="ui-button ui-button--quiet ui-button--md register-line-remove" type="button" disabled={registerLines.length === 1} aria-label={text("Remove this line", "Verwijder deze regel")} onClick={() => setRegisterLines((lines) => lines.filter((item, position) => position !== index))}><X size={14} /></button>
                        </div>
                      ))}
                      <button className="ui-button ui-button--secondary ui-button--md register-line-add" type="button" onClick={() => setRegisterLines((lines) => [...lines, { quantity: "", unit: "", description: "" }])}><Plus size={15} /> {text("Add a row", "Regel toevoegen")}</button>
                    </div>
                  </div>
                ) : null}
                {/* The title and the words of the record stand in the open: the client
                    crossed out the fold-out that hid them. */}
                <div className="form-grid">
                  <label className="form-field"><span>{text("Title / reference", "Titel / referentie")}</span><input value={registerForm.title} onChange={(event) => setRegisterForm({ ...registerForm, title: event.target.value })} /></label>
                  <label className="form-field"><span>{text("Details, measure or decision", "Details, maatregel of besluit")}</span><textarea value={registerForm.details} onChange={(event) => setRegisterForm({ ...registerForm, details: event.target.value })} rows={3} /><DictateButton onText={(transcript) => setRegisterForm((current) => ({ ...current, details: appendDictation(current.details, transcript) }))} /></label>
                </div>
                </>
              )}
              {controlledRegister && !sheetRegister ? <>
                {editingRegisterId ? <label className="form-field"><span>{text("Revision", "Revisie")}</span><input value={registerForm.revision} onChange={(event) => setRegisterForm({ ...registerForm, revision: event.target.value })} /></label> : null}
                {/* Who draws the document up is a choice, not always the person logged in. */}
                {submittedRegister ? (
                  <div className="form-grid-2">
                    <label className="form-field"><span>{text("Submitted by · name on the form", "Ingediend door · naam op het formulier")}</span><input style={inputWithMicStyle} value={registerForm.issuerName} onChange={(event) => setRegisterForm({ ...registerForm, issuerName: event.target.value })} placeholder={text("Name of the contractor's signatory", "Naam van de ondertekenaar bij de aannemer")} /><DictateButton style={micInputStyle} onText={(transcript) => setRegisterForm((current) => ({ ...current, issuerName: appendDictation(current.issuerName, transcript) }))} /></label>
                    <label className="form-field"><span>{text("Position", "Functie")}</span><input style={inputWithMicStyle} value={registerForm.issuerPosition} onChange={(event) => setRegisterForm({ ...registerForm, issuerPosition: event.target.value })} placeholder={text("Quality control", "Kwaliteitscontrole")} /><DictateButton style={micInputStyle} onText={(transcript) => setRegisterForm((current) => ({ ...current, issuerPosition: appendDictation(current.issuerPosition, transcript) }))} /></label>
                  </div>
                ) : null}
                {/* The party you address it to is the recipient; a second free-text name
                    next to it, plus reference fields nobody filled, are gone. */}
                <label className="form-field"><span>{text("To", "Aan")}</span><select value={registerForm.responsiblePartyId} onChange={(event) => { const party = parties.find((item) => item.id === event.target.value); setRegisterForm({ ...registerForm, responsiblePartyId: event.target.value, requestedTo: party?.name ?? "" }); }}><option value="">{text("Choose party", "Kies partij")}</option>{parties.map((party) => <option value={party.id} key={party.id}>{party.name} · {partyTypeText(party.type, text)}</option>)}</select></label>
                <details className="controlled-document-optional-attachments">
                  <summary>{text("Additional attachment notes", "Extra bijlageninformatie")}</summary>
                  <label className="form-field"><span>{text("Page count or reference (if applicable)", "Aantal pagina's of referentie (indien van toepassing)")}</span><input value={registerForm.attachments} onChange={(event) => setRegisterForm({ ...registerForm, attachments: event.target.value })} /></label>
                </details>
                <label className="ui-button ui-button--secondary ui-button--md file-button controlled-document-upload">
                  <Upload size={15} /> {registerFiles.length
                    ? text(`${registerFiles.length} document(s) selected`, `${registerFiles.length} document(en) geselecteerd`)
                    : text("Upload attachment", "Bijlage uploaden")}
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.dwg,.doc,.docx,.xls,.xlsx,.csv,.txt,image/jpeg,image/png,image/webp"
                    hidden
                    onChange={(event) => {
                      const files = Array.from(event.currentTarget.files ?? []);
                      setRegisterFiles((current) => [...current, ...files]);
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                {registerFiles.length ? <div className="boq-preview">{registerFiles.map((file) => <div key={`${file.name}:${file.lastModified}`}><FileText size={15} /><span>{file.name}</span><small>{Math.max(1, Math.round(file.size / 1024))} KB</small></div>)}</div> : null}
                {registerForm.type === "inspection_request" ? <div className="form-grid-2"><label className="form-field"><span>{text("Inspection category", "Inspectiecategorie")}</span><select value={registerForm.inspectionCategory} onChange={(event) => setRegisterForm({ ...registerForm, inspectionCategory: event.target.value })}><option value="architectural">{text("Architectural", "Architectonisch")}</option><option value="structural">{text("Structural", "Constructief")}</option><option value="mep">MEP</option><option value="testing">{text("Testing", "Testen")}</option><option value="other">{text("Other", "Overig")}</option></select></label><div className="form-grid-2"><label className="form-field"><span>{text("Ready date", "Gereeddatum")}</span><input type="date" value={registerForm.readyDate} onChange={(event) => setRegisterForm({ ...registerForm, readyDate: event.target.value })} /></label><label className="form-field"><span>{text("Ready time", "Gereedtijd")}</span><TimeField label={text("Ready time", "Gereedtijd")} value={registerForm.readyTime} onChange={(value) => setRegisterForm({ ...registerForm, readyTime: value })} /></label></div></div> : null}
                {registerForm.type === "technical_instruction" ? <details className="controlled-document-optional-impact"><summary>{text("Impact on the schedule", "Impact op de planning")}</summary><div className="form-grid-2"><label className="form-field"><span>{text("Schedule impact", "Planningimpact")}</span><select value={registerForm.scheduleImpact} onChange={(event) => setRegisterForm({ ...registerForm, scheduleImpact: event.target.value })}><option value="none">{text("None", "Geen")}</option><option value="possible">{text("Possible", "Mogelijk")}</option><option value="confirmed">{text("Confirmed", "Bevestigd")}</option><option value="unknown">{text("To be assessed", "Nog te beoordelen")}</option></select></label></div><label className="form-field"><span>{text("Impact explanation", "Toelichting impact")}</span><textarea rows={2} value={registerForm.impactExplanation} onChange={(event) => setRegisterForm({ ...registerForm, impactExplanation: event.target.value })} /><DictateButton onText={(transcript) => setRegisterForm((current) => ({ ...current, impactExplanation: appendDictation(current.impactExplanation, transcript) }))} /></label></details> : null}
                {changeOrderRegister ? (
                  <div className="record-form-sections change-order-sections">
                    <RecordFormSection
                      number={3}
                      title={text("Schedule impact", "Planningimpact")}
                    >
                      <div className="form-field">
                        <span>{text("Does this change affect the schedule?", "Heeft deze wijziging invloed op de planning?")}</span>
                        <div className="quick-issue-presets">
                          {([[true, text("Yes", "Ja")], [false, text("No", "Nee")]] as const).map(([value, label]) => (
                            <button className={changeOrder.affectsSchedule === value ? "active" : ""} type="button" onClick={() => setChangeOrder({ ...changeOrder, affectsSchedule: value })} key={String(value)}>{label}</button>
                          ))}
                        </div>
                      </div>
                      {changeOrder.affectsSchedule ? (
                        <div className="form-grid-2">
                          <label className="form-field"><span>{text("Original finish date (baseline)", "Oorspronkelijke einddatum (baseline)")}</span><input type="date" value={changeOrder.originalFinishDate} onChange={(event) => setChangeOrder({ ...changeOrder, originalFinishDate: event.target.value, newExpectedFinishDate: changeOrderFinishDate(event.target.value, changeOrder.extensionDays) })} /></label>
                          <label className="form-field"><span>{text("Extension of time (days)", "Termijnverlenging (dagen)")}</span><input type="number" min="0" step="1" value={changeOrder.extensionDays} onChange={(event) => setChangeOrder({ ...changeOrder, extensionDays: event.target.value, newExpectedFinishDate: changeOrderFinishDate(changeOrder.originalFinishDate, event.target.value) })} /></label>
                          {/* The revised date follows from the baseline and the extension, so
                              the form the contractor signs cannot contradict itself. */}
                          <label className="form-field"><span>{text("New expected finish date (revised) · calculated", "Nieuwe verwachte einddatum (herzien) · berekend")}</span><input type="date" value={changeOrder.newExpectedFinishDate || changeOrderFinishDate(changeOrder.originalFinishDate, changeOrder.extensionDays)} readOnly /></label>
                        </div>
                      ) : null}
                    </RecordFormSection>

                    <RecordFormSection
                      number={4}
                      title={text("Cost impact", "Kostenimpact")}
                    >
                      <label className="form-field"><span>{text("Does this change affect the cost?", "Heeft deze wijziging invloed op de kosten?")}</span>
                        <select value={changeOrder.costImpact} onChange={(event) => setChangeOrder({ ...changeOrder, costImpact: event.target.value })}>
                          {changeOrderCostImpacts.map((option) => <option value={option.id} key={option.id}>{text(option.en, option.nl)}</option>)}
                        </select>
                      </label>
                      <label className="form-field"><span>{text("Cost explanation (optional)", "Toelichting kosten (optioneel)")}</span><textarea rows={2} maxLength={500} value={changeOrder.costImpactExplanation} onChange={(event) => setChangeOrder({ ...changeOrder, costImpactExplanation: event.target.value })} /><DictateButton onText={(transcript) => setChangeOrder((current) => ({ ...current, costImpactExplanation: appendDictation(current.costImpactExplanation, transcript) }))} /></label>
                    </RecordFormSection>


                  </div>
                ) : null}
                {registerForm.type === "environmental_report" ? <><div className="form-grid-2"><label className="form-field"><span>{text("Period start", "Periode start")}</span><input type="date" value={registerForm.periodStart} onChange={(event) => setRegisterForm({ ...registerForm, periodStart: event.target.value })} /></label><label className="form-field"><span>{text("Period end", "Periode einde")}</span><input type="date" value={registerForm.periodEnd} onChange={(event) => setRegisterForm({ ...registerForm, periodEnd: event.target.value })} /></label></div><div className="form-grid-2"><label className="form-field"><span>{text("Lost hours", "Verloren uren")}</span><input type="number" min="0" value={registerForm.lostHours} onChange={(event) => setRegisterForm({ ...registerForm, lostHours: event.target.value })} /></label><label className="form-field"><span>{text("Reason for lost hours", "Reden verloren uren")}</span><input value={registerForm.lostHoursReason} onChange={(event) => setRegisterForm({ ...registerForm, lostHoursReason: event.target.value })} /></label></div></> : null}
              </> : null}
              {/* Site photos come before the signatures. A lesson learned has its own two named
                  pictures; a third, general photo box on it was "dubbel". */}
              {!lessonsLearnedRegister && !sheetRegister ? (
                <>
                <label className="finding-photo-capture register-photo-capture">
                  <Camera size={22} />
                  <span><strong>{registerPhotos.length ? text(`${registerPhotos.length} photos ready`, `${registerPhotos.length} foto’s klaar`) : text("Take or choose a photo", "Maak of kies een foto")}</strong><small>{photoCaptureHint}</small></span>
                  <input type="file" accept={photoAccept} capture="environment" onChange={(event) => { addPhotosToStack(event.currentTarget.files, setRegisterPhotos, setRegisterPhotoError); event.currentTarget.value = ""; }} />
                </label>
                <PhotoEvidenceList
                  photos={registerPhotos}
                  setPhotos={setRegisterPhotos}
                  markupContext={{ ...markupOptions, defaultBuildingId: registerBuildingId }}
                />
                {registerPhotoError ? <p className="field-error" role="alert">{registerPhotoError}</p> : null}
                </>
              ) : null}
              {registerSpecForm && !sheetRegister ? <SpecFields form={registerSpecForm} skip={registerSpecSkip} values={registerSpecValues} onChange={setRegisterSpec} text={text} language={language} heading={text("Specification details", "Specificatiegegevens")} /> : null}
              {/* "Overal aan het eind": the signatures close every register form — supervision
                  first, the contractor next to it. */}
              {sheetRegister ? null : registerSignoffNode()}
              <div className="record-form-actions">
              {(() => {
                // What is still missing before the save button works, in words. A disabled button
                // that does not say why is how a form gets abandoned; this mirrors the rules above.
                const registerMissing = sheetRegister ? [
                  exactLocationRequired && !registerLocationNodeId ? text("exact location", "exacte locatie") : "",
                  ...sheetRegisterMissing,
                  ...registerSpecProblems,
                ].filter(Boolean) : [
    exactLocationRequired && !registerLocationNodeId ? text("exact location", "exacte locatie") : "",
    registerTitle.length < 3 ? text("title", "titel") : "",
    controlledRegister && registerForm.details.trim().length < 3 ? text("description", "omschrijving") : "",
    controlledRegister && registerForm.type === "environmental_report"
      ? (registerForm.periodStart && registerForm.periodEnd && registerForm.periodEnd >= registerForm.periodStart ? "" : text("period", "periode"))
      : controlledRegister && registerForm.requestedTo.trim().length < 2 ? text("recipient", "ontvanger") : "",
    controlledRegister && registerForm.type === "inspection_request" && !registerForm.readyDate ? text("ready date", "gereeddatum") : "",
    controlledRegister && registerForm.type === "technical_instruction" && !registerForm.dueDate ? text("deadline", "deadline") : "",
    ...(controlledRegister && registerForm.type === "change_order" ? changeOrderMissing(changeOrder).map((item) => text(item.en, item.nl)) : []),
    !lessonFormReady ? text("lesson fields and both photos", "velden en beide foto's van de les") : "",
    ...(delayReportRegister ? [
      ...delayReportMissing(delayForm).map((item) => text(item.en, item.nl)),
      !registerNamedPhotos.delay_status ? text("photo on the original finish date", "foto op de oorspronkelijke einddatum") : "",
      delayCompletionStarted(delayForm) && !registerNamedPhotos.delay_completion ? text("completion photo", "foto van de afronding") : "",
    ] : []),
                  ...registerSpecProblems,
                ].filter(Boolean);
                return registerMissing.length ? <small className="confirm-needs"><strong>{text(`${registerMissing.length} required left`, `Nog ${registerMissing.length} verplicht`)}</strong>: {registerMissing.join(" · ")} · {text("auto-saved", "automatisch bewaard")}</small> : null;
              })()}
              {/* Mockups 01-15: Cancel and Save draft beside the one primary button, as on the Issue and HSE forms. */}
              <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => { leaveEditing(tab); setShowForm(false); }}><X size={14} /> {text("Cancel", "Annuleren")}</button>
              {!editingRegisterId ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={registerAutosave.saveNow}><Save size={14} /> {text("Save draft", "Concept opslaan")}</button> : null}
              <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || (exactLocationRequired && !registerLocationNodeId) || registerTitle.length < 3 || (sheetRegister ? sheetRegisterMissing.length > 0 : !controlledFormReady || !lessonFormReady || !delayReportFormReady) || registerSpecProblems.length > 0} onClick={registerSigning.request}>{!sheetRegister ? <Save size={15} /> : registerForm.type === "technical_instruction" ? <Send size={15} /> : <PenLine size={15} />} {/* Mockups 01-15 and Excel Form Steps: the sheet forms submit with "Sign, submit & notify"; a Technical Instruction is issued to the contractor. */}{sheetRegister ? (registerForm.type === "technical_instruction" ? text("Issue & notify contractor", "Uitgeven & aannemer melden") : text("Sign, submit & notify", "Ondertekenen, indienen & melden")) : controlledRegister ? text("Create controlled document", "Maak beheerd document") : agreementRegister ? text("Save agreement", "Afspraak opslaan") : lessonsLearnedRegister ? text("Save lesson learned", "Geleerde les opslaan") : delayReportRegister ? text("Save delay report", "Vertragingsrapport opslaan") : text("Save register item", "Registeritem opslaan")}</button>{registerSigning.dialog}
              </div>
            </RecordFormShell>
          ) : null}
          {/* The bill of quantities has nothing to do with a delivery or any other
              register item you are filling in, so it no longer sits open underneath the
              form. It stays one tap away. */}
          {/* Struck off under the delivery form: the bill of quantities is only offered once
              the form is folded away, so filling in a delivery shows the delivery alone. */}
          {registerForm.type === "delivery" && !showForm ? (
          <details className="boq-import-section">
            <summary>{text("Bill of quantities · import and progress", "Meetstaat · import en voortgang")}<span>{data.registerEntries.filter((entry) => entry.register_type === "boq").length} {text("BOQ lines", "BOQ-regels")}</span></summary>
            <div className="boq-import-card">
              <div><h2>{text("Import BOQ", "BOQ importeren")}</h2><p>{text("CSV columns: code, description, quantity, unit, unit rate, contract value, progress %. One invalid row cancels the whole import.", "CSV-kolommen: code, omschrijving, hoeveelheid, eenheid, eenheidsprijs, contractwaarde, voortgang %. Eén ongeldige regel annuleert de hele import.")}</p></div>
              <BuildingPicker id="boq-building" buildings={buildings} value={boqBuildingId} onChange={setBoqBuildingId} />
              <div className="boq-import-actions"><button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={downloadBoqCsvTemplate}><Download size={15} /> {text("Download CSV template", "Download CSV-sjabloon")}</button><label className="ui-button ui-button--secondary ui-button--md file-button"><Upload size={15} /> {text("Choose BOQ file", "Kies BOQ-bestand")}<input type="file" accept="text/csv,.csv" className="sr-only" onChange={(event) => void inspectBoqFile(event.target.files?.[0] ?? null)} /></label><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || !boqItems.length} onClick={() => void importBoq()}><PackageCheck size={15} /> {text("Import BOQ", "BOQ importeren")}</button></div>
              {boqFile ? <span className="boq-file-summary"><strong>{boqFile.name}</strong>{boqItems.length ? ` · ${boqItems.length} ${text("validated rows", "gevalideerde regels")}` : ""}</span> : null}
              {boqError ? <span className="field-error">{boqError}</span> : null}
              {boqItems.length ? <div className="boq-preview"><span>{text("First validated lines", "Eerste gevalideerde regels")}</span>{boqItems.slice(0, 5).map((item) => <div key={`${item.code}:${item.source_row}`}><strong>{item.code}</strong><span>{item.description}</span><small>{item.quantity ?? "-"} {item.unit} · {item.progress_percent}%</small></div>)}</div> : null}
            </div>
            <BoqProgressRegister
              entries={data.registerEntries.filter((entry) => entry.register_type === "boq")}
              updates={data.boqProgressUpdates}
              buildings={buildings}
              busy={busy}
              run={run}
              client={client}
            />
          </details>
          ) : null}
          {/* The grid of counts per register type is struck off under every form. */}
          {externalSubmissionIntent ? (
            <div className="operation-alert success external-submission-notice">
              <Users size={18} />
              <div>
                <strong>{text("Recording a contractor submission", "Aannemersindiening vastleggen")}</strong>
              </div>
              <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={openManagement}><ArrowLeft size={15} aria-hidden="true" /> {text("Back to Management", "Terug naar Beheer")}</button>
            </div>
          ) : null}
          <SavedRecordsFold formOpen={showForm && !focusRecordId} count={data.registerEntries.filter((entry) => inRegisterList(entry) && entry.register_type !== "boq" && (externalSubmissionIntent || !externalSubmissionRegisterTypes.includes(entry.register_type))).length} storageKey={`registers:${projectId}`}>
          <ControlledDocumentList onOpenSignoff={viewRegister} editRecord={editRegister} withdrawRecord={(entry) => withdrawRecord(registerRecord(entry))} mayEdit={mayEdit} mayWithdraw={mayWithdraw} projectId={projectId} entries={controlledEntries} buildings={buildings} locationNodes={data.locationNodes} busy={busy} currentUserName={currentUserName} focusRecordId={focusRecordId} client={client} run={run} />
          {/* A TI or CO page has its own list above; an empty second one would say there is nothing. */}
          {controlledEntries.length && isControlledDocumentType(registerListFilter) ? null : <RecordList empty={registerListFilter ? text("No records yet.", "Nog geen registraties.") : text("No additional project registers yet.", "Nog geen aanvullende projectregisters.")} start={startButton} rows={data.registerEntries.filter((entry) => inRegisterList(entry) && !isControlledDocumentType(entry.register_type) && entry.register_type !== "boq").map((entry) => {
            // The verdict and the quantity are the point of a delivery line, so the list
            // shows them instead of hiding them in the record.
            const outcome = String(entry.details?.outcome ?? "");
            const outcomeLabel = outcome === "compliant" ? text("complies", "voldoet") : outcome === "not_compliant" ? text("does not comply", "voldoet niet") : outcome === "partly" ? text("partly", "deels") : "";
            // Every line of the delivery, not only the first one.
            const quantityLabel = deliveryLinesFromDetails(entry.details).map(deliveryLineLabel).join(", ");
            // The badge follows the state of the record itself: an agreement that was completed
            // or a lesson that was closed does not keep saying "open".
            const recordState = registerState(entry);
            return {
              id: entry.id,
              facets: specFacets(recordSpec(entry as unknown as Record<string, unknown>)),
              icon: registerIcon(entry.register_type),
              title: entry.title,
              meta: [
                entry.entry_number,
                recordContextLabel(entry.building_id, entry.location_node_id, entry.building_ids),
                // In a list of one form the form's name is the page title; it is not repeated on every row (OPUS-F28).
                registerListFilter ? "" : registerNames[entry.register_type] ?? allRegisterNames[entry.register_type] ?? entry.register_type,
                quantityLabel,
                outcomeLabel,
                // An agreement without its parties and signature is unreadable in a list.
                entry.register_type === "agreement" ? agreementSummaryLine(entry.details, text) : "",
                // A delay report reads by how many days it slipped and where that puts the
                // finish date; a delay whose new date you cannot see is just bad news.
                entry.register_type === "delay_report" ? [
                  durationText((entry.details?.spec as SpecValues | undefined)?.delay_duration ?? entry.details?.delay_duration_days, (entry.details?.spec as SpecValues | undefined)?.duration_unit ?? "Days", text),
                  entry.details?.new_expected_finish_date ? `${text("revised", "herzien")} ${formatDate(String(entry.details.new_expected_finish_date), locale)}` : "",
                  entry.details?.completion_status ? text("completed", "afgerond") : "",
                ].filter(Boolean).join(" · ") : "",
                // A lesson learned reads who owns it; its follow-up status is the badge.
                entry.register_type === "lessons_learned" && entry.details?.responsible_person ? String(entry.details.responsible_person) : "",
                formatDate(entry.occurred_at, locale),
              ].filter(Boolean).join(" · "),
              status: entry.status === pendingStatus ? entry.status : statusText(recordState, text),
              tone: outcome === "not_compliant" ? "red" : statusTone(recordState),
              onOpen: () => viewRegister(entry),
              onEdit: mayEdit("register_entry", entry.status) ? () => editRegister(entry) : undefined,
              actions: <RecordReportExport client={client} projectId={projectId} recordId={entry.id} form={entry.register_type} />,
              onWithdraw: mayWithdraw("register_entry", entry.status) ? () => withdrawRecord({ kind: "register_entry", id: entry.id, code: entry.entry_number, title: entry.title, status: entry.status, meta: recordContextLabel(entry.building_id, entry.location_node_id, entry.building_ids), description: String(entry.details?.description ?? "") }) : undefined,
            };
          })} focusRecordId={focusRecordId} />}
          </SavedRecordsFold>
          {lessonsLearnedRegister ? <SharedLessons client={client} organizationId={organizationId} projectId={projectId} /> : null}
        </section>
      ) : null}

      {/* Works ongoing, works completed and delays: the day log as the page's form, the
          recorded days as its list — the same page every other record module is. */}
      {tab === "daily" ? (
        <section className="operation-panel">
          {showForm ? <RenderSlot render={dailyForms.renderDayLog} input={{
            focus: dayLogFocus,
            todayFor: dayLogTodayFor,
            close: () => setShowForm(false),
            openModule: (module: "inspections" | "findings" | "ncr" | "hse") => switchTab(module),
            openWorkforce: () => switchTab("workforce"),
          }} /> : null}
          <SavedRecordsFold formOpen={showForm} count={(data.dailyWork ?? []).length} storageKey={`daily:${projectId}`}>
          <DailyWorkRegister
            records={data.dailyWork ?? []}
            dayReports={data.dayReports ?? []}
            buildings={buildings}
            view={dailyWorkView}
            onViewChange={(view) => openDailyWork(view)}
            onOpen={(record, title, meta) => setViewedRecord(dailyRecord(record, title, meta))}
            start={startButton}
          />
          </SavedRecordsFold>
        </section>
      ) : null}

      {/* The Workforce register: today's count as the page's form, the counted days below. */}
      {tab === "workforce" ? (
        <section className="operation-panel">
          <RenderSlot render={dailyForms.renderWorkforce} input={{ close: () => switchTab("home") }} />
          {/* G09: a report link names one workforce row, a search result the day itself; the day it belongs to is the record that is shown. */}
          <RecordList focusRecordId={workforceDays.find((day) => day.key === focusRecordId || day.entryIds.includes(focusRecordId))?.key ?? ""} empty={text("No workforce recorded yet.", "Nog geen bezetting vastgelegd.")} rows={workforceDays.map((day) => ({
            id: day.key,
            icon: Users,
            title: day.headcount === 1 ? text("1 person on site", "1 persoon op de bouwplaats") : text(`${day.headcount} people on site`, `${day.headcount} personen op de bouwplaats`),
            meta: [
              day.recordNumber,
              day.date,
              buildings.find((building) => building.id === day.buildingId)?.name ?? "",
              day.visitors ? text(`${day.visitors} visitor(s)`, `${day.visitors} bezoeker(s)`) : "",
              day.signedBy ? `${text("signed by", "ondertekend door")} ${day.signedBy}` : "",
            ].filter(Boolean).join(" · "),
            status: day.signedBy ? text("Signed", "Ondertekend") : text("Counted", "Geteld"),
            tone: day.signedBy ? "green" : "",
            // G08: the workforce record (one day report's headcount) has Export and Export data too.
            actions: day.recordNumber && day.headcount > 0 ? <RecordReportExport client={client} projectId={projectId} recordId={day.recordNumber} form="workforce" /> : undefined,
          }))} />
        </section>
      ) : null}

      {tab === "visual" ? <VisualEvidenceWorkspace data={data} projectId={projectId} buildingId={buildingId} buildingName={buildingName} buildings={buildings} reportId={reportId} parties={parties} client={client} busy={busy} run={run} initialFindingId={visualFindingId} initialFileId={visualFileId || (data.files.some((file) => file.id === focusRecordId) ? focusRecordId : "")} onInitialFileConsumed={() => { setVisualFileId(""); clearFocusedRecord?.(); }} initialFiles={initialCameraFiles} onInitialFilesConsumed={onInitialCameraFilesConsumed} start360Upload={visual360Intent || focusRecordId === "upload-360"} onStart360UploadConsumed={() => { setVisual360Intent(false); clearFocusedRecord?.(); }} /> : null}

      {tab === "documents" ? <ProjectDocumentsHome key={focusRecordId} focusRecordId={focusRecordId} data={data} client={client} organizationId={organizationId} projectId={projectId} projectName={projectName} parties={parties} reportId={reportId} buildingId={buildingId} buildings={buildings} busy={busy} run={run} openDrawings={() => switchTab("drawings")} openFiles={() => switchTab("assets")} openRegisters={(recordId) => recordId ? openProjectArea("registers", recordId) : switchTab("registers")} createDocument={() => openTask("registers", true)} /> : null}

      {tab === "drawings" ? <DrawingWorkspace data={data} projectId={projectId} buildingId={buildingId} buildings={buildings} client={client} busy={busy} run={run} initialFindingId={drawingFindingId} initialInspectionId={drawingInspectionId} initialDrawingId={focusRecordId} pendingRecord={pendingRecordPin} onPlaceRecordPin={onPlaceRecordPin} onOpenLinkedRecord={(recordType, recordId) => {
        // The pin points at one record, so the module opens on that record, not on its list.
        openProjectArea(recordType === "registration" ? "daily" : recordType === "hse_event" ? "hse" : recordType === "observation" ? "findings" : recordType === "inspection" ? "inspections" : recordType === "visual" ? "visual" : "registers", recordId);
      }} /> : null}

      {tab === "tools" ? <FieldTools openRecord={(recordId) => openProjectArea("registers", recordId)} data={data} projectId={projectId} buildingId={buildingId} buildings={buildings} parties={parties} reportId={reportId} currentUserName={currentUserName} client={client} busy={busy} run={run} /> : null}

      {/* V5-01 · Word §2.1: the Workspace Photos tile opens the Photos form itself (mockup 01); the library is one tap away. */}
      {tab === "files" && showPhotoForm ? (
        <PhotoRecordForm client={client} projectId={projectId} organizationId={organizationId} buildings={buildings} defaultBuildingId={buildingId} reportId={reportId}
          files={data.files} locationNodes={data.locationNodes} maxFileSizeMb={data.settings?.max_file_size_mb ?? 20} currentUserName={currentUserName} busy={busy} run={run}
          folderId={(forBuildingId) => existingMediaFolderId(text("Daily progress", "Dagvoortgang"), forBuildingId)} syncNow={syncQueuedEvidenceNow}
          close={() => { setPhotoFormOpen(false); switchTab("home"); }} openLibrary={() => setPhotoFormOpen(false)} />
      ) : null}
      {tab === "files" && !showPhotoForm ? (
          <MediaLibraryWorkspace mode="photos" organizationId={organizationId} focusRecordId={focusRecordId} markPhotoIssue={(fileId) => { setVisualFileId(fileId); switchTab("visual"); }} data={data} projectId={projectId} buildingId={buildingId} buildingName={buildingName} buildings={buildings} reportId={reportId} client={client} busy={busy} run={run} initialFiles={initialCameraFiles} onInitialFilesConsumed={() => { setPhotoFormOpen(false); onInitialCameraFilesConsumed?.(); }} open360Upload={() => { setVisual360Intent(true); setTab("visual"); }} openRecord={(recordTab, recordId) => openProjectArea(recordTab as Parameters<typeof openProjectArea>[0], recordId)}
            headerAction={<button className="ui-button ui-button--primary ui-button--md" type="button" onClick={() => setPhotoFormOpen(true)}><Plus size={15} aria-hidden="true" /> {text("New photo record", "Nieuwe fotoregistratie")}</button>} />
      ) : null}

      {tab === "assets" ? <MediaLibraryWorkspace mode="assets" focusRecordId={focusRecordId} organizationId={organizationId} data={data} projectId={projectId} buildingId={buildingId} buildingName={buildingName} buildings={buildings} reportId={reportId} client={client} busy={busy} run={run} open360Upload={() => { setVisual360Intent(true); setTab("visual"); }} markPhotoIssue={(fileId) => { setVisualFileId(fileId); switchTab("visual"); }} openRecord={(recordTab, recordId) => openProjectArea(recordTab as Parameters<typeof openProjectArea>[0], recordId)} /> : null}
    </>
  );
}

function BoqProgressRegister({
  entries,
  updates,
  buildings,
  busy,
  run,
  client,
}: {
  entries: OperationSnapshot["registerEntries"];
  updates: OperationSnapshot["boqProgressUpdates"];
  buildings: BuildingOption[];
  busy: boolean;
  run: (operation: () => Promise<unknown>, success: string) => Promise<boolean>;
  client: SupabaseClient;
}) {
  const { locale, text } = useLanguage();
  const [active, setActive] = useState<string | null>(null);
  const [progress, setProgress] = useState("0");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  if (!entries.length) return null;
  return (
    <section className="controlled-document-register">
      <div className="controlled-document-register-heading">
        <div><h2>{text("Update BOQ lines with dated evidence", "Werk BOQ-regels bij met gedateerd bewijs")}</h2></div>
        <span>{entries.length} {text("lines", "regels")}</span>
      </div>
      <div className="record-stack">
        {entries.map((entry) => {
          const details = entry.details ?? {};
          const latest = updates.find((update) => update.register_entry_id === entry.id);
          const currentProgress = Number(latest?.progress_percent ?? details.progress_percent ?? 0);
          const building = (entry.building_ids?.length ? entry.building_ids : entry.building_id ? [entry.building_id] : [])
            .map((id) => buildings.find((item) => item.id === id)?.name)
            .filter(Boolean).join(" · ") || text("Project-wide", "Projectbreed");
          return (
            <article className="controlled-document-card" key={entry.id}>
              <div className="controlled-document-card-main">
                <div>
                  <span className="record-number">{String(details.code ?? entry.entry_number)} · {building}</span>
                  <h3>{String(details.description ?? entry.title)}</h3>
                  <p>{String(details.quantity ?? "—")} {String(details.unit ?? "")} · {text("contract value", "contractwaarde")} {String(details.contract_value ?? "—")}</p>
                  <small>{currentProgress}%{latest ? ` · ${formatDate(latest.recorded_at, locale)} · ${latest.note}` : ""}</small>
                </div>
                <span className={`task-status ui-status-badge ${currentProgress >= 100 ? "ui-status-badge--green" : ""}`}>{currentProgress}%</span>
              </div>
              <div className="finding-actions">
                <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => {
                  setActive(active === entry.id ? null : entry.id);
                  setProgress(String(currentProgress));
                  setQuantity(latest?.quantity_completed == null ? "" : String(latest.quantity_completed));
                  setNote("");
                }}><TrendingUp size={15} aria-hidden="true" /> {text("Record progress", "Voortgang vastleggen")}</button>
              </div>
              {active === entry.id ? (
                <div className="inline-transition issue-progress-form">
                  <div className="form-grid-2">
                    <label className="form-field"><span>{text("Progress percentage", "Voortgangspercentage")}</span><input type="number" min="0" max="100" step="0.1" value={progress} onChange={(event) => setProgress(event.target.value)} /></label>
                    <label className="form-field"><span>{text("Completed quantity", "Uitgevoerde hoeveelheid")}</span><input type="number" min="0" step="0.01" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
                  </div>
                  <label className="form-field"><span>{text("Measurement / evidence note", "Meet- / bewijsnotitie")}</span><textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} /><DictateButton onText={(transcript) => setNote((current) => appendDictation(current, transcript))} /></label>
                  <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || Number(progress) < 0 || Number(progress) > 100 || note.trim().length < 2} onClick={() => void run(
                    () => recordBoqProgress(client, {
                      registerEntryId: entry.id,
                      progressPercent: Number(progress),
                      quantityCompleted: quantity ? Number(quantity) : null,
                      note,
                    }),
                    text(`BOQ progress recorded.`, `BOQ-voortgang vastgelegd.`),
                  ).then((okay) => { if (okay) { setActive(null); setNote(""); } })}><Save size={15} aria-hidden="true" /> {text("Save dated progress", "Sla gedateerde voortgang op")}</button>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** What a disabled save button is waiting for, in words; nothing when the form is complete. */
/**
 * Section 8 of the issue and HSE screens. "Client / contractor / supervision" is who has to
 * act; the name is written once beneath it. A name that matches a colleague in the app still
 * assigns the record to that colleague, so their notification keeps working.
 */
function StillNeeded({ items }: { items: string[] }) {
  const { text } = useLanguage();
  // The form's own checks and the workbook's rules can name the same field twice ("category", "Category"): list it once.
  const missing = items.filter(Boolean).filter((item, index, all) => !all.some((other, otherIndex) => otherIndex > index && other.toLowerCase() === item.toLowerCase()));
  return missing.length ? <small className="confirm-needs"><strong>{text(`${missing.length} required left`, `Nog ${missing.length} verplicht`)}</strong>: {missing.join(" · ")} · {text("auto-saved", "automatisch bewaard")}</small> : null;
}

function ControlledDocumentList({ entries, buildings, locationNodes, busy, currentUserName, focusRecordId = "", client, run, projectId, onOpenSignoff, editRecord, withdrawRecord, mayEdit, mayWithdraw }: {
  entries: OperationSnapshot["registerEntries"];
  /** For the sign-off history printed with each document. */
  projectId: string;
  buildings: BuildingOption[];
  locationNodes: OperationSnapshot["locationNodes"];
  busy: boolean;
  currentUserName: string;
  /** The register item the action centre pointed at. */
  focusRecordId?: string;
  client: SupabaseClient;
  run: (operation: () => Promise<unknown>, success: string) => Promise<boolean>;
  /** V5-07: a Change Order or TI opens its sign-off (Submit, PM approval / return, acknowledge) in the record dialog. */
  onOpenSignoff?: (entry: RegisterEntry) => void;
  /** Editing and withdrawing need the form of this page; Management only reads the list. */
  editRecord?: (entry: RegisterEntry) => void;
  withdrawRecord?: (entry: RegisterEntry) => void;
  mayEdit?: (kind: ManagedRecordKind, status: string) => boolean;
  mayWithdraw?: (kind: ManagedRecordKind, status: string) => boolean;
}) {
  const { language, locale, text } = useLanguage();
  const [active, setActive] = useState<string | null>(null);
  const [historyActive, setHistoryActive] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [response, setResponse] = useState({
    decision: "approved",
    comments: "",
    respondentName: currentUserName,
    respondentPosition: "",
    respondentCompany: "CODECO N.V.",
  });
  /** The recipient's handwritten signature on the formal response; the server stamps who captured it. */
  const [responseSignature, setResponseSignature] = useState<HandwrittenSignature | null>(null);
  const decisions = [
    ["approved", text("Approved", "Goedgekeurd")],
    ["conditionally_approved", text("Conditionally approved", "Voorwaardelijk goedgekeurd")],
    ["approved_with_comments", text("Approved with comments", "Goedgekeurd met opmerkingen")],
    ["clarification_needed", text("Clarification needed", "Verduidelijking nodig")],
    ["correct_and_resubmit", text("Correct and resubmit", "Corrigeren en opnieuw indienen")],
    ["rejected", text("Rejected", "Afgewezen")],
    ["acknowledged", text("Acknowledged", "Ontvangst bevestigd")],
    ["completed", text("Completed / closeout", "Voltooid / afsluiting")],
  ];

  /** The announcement the contractor gets; the PDF or Word file is the attachment. */
  const contractorMessage = (entry: OperationSnapshot["registerEntries"][number]) => {
    const details = entry.details ?? {};
    return [
      `${entry.entry_number} · ${typeText(entry.register_type, text)}`,
      `${String(details.project_number ?? "")} · ${String(details.project_name ?? "")}`.trim(),
      entry.title,
      String(details.description ?? ""),
      details.requested_to ? `${text("To", "Aan")}: ${String(details.requested_to)}` : "",
      entry.due_at ? `${text("Required by", "Uiterlijk")}: ${formatDate(entry.due_at, locale)}` : "",
      `${text("Issued by", "Opgemaakt door")}: ${String(details.signed_by || details.issued_by || currentUserName)}`,
    ].filter(Boolean).join("\n");
  };

  useRecordFocus(focusRecordId, entries.some((entry) => entry.id === focusRecordId));
  if (!entries.length) return null;
  const searchable = entries.length > searchableFrom;
  const query = searchable ? search.trim() : "";
  const shownEntries = entries.filter((entry) => entry.id === focusRecordId || matchesWords(query, entry.entry_number, entry.title, String(entry.details?.description ?? "")));
  return (
    <section className="controlled-document-register">
      {/* A list of one form is already named by its page. */}
      {entries.some((entry) => entry.register_type !== entries[0].register_type) ? <div className="controlled-document-register-heading"><div><h2>{text("Formal client documents", "Formele klantdocumenten")}</h2><p>RFI · RFA · WIR · TI · CO · ER</p></div><span>{entries.length} {text("documents", "documenten")}</span></div> : null}
      {searchable ? <div className="record-list-tools"><ListSearch value={search} onChange={setSearch} /></div> : null}
      <div className="record-stack">
        {!shownEntries.length ? <NothingFound searched /> : null}
        {shownEntries.map((entry) => {
          const details = entry.details ?? {};
          const entryBuildingName = (entry.building_ids?.length ? entry.building_ids : entry.building_id ? [entry.building_id] : [])
            .map((id) => buildings.find((building) => building.id === id)?.name)
            .filter(Boolean).join(" · ") || text("Project-wide", "Projectbreed");
          const entryLocation = locationBreadcrumb(locationNodes, entry.location_node_id);
          const responseData = details.response && typeof details.response === "object" && !Array.isArray(details.response) ? details.response as Record<string, unknown> : {};
          // Every recorded decision, oldest first. Falls back to the single current
          // response for records answered before the history log shipped.
          const responseHistory = (Array.isArray(details.response_history)
            ? details.response_history.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item))
            : Object.keys(responseData).length ? [responseData] : []);
          const attachmentFiles = Array.isArray(details.attachment_files)
            ? details.attachment_files.filter((file): file is Record<string, unknown> => Boolean(file) && typeof file === "object" && !Array.isArray(file))
            : [];
          const entryWaiting = isPendingRecordId(entry.id);
          return <article className={`controlled-document-card ${entryWaiting ? "record-waiting" : ""} ${focusRecordId === entry.id ? "record-focused" : ""}`} id={recordAnchorId(entry.id)} key={entry.id}>
            {entryWaiting ? <p className="record-waiting-note"><WifiOff size={14} /> {text("Saved on this device. Number follows after sending.", "Opgeslagen op dit apparaat. Nummer volgt na verzending.")}</p> : null}
            <div className="controlled-document-card-main"><div><span className="record-number">{entry.entry_number} · {typeText(entry.register_type, text)}</span><h3>{entry.title}</h3><p>{String(details.description ?? "")}</p><small>{entryBuildingName}{entryLocation ? ` → ${entryLocation}` : ""} · {formatDate(entry.occurred_at, locale)}{entry.due_at ? ` · ${text("due", "uiterlijk")} ${formatDate(entry.due_at, locale)}` : ""}{responseData.decision ? ` · ${codeText(String(responseData.decision), text)}` : ""}</small></div><span className={`task-status ui-status-badge ${statusBadgeClass(entry.status)}`}>{statusText(entry.status, text)}</span></div>
            <div className="finding-actions" hidden={entryWaiting}>
            {!["closed", "cancelled"].includes(entry.status) ? <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => { setActive(active === entry.id ? null : entry.id); const recipientAnswers = entry.register_type === "technical_instruction" || entry.register_type === "change_order"; setResponse({ decision: recipientAnswers ? "acknowledged" : "approved", comments: "", respondentName: recipientAnswers ? "" : currentUserName, respondentPosition: "", respondentCompany: recipientAnswers ? String(details.requested_to ?? "") : "CODECO N.V." }); setResponseSignature(null); }}><FileCheck2 size={15} /> {text("Record formal response", "Leg formeel antwoord vast")}</button> : null}
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => setHistoryActive((current) => current === entry.id ? null : entry.id)}><Archive size={15} /> {historyActive === entry.id ? text("Hide record", "Dossier inklappen") : text("Open record & history", "Open dossier & historie")}</button>
            <MoreActions>
            {onOpenSignoff && (entry.register_type === "change_order" || entry.register_type === "technical_instruction") ? (
              <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => onOpenSignoff(entry)}><PenLine size={15} aria-hidden="true" /> {entry.register_type === "change_order" ? text("Sign-off & approval", "Ondertekening en goedkeuring") : text("Sign-off", "Ondertekening")}</button>
            ) : null}
            {editRecord && mayEdit?.("register_entry", entry.status) ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => editRecord(entry)}><Pencil size={15} aria-hidden="true" /> {text("Edit", "Bewerken")}</button> : null}
            {/* The message that announces the document; the formal PDF or Word file stays the attachment. */}
            <button className="whatsapp-button" type="button" onClick={() => openWhatsApp(contractorMessage(entry))}><MessageCircle size={16} /> {text("Send to contractor", "Naar aannemer sturen")}</button>
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => openSms(contractorMessage(entry))}><Smartphone size={15} /> {text("Send as SMS", "Als SMS sturen")}</button>
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => openEmail(contractorMessage(entry))}><Mail size={15} /> {text("Send as email", "Als e-mail sturen")}</button>
            <small className="more-actions-caption">{text("This form", "Dit formulier")}</small>
            <ReportDownloadButtons disabled={busy} onDownloadPdf={async () => { const history = await recordHistory(client, projectId, entry.id, language); const { downloadControlledDocumentPdf } = await import("@/lib/reports/controlled-document-pdf"); await downloadControlledDocumentPdf(entry, history); }} onDownloadWord={async () => { const history = await recordHistory(client, projectId, entry.id, language); const { downloadControlledDocumentDocx } = await import("@/lib/reports/controlled-document-docx"); await downloadControlledDocumentDocx(entry, history); }} />
            <small className="more-actions-caption">{text("Report from the template", "Rapport uit het sjabloon")}</small>
            <RecordReportExport client={client} projectId={projectId} recordId={entry.id} form={entry.register_type} />
            {withdrawRecord && mayWithdraw?.("register_entry", entry.status) ? <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => withdrawRecord(entry)}><Ban size={15} aria-hidden="true" /> {text("Withdraw", "Intrekken")}</button> : null}
            </MoreActions></div>
            {historyActive === entry.id ? <section className="controlled-document-history">
              <div><span>{text("Created / issued", "Aangemaakt / uitgegeven")}</span><strong>{formatDate(entry.occurred_at, locale)}</strong><small>{String(details.issuer_name ?? details.issued_by ?? currentUserName)} · {String(details.issuer_company ?? "CODECO N.V.")}</small></div>
              <div><span>{text("Current status", "Huidige status")}</span><strong>{statusText(entry.status, text)}</strong><small>{responseData.decision ? `${text("Decision", "Besluit")}: ${codeText(String(responseData.decision), text)}` : text("No formal decision recorded yet", "Nog geen formeel besluit vastgelegd")}</small></div>
              {(() => {
                const signatures = controlledDocumentSignatures(entry);
                const state = documentSignatureState(entry);
                const stateLabel = state === "acknowledged" ? text("Acknowledged", "Bevestigd") : state === "issued" ? text("Issued · awaiting acknowledgement", "Uitgegeven · wacht op bevestiging") : text("Not signed yet", "Nog niet ondertekend");
                return <div className="controlled-history-signatures">
                  <span>{text("Signatures", "Handtekeningen")}</span>
                  <strong>{stateLabel}</strong>
                  <small>{text("Issuer", "Uitgever")}: {signatures.issuer.signed ? `${signatures.issuer.name} · ${signatures.issuer.signedAt}` : text("not signed", "niet ondertekend")}</small>
                  <small>{text("Recipient", "Ontvanger")}: {signatures.recipient.signed ? `${signatures.recipient.name} · ${signatures.recipient.signedAt}${signatures.recipient.onDevice && signatures.recipient.capturedBy ? ` · ${text("signed on the device of", "getekend op het toestel van")} ${signatures.recipient.capturedBy}` : ""}` : text("not signed", "niet ondertekend")}</small>
                </div>;
              })()}
              <div className="controlled-history-description"><span>{text("Complete content", "Volledige inhoud")}</span><p>{String(details.description ?? details.request ?? details.instruction ?? text("No description supplied.", "Geen omschrijving ingevoerd."))}</p></div>
              {(() => {
                // The workbook fields of a TI / CO with its linked records, including the exact document
                // revision it refers to and whether that revision is still the one to use (F11).
                const form = entry.register_type in specForms ? entry.register_type as SpecFormKey : null;
                const spec = (details.spec ?? null) as SpecValues | null;
                if (!form || !spec) return null;
                const facts = specFacts(form, spec, language, { translate: (value) => specLabel(value, language) });
                return (
                  <div className="controlled-history-spec">
                    <SpecLinkChips links={specLinks(form, spec, language)} text={text} />
                    {facts.length ? <dl className="record-spec-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : null}
                  </div>
                );
              })()}
              {entry.register_type === "change_order" ? <div className="controlled-history-description controlled-history-change-order"><span>{text("Change order", "Wijzigingsopdracht")}</span>{changeOrderSummary(details, text).map((row) => <p key={row.label}><strong>{row.label}:</strong> {row.value}</p>)}</div> : null}
              {attachmentFiles.length ? <div className="controlled-history-attachments"><span>{text("Uploaded attachments", "Geüploade bijlagen")}</span>{attachmentFiles.map((file, index) => {
                const fileId = String(file.file_id ?? "");
                const filename = String(file.name ?? `${text("Attachment", "Bijlage")} ${index + 1}`);
                return <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || !fileId} onClick={() => void run(() => openProjectFile(client, fileId, filename), text(`${filename} opened.`, `${filename} geopend.`))} key={`${fileId}:${index}`}><FolderOpen size={15} /> {filename}</button>;
              })}</div> : <div className="controlled-history-attachments empty"><span>{text("Uploaded attachments", "Geüploade bijlagen")}</span><small>{text("No uploaded attachment is linked to this record.", "Aan dit dossier is geen geüploade bijlage gekoppeld.")}</small></div>}
              <div className="controlled-history-timeline">
                <span>{text("Complete decision history", "Volledige besluithistorie")}</span>
                {responseHistory.length ? <ol>
                  {responseHistory.map((item, index) => (
                    <li key={String(item.idempotency_key ?? item.responded_at ?? index)}>
                      <b className={`decision-dot ${String(item.decision ?? "")}`} />
                      <div>
                        <strong>{decisions.find(([value]) => value === item.decision)?.[1] ?? String(item.decision ?? text("Response", "Reactie")).replaceAll("_", " ")}</strong>
                        <small>{String(item.respondent_name ?? item.respondentName ?? text("Recorded reviewer", "Vastgelegde reviewer"))}{item.respondent_company || item.respondentCompany ? ` · ${String(item.respondent_company ?? item.respondentCompany)}` : ""}{item.responded_at ? ` · ${formatDate(String(item.responded_at), locale)}` : ""}</small>
                        <p>{String(item.comments ?? item.comment ?? "")}</p>
                      </div>
                    </li>
                  ))}
                </ol> : <small>{text("No formal decision has been recorded yet.", "Er is nog geen formeel besluit vastgelegd.")}</small>}
              </div>
            </section> : null}
            {active === entry.id ? <div className="inline-transition controlled-response-form">
              <div className="form-grid-2"><label className="form-field"><span>{text("Decision / response code", "Besluit / antwoordcode")}</span><select value={response.decision} onChange={(event) => setResponse({ ...response, decision: event.target.value })}>{decisions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label className="form-field"><span>{text("Respondent name", "Naam respondent")}</span><input value={response.respondentName} onChange={(event) => setResponse({ ...response, respondentName: event.target.value })} /></label></div>
              <div className="form-grid-2"><label className="form-field"><span>{text("Position", "Functie")}</span><input value={response.respondentPosition} onChange={(event) => setResponse({ ...response, respondentPosition: event.target.value })} /></label><label className="form-field"><span>{text("Company", "Bedrijf")}</span><input value={response.respondentCompany} onChange={(event) => setResponse({ ...response, respondentCompany: event.target.value })} /></label></div>
              <label className="form-field"><span>{text("Formal comments / remarks", "Formele opmerkingen")}</span><textarea rows={3} value={response.comments} onChange={(event) => setResponse({ ...response, comments: event.target.value })} /><DictateButton onText={(transcript) => setResponse((current) => ({ ...current, comments: appendDictation(current.comments, transcript) }))} /></label>
              {(() => {
                // A document the issuer has signed is acknowledged by the recipient in writing.
                const issued = Boolean(entry.signature_image || details.signature_image);
                const needsSignature = issued && entry.register_type === "technical_instruction" && response.decision === "acknowledged";
                const issuerName = String(entry.signed_by ?? details.signed_by ?? "").trim().toLowerCase();
                const sameAsIssuer = Boolean(issuerName) && response.respondentName.trim().toLowerCase() === issuerName;
                const signatureReady = !responseSignature || (response.respondentPosition.trim().length >= 2 && !sameAsIssuer);
                return <>
                  {issued ? <SignatureField
                    label={text("Signature · recipient", "Handtekening · ontvanger")}
                    declaration={text("By signing you acknowledge receipt of this document.", "Met je handtekening bevestig je de ontvangst van dit document.")}
                    hint={needsSignature ? text("Required to acknowledge a technical instruction.", "Vereist om een technische instructie te bevestigen.") : text("Optional.", "Optioneel.")}
                    nameSuggestion={response.respondentName}
                    value={responseSignature}
                    onChange={(signature) => { setResponseSignature(signature); if (signature?.name) setResponse((current) => ({ ...current, respondentName: signature.name })); }}
                  /> : null}
                  {responseSignature && sameAsIssuer ? <p className="field-error" role="alert">{text("The recipient cannot be the issuer of the document.", "De ontvanger kan niet de uitgever van het document zijn.")}</p> : null}
                  {responseSignature && response.respondentPosition.trim().length < 2 ? <p className="field-error" role="alert">{text("Fill in the position of the person signing.", "Vul de functie in van wie tekent.")}</p> : null}
                  <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || response.respondentName.trim().length < 2 || response.comments.trim().length < 2 || (needsSignature && !responseSignature) || !signatureReady} onClick={() => void run(() => respondToControlledDocument(client, entry.id, { ...response, signatureImage: responseSignature?.image ?? null }), text(`${entry.entry_number} response stored in the audit trail.`, `Antwoord op ${entry.entry_number} in de auditgeschiedenis opgeslagen.`)).then((okay) => { if (okay) { setActive(null); setResponseSignature(null); } })}><Check size={15} aria-hidden="true" /> {text("Confirm response", "Antwoord bevestigen")}</button>
                </>;
              })()}
            </div> : null}
          </article>;
        })}
      </div>
    </section>
  );
}

/**
 * Photos waiting to be saved. With `captions` every photo also gets the short text that
 * explains what it shows; the file name alone means nothing in a report.
 */
function StoredPhotoThumbnail({ client, file }: { client: SupabaseClient; file: FileRecord }) {
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    // A small shared preview, not the camera original (see lib/images/thumbnail.ts).
    void loadProjectThumbnailUrl(client, file.id).then((url) => {
      if (active) setSource(url);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [client, file.id]);
  if (failed || !file.mime_type.startsWith("image/")) return <span className="record-photo-fallback"><FolderOpen size={17} /></span>;
  // Private object URLs cannot pass through the Next image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return source ? <img src={source} alt={file.original_name} loading="lazy" onError={() => setFailed(true)} /> : <span className="record-photo-fallback"><Loader2 className="spin" size={16} /></span>;
}

/**
 * Shows every stored photo that belongs to one record, so evidence is visible from
 * the record itself. Thumbnails are fetched only after the user opens the strip:
 * a register of a hundred findings would otherwise start hundreds of secure
 * downloads on first paint.
 */
function RecordPhotoStrip({ data, client, kind, recordId, resolver, buildings, projectId, busy, run, openPhotoMarking }: { data: OperationSnapshot; client: SupabaseClient; kind: FileOriginKind; recordId: string; resolver?: FileOriginResolver; buildings: BuildingOption[]; projectId: string; busy: boolean; run: (operation: () => Promise<unknown>, success: string) => Promise<boolean>; openPhotoMarking?: (fileId: string) => void }) {
  const { text } = useLanguage();
  const [open, setOpen] = useState(false);
  /** The photo whose own screen is open, the same screen the library opens. */
  const [openFileId, setOpenFileId] = useState("");
  const ownResolver = useMemo(() => resolver ?? createFileOriginResolver(data), [resolver, data]);
  const files = filesForRecord(data, kind, recordId, ownResolver);
  const openFile = files.find((file) => file.id === openFileId) ?? null;
  if (!files.length) return null;
  const label = files.some((file) => !file.mime_type?.startsWith("image/")) ? `${files.length} ${text(files.length === 1 ? "file" : "files", files.length === 1 ? "bestand" : "bestanden")}` : `${files.length} ${text(files.length === 1 ? "linked photo" : "linked photos", files.length === 1 ? "gekoppelde foto" : "gekoppelde foto's")}`;
  return (
    <div className="record-photo-strip" role="group" aria-label={text("Photos linked to this record", "Foto's gekoppeld aan deze registratie")}>
      <header>
        <button className="record-photo-toggle" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <Camera size={15} /> <span>{label}</span>
        </button>
      </header>
      {open ? (
        <div>
          {files.slice(0, 12).map((file) => (
            <button type="button" onClick={() => setOpenFileId(file.id)} title={file.original_name} key={file.id}>
              <StoredPhotoThumbnail client={client} file={file} />
            </button>
          ))}
        </div>
      ) : null}
      {openFile ? (
        <StoredPhotoDetail
          data={data}
          buildings={buildings}
          file={openFile}
          client={client}
          busy={busy}
          run={run}
          projectId={projectId}
          close={() => setOpenFileId("")}
          openMarking={openPhotoMarking}
        />
      ) : null}
    </div>
  );
}

/**
 * The step straight after submitting: a record that a contractor must act on is sent to
 * that contractor here, without first looking it up in the list below.
 */
function SubmittedRecordShare({ finding, scope, projectName, projectCode, buildingName, contractorName, busy, share, close }: {
  finding: Finding;
  scope: "issue" | "ncr";
  projectName: string;
  projectCode: string;
  buildingName: string;
  contractorName: string;
  busy: boolean;
  share: (finding: Finding) => Promise<{ shareId: string; url: string; expiresAt: string } | null>;
  close: () => void;
}) {
  const { locale, text } = useLanguage();
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState("");
  const heading = scope === "ncr"
    ? text("NCR issued · send it to the contractor", "NCR uitgegeven · stuur hem naar de aannemer")
    : text("Issue recorded · send it to the responsible party", "Issue vastgelegd · stuur het naar de verantwoordelijke partij");
  const message = (shared: { url: string; expiresAt: string }) => [
    `${scope === "ncr" ? "CODECO NCR" : "CODECO werkpunt"} ${finding.finding_number}`,
    `${projectCode} · ${projectName}${buildingName ? ` · ${buildingName}` : ""}`,
    finding.title,
    `Deadline: ${formatDate(finding.due_at, locale)}`,
    "",
    scope === "ncr"
      ? "Open de NCR, vul de voorgestelde correctieve actie in en stuur die terug:"
      : "Open de volledige breakdown, bronfoto en antwoordknoppen zonder account:",
    shared.url,
    `Link geldig tot ${formatDate(shared.expiresAt, locale)}.`,
  ].join("\n");
  const createLink = async () => {
    setCreating(true);
    setFeedback("");
    const created = await share(finding);
    if (created) setLink({ url: created.url, expiresAt: created.expiresAt });
    setCreating(false);
  };
  return (
    <section className="submitted-record-share" aria-label={heading}>
      <header>
        <span><Link2 size={18} /></span>
        <div>
          <strong>{heading}</strong>
          <small>{finding.finding_number} · {finding.title}{contractorName ? ` · ${contractorName}` : ""}</small>
        </div>
        <button type="button" aria-label={text("Close", "Sluiten")} onClick={close}><X size={16} /></button>
      </header>
      {scope === "ncr" ? <p>{text("The contractor opens the link without an account and proposes the corrective action. CODECO verifies and closes.", "De aannemer opent de link zonder account en stelt de corrigerende maatregel voor. CODECO verifieert en sluit.")}</p> : null}
      {link ? (
        <>
          <label><span>{text("Secure link · expires", "Beveiligde link · vervalt")} {formatDate(link.expiresAt, locale)}</span><input readOnly value={link.url} onFocus={(event) => event.currentTarget.select()} /></label>
          {feedback ? <p className="external-share-feedback" role="status">{feedback}</p> : null}
          <div className="submitted-record-share-actions">
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => void copyToClipboard(link.url).then(() => setFeedback(text("Link copied.", "Link gekopieerd."))).catch((error) => setFeedback(userFacingError(error, text)))}><Copy size={16} /> {text("Copy link", "Kopieer link")}</button>
            <button className="whatsapp-button" type="button" onClick={() => openWhatsApp(message(link))}><MessageCircle size={17} /> {text("Open WhatsApp and send", "Open WhatsApp en stuur")}</button>
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => openSms(message(link))}><Smartphone size={16} /> {text("Send as SMS", "Als SMS sturen")}</button>
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => openEmail(message(link))}><Mail size={16} /> {text("Send as email", "Als e-mail sturen")}</button>
          </div>
        </>
      ) : (
        <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || creating} onClick={() => void createLink()}>
          {creating ? <Loader2 className="spin" size={16} /> : <MessageCircle size={16} />}
          {scope === "ncr" ? text("Send to contractor", "Naar aannemer sturen") : text("Send to external party", "Stuur naar externe partij")}
        </button>
      )}
    </section>
  );
}

function FindingList({ data, client, run, findings, progressUpdates, visualAnnotations, externalShareLinks, currentUserId, projectId, projectName, projectCode, buildings, locationNodes, currentUserName, resolveUserName, parties, busy, focusRecordId = "", transition, decide, recordProgress, share, revoke, linkVisual, linkDrawing, openPhotoMarking, viewRecord, editRecord, withdrawRecord, mayEdit, mayWithdraw, emptyText, start }: {
  data: OperationSnapshot;
  start?: React.ReactNode;
  client: SupabaseClient;
  run: (operation: () => Promise<unknown>, success: string) => Promise<boolean>;
  findings: Finding[];
  progressUpdates: OperationSnapshot["findingProgressUpdates"];
  visualAnnotations: OperationSnapshot["visualAnnotations"];
  externalShareLinks: NonNullable<OperationSnapshot["externalShareLinks"]>;
  /** Who is looking: an assigned finding may be moved on by its assignee. */
  currentUserId: string;
  projectId: string;
  projectName: string;
  projectCode: string;
  buildings: BuildingOption[];
  locationNodes: OperationSnapshot["locationNodes"];
  currentUserName: string;
  /** Turns the stored verifier id into the name that belongs on the QC signature line. */
  resolveUserName: (userId: string | null) => string;
  parties: ProjectParty[];
  busy: boolean;
  /** The finding the action centre pointed at, so it is the one in front of the user. */
  focusRecordId?: string;
  transition: (finding: Finding, nextStatus: string, note: string, finalMeasure: string, correction: string, verificationSignedBy: string, verificationSignatureImage: string, verification?: QualityControlVerification) => Promise<boolean>;
  /** Verify or return an issue through the Close / Verify / Approve dialog; the note lands in the sign-off log. */
  decide: (finding: Finding, decision: IssueDecision) => Promise<boolean>;
  recordProgress: (finding: Finding, progressPercent: number, disposition: "validated" | "to_be_corrected" | "alternative_solution", note: string) => Promise<boolean>;
  share: (finding: Finding) => Promise<{ shareId: string; url: string; expiresAt: string } | null>;
  revoke: (shareId: string) => Promise<boolean>;
  linkVisual: (finding: Finding) => void;
  linkDrawing: (finding: Finding) => void;
  /** Opens the screen where problems are marked on a photo, on the photo that was tapped. */
  openPhotoMarking?: (fileId: string) => void;
  viewRecord: (finding: Finding) => void;
  editRecord: (finding: Finding) => void;
  withdrawRecord: (finding: Finding) => void;
  mayEdit: (kind: ManagedRecordKind, status: string) => boolean;
  mayWithdraw: (kind: ManagedRecordKind, status: string, assignedUserId?: string | null) => boolean;
  /** What the list says when nothing is in it. */
  emptyText: string;
}) {
  const { language, locale, text } = useLanguage();
  const [findingFilter, setFindingFilter] = useState<SpecFacetFilter>({});
  const [search, setSearch] = useState("");
  const permissions = useProjectPermissions();
  const statusLabels = language === "en" ? findingStatusLabelsEnglish : findingStatusLabels;
  const fileOriginResolver = useMemo(() => createFileOriginResolver(data), [data]);
  const [active, setActive] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [measure, setMeasure] = useState("");
  /** What the contractor proposes to do, as on the client's own NCR form. */
  const [correction, setCorrection] = useState("");
  /** Sending a repair back: the issue whose return form is open, and the reason the contractor will read. */
  const [returning, setReturning] = useState<string | null>(null);
  /** The Verify / Return dialog of an issue (not an NCR, which has its own quality-control box). */
  const [decision, setDecision] = useState<{ findingId: string; action: "verify" | "return" } | null>(null);
  const [returnReason, setReturnReason] = useState("");
  /** The written signature under the Quality Control / Verification box, required to
   * close an NCR — the client's own form marks that box "Signature *". */
  const [verificationSignature, setVerificationSignature] = useState<HandwrittenSignature | null>(null);
  /**
   * The rest of that box, as the client's own form asks for it: whether the issue is
   * resolved, the day the re-inspection was carried out, what was observed, the comments
   * the verifier signs for and the job that verifier holds.
   */
  const [verification, setVerification] = useState({
    issueResolved: true,
    inspectionDate: "",
    remarks: "",
    comments: "",
    position: "",
  });
  const emptyVerification = { issueResolved: true, inspectionDate: "", remarks: "", comments: "", position: "" };
  const [progressActive, setProgressActive] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState("0");
  const [progressDisposition, setProgressDisposition] = useState<"validated" | "to_be_corrected" | "alternative_solution">("to_be_corrected");
  const [progressNote, setProgressNote] = useState("");
  const [creatingShareFor, setCreatingShareFor] = useState<string | null>(null);
  const [externalShare, setExternalShare] = useState<{ findingId: string; shareId: string; url: string; expiresAt: string } | null>(null);
  const [revokeConfirmId, setRevokeConfirmId] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState("");
  const next: Record<string, string> = { open: "in_progress", assigned: "in_progress", reopened: "in_progress", in_progress: "ready_for_verification", ready_for_verification: "closed" };
  const noteChoices: Record<string, string[]> = {
    in_progress: [text("Follow-up has started.", "Opvolging is gestart."), text("Responsible party has started the repair.", "Verantwoordelijke partij is met herstel gestart.")],
    ready_for_verification: [text("Repair completed; ready for CODECO verification.", "Herstel uitgevoerd; gereed voor CODECO-verificatie."), text("Required work completed and evidence added.", "Vereist werk uitgevoerd en bewijs toegevoegd.")],
    closed: [text("Repair inspected and accepted.", "Herstel geïnspecteerd en akkoord."), text("Finding verified against the approved requirement.", "Bevinding getoetst aan de goedgekeurde eis en akkoord.")],
  };
  const measureChoices = [
    text("Defect repaired according to the approved drawing.", "Gebrek hersteld volgens de goedgekeurde tekening."),
    text("Work completed and the area cleaned.", "Werk afgerond en de werkzone schoongemaakt."),
    text("Unsafe condition corrected and control measure applied.", "Onveilige situatie gecorrigeerd en beheersmaatregel toegepast."),
  ];
  const createShare = async (finding: Finding) => {
    setCreatingShareFor(finding.id);
    setShareFeedback("");
    const result = await share(finding);
    if (result) setExternalShare({ findingId: finding.id, ...result });
    setCreatingShareFor(null);
  };
  useRecordFocus(focusRecordId, findings.some((finding) => finding.id === focusRecordId));
  const findingBuildingName = (finding: Finding) => (finding.building_ids?.length ? finding.building_ids : [finding.building_id])
    .map((id) => buildings.find((building) => building.id === id)?.name)
    .filter(Boolean).join(" · ");
  /**
   * The signature lines of the client's NCR form. "QC verification" is the person the
   * database recorded as verifier, never the person who happens to download the file.
   */
  const ncrContext = (finding: Finding, recordBuildingName: string) => ({
    projectName,
    projectCode,
    buildingName: recordBuildingName,
    // The person who drew the NCR up, as it was stored with the record. Never the person
    // who happens to download the form.
    issuerName: finding.issue_management?.issued_by || currentUserName,
    signatureImage: finding.issue_management?.signature_image ?? null,
    responsiblePartyName: parties.find((party) => party.id === finding.responsible_party_id)?.name ?? "",
    verifierName: resolveUserName(finding.verified_by),
  });
  /** Asked where it was tapped: the panel of a new link and the row of an active one each confirm in their own place. */
  const revokeControl = (key: string, shareId: string) => revokeConfirmId === key ? (
    <div className="revoke-share-confirm">
      <small>{text("The sent link stops immediately.", "De verstuurde link stopt direct.")}</small>
      <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setRevokeConfirmId(null)}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button>
      <button className="ui-button ui-button--danger ui-button--md" type="button" disabled={busy} onClick={() => void revoke(shareId).then((okay) => {
        if (!okay) return;
        setRevokeConfirmId(null);
        if (externalShare?.shareId === shareId) setExternalShare(null);
      })}><Ban size={15} aria-hidden="true" /> {text("Confirm revoke", "Intrekken bevestigen")}</button>
    </div>
  ) : (
    <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => setRevokeConfirmId(key)}><Ban size={15} aria-hidden="true" /> {text("Revoke link", "Link intrekken")}</button>
  );
  const externalMessage = (finding: Finding, shared: { url: string; expiresAt: string }) => [
    `CODECO werkpunt ${finding.finding_number}`,
    `${projectCode} · ${projectName}${findingBuildingName(finding) ? ` · ${findingBuildingName(finding)}` : ""}`,
    finding.title,
    `Deadline: ${formatDate(finding.due_at, locale)}`,
    "",
    "Open de volledige breakdown, bronfoto en antwoordknoppen zonder account:",
    shared.url,
    `Link geldig tot ${formatDate(shared.expiresAt, locale)}.`,
  ].join("\n");
  const findingFacets = findings.map((finding) => specFacets(recordSpec(finding as unknown as Record<string, unknown>)));
  const searchable = findings.length > searchableFrom;
  const query = searchable ? search.trim() : "";
  const shownFindings = findings.filter((finding, index) => finding.id === focusRecordId || (matchesSpecFacets(findingFacets[index], findingFilter)
    && matchesWords(query, finding.finding_number, finding.title, finding.description, findingBuildingName(finding), finding.issue_management?.responsible_person)));
  return (
    <div className="record-stack">
      {findings.length > 1 ? <div className="record-list-tools">
        {searchable ? <ListSearch value={search} onChange={setSearch} /> : null}
        <SpecFacetFilterBar foldable id="finding-facets" labels={{ status: text("Status on the form", "Status in formulier") }} facets={findingFacets} value={findingFilter} onChange={setFindingFilter} shown={shownFindings.length} />
      </div> : null}
      {findings.length === 0 ? <div className="empty-list-state record-list-empty"><span>{emptyText}</span>{start}</div> : null}
      {findings.length > 0 && !shownFindings.length ? <NothingFound searched={Boolean(query)} /> : null}
      {shownFindings.map((finding) => {
        // The database rule, so the screen offers only the step this role can actually take: the
        // assignee or a finding manager moves a finding on; closing and reopening may also be done
        // by whoever holds the verify permission. Anything else would only end in a refusal after
        // the whole verification form, signature included, had been filled in.
        const mayStep = (status: string | undefined) => Boolean(status) && (
          (Boolean(currentUserId) && finding.assigned_user_id === currentUserId)
          || permissions.can("findings.manage")
          || (["closed", "reopened"].includes(String(status)) && permissions.can("findings.verify"))
        );
        const nextStatus = mayStep(next[finding.status]) ? next[finding.status] : undefined;
        const latestProgress = progressUpdates.find((item) => item.finding_id === finding.id);
        const visualAnnotation = visualAnnotations.find((item) => item.finding_id === finding.id && item.status === "active");
        const drawingPin = data.drawingPins.find((pin) => pin.linked_record_type === "observation" && pin.linked_record_id === finding.id && pin.status === "active");
        const issue = finding.issue_management ?? {};
        const recordBuildingName = findingBuildingName(finding);
        const recordLocation = locationBreadcrumb(locationNodes, finding.location_node_id);
        const activeExternalShares = externalShareLinks.filter((item) =>
          item.source_type === "finding"
          && item.source_id === finding.id
          && !item.revoked_at
          && new Date(item.expires_at).getTime() > Date.now()
        );
        const waitingToBeSent = isPendingRecordId(finding.id);
        return (
          <article className={`finding-card ${waitingToBeSent ? "record-waiting" : ""} ${focusRecordId === finding.id ? "record-focused" : ""}`} id={recordAnchorId(finding.id)} key={finding.id}>
            {waitingToBeSent ? (
              <p className="record-waiting-note">
                <WifiOff size={14} />
                {text("Saved on this device. Number, deadline and contractor link follow after sending.", "Opgeslagen op dit apparaat. Nummer, deadline en aannemerslink volgen na verzending.")}
              </p>
            ) : null}
            <div className="finding-card-main"><div><span className="finding-card-line"><span className="record-number">{finding.finding_number}{finding.finding_type === "ncr" ? " · NCR" : ""}</span><span className={`record-severity ${finding.severity}`}>{finding.finding_type === "ncr" ? text("Severity", "Ernst") : text("Priority", "Prioriteit")}: {severityText(finding.severity, text)}</span></span><h3>{finding.title}</h3><p>{finding.description}</p>{issue.action_steps ? <p className="finding-required-action"><strong>{text("Required action:", "Vereiste actie:")}</strong> {issue.action_steps}</p> : null}{issue.immediate_actions?.length || issue.immediate_action_other ? <p className="finding-immediate-action"><strong>{text("Already done:", "Al gedaan:")}</strong> {[...(issue.immediate_actions ?? []).map((action) => optionText(immediateActionsTaken, action, text)), issue.immediate_action_other ?? ""].filter(Boolean).join(" · ")}</p> : null}<small>{[issue.issue_category, issue.root_cause ? `${text("cause", "oorzaak")}: ${optionText(recordRootCauses, issue.root_cause, text)}` : "", issue.responsible_person].filter(Boolean).join(" · ")}{[issue.issue_category, issue.root_cause, issue.responsible_person].some(Boolean) ? " · " : ""}{recordBuildingName}{recordLocation ? ` → ${recordLocation}` : ""} · Deadline {formatDate(finding.due_at, locale)}{latestProgress ? ` · ${text("progress", "voortgang")} ${latestProgress.progress_percent}% · ${codeText(latestProgress.disposition, text)}` : ""}{finding.verified_at ? ` · ${text("verified", "geverifieerd")} ${formatDate(finding.verified_at, locale)}` : ""}</small></div><span className={`task-status ui-status-badge ${statusBadgeClass(finding.status)}`}>{statusLabels[finding.status] ?? finding.status}</span></div>
            <div className="finding-actions" hidden={waitingToBeSent}>
              <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => viewRecord(finding)}><Eye size={16} /> {text("View", "Bekijken")}</button>
              {nextStatus ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => { if (nextStatus === "closed" && finding.finding_type !== "ncr") { setDecision({ findingId: finding.id, action: "verify" }); return; } setReturning(null); setProgressActive(null); setActive(active === finding.id ? null : finding.id); setNote(""); setMeasure(""); setCorrection(""); setVerification({ ...emptyVerification }); setVerificationSignature(null); }}><ClipboardCheck size={15} aria-hidden="true" /> {nextStatus === "closed" ? finding.finding_type === "ncr" ? text("Quality control · resolve", "Kwaliteitscontrole · afsluiten") : text("Verify", "Verifiëren") : nextStatus === "ready_for_verification" ? text("Mark repair ready", "Herstel gereedmelden") : finding.finding_type === "ncr" ? text("Record contractor answer", "Antwoord aannemer vastleggen") : text("Update status", "Status bijwerken")}</button> : null}

              <MoreActions>
                {finding.status === "ready_for_verification" && permissions.can("findings.verify") ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => { if (finding.finding_type !== "ncr") { setDecision({ findingId: finding.id, action: "return" }); return; } setActive(null); setProgressActive(null); setReturning(returning === finding.id ? null : finding.id); setReturnReason(""); }}><Undo2 size={15} aria-hidden="true" /> {text("Return for correction", "Terug voor correctie")}</button> : null}
                {mayEdit("finding", finding.status) ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => editRecord(finding)}><Pencil size={16} /> {text("Edit", "Bewerken")}</button> : null}
                {visualAnnotation || permissions.can("files.manage") ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => linkVisual(finding)}><Camera size={16} /> {visualAnnotation ? text("View photo marker", "Bekijk fotomarker") : finding.finding_type === "ncr" ? text("Mark on photo", "Markeer op foto") : text("Mark on photo / 360°", "Markeer op foto / 360°")}</button> : null}
                {drawingPin || permissions.can("files.manage") ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => linkDrawing(finding)}><MapPin size={16} /> {drawingPin ? text("View on drawing", "Bekijk op tekening") : text("Place on drawing", "Plaats op tekening")}</button> : null}
                {permissions.can("findings.create") ? <button className="external-party-button" type="button" disabled={busy || creatingShareFor === finding.id} onClick={() => void createShare(finding)}>
                  {creatingShareFor === finding.id ? <Loader2 className="spin" size={17} /> : <MessageCircle size={17} />}
                  <span><strong>{text("Send to external party", "Stuur naar externe partij")}</strong><small>{text("WhatsApp link · no account needed", "WhatsApp-link · geen account nodig")}</small></span>
                </button> : null}
                {!["closed", "cancelled", "rejected"].includes(finding.status) && permissions.can("findings.manage") ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => { setActive(null); setReturning(null); setProgressActive(progressActive === finding.id ? null : finding.id); setProgressPercent(String(latestProgress?.progress_percent ?? 0)); setProgressDisposition(latestProgress?.disposition ?? issue.disposition ?? "to_be_corrected"); }}><TrendingUp size={15} aria-hidden="true" /> {text("Record inspection progress", "Inspectievoortgang vastleggen")}</button> : null}
                <small className="more-actions-caption">{text("This form", "Dit formulier")}</small>
                <ReportDownloadButtons disabled={busy} onDownloadPdf={async () => { const signoffHistory = await recordHistory(client, projectId, finding.id, language); const { downloadNcrPdf } = await import("@/lib/reports/ncr-pdf"); await downloadNcrPdf(finding, latestProgress, { ...ncrContext(finding, recordBuildingName), signoffHistory }); }} onDownloadWord={async () => { const signoffHistory = await recordHistory(client, projectId, finding.id, language); const { downloadNcrDocx } = await import("@/lib/reports/ncr-docx"); await downloadNcrDocx(finding, latestProgress, { ...ncrContext(finding, recordBuildingName), signoffHistory }); }} />
                <small className="more-actions-caption">{text("Report from the template", "Rapport uit het sjabloon")}</small>
                <RecordReportExport client={client} projectId={projectId} recordId={finding.id} form={finding.finding_type === "ncr" ? "ncr" : "issue"} />
                {mayWithdraw("finding", finding.status, finding.assigned_user_id) ? <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => withdrawRecord(finding)}><Ban size={15} aria-hidden="true" /> {text("Withdraw", "Intrekken")}</button> : null}
              </MoreActions>
            </div>
            {/* The three signed boxes of the client's NCR form, in the order of the form:
                what the engineer recommends, what the contractor proposes, what quality
                control decided. */}
            {finding.finding_type === "ncr" ? (
              <details className="ncr-form-details" open={focusRecordId === finding.id || finding.status === "ready_for_verification"}>
              <summary>{text("Recommended action, contractor's answer and quality control", "Aanbevolen actie, antwoord aannemer en kwaliteitscontrole")}</summary>
              <section className="ncr-form-boxes" aria-label={text("Non-conformance report boxes", "Vakken van het non-conformance report")}>
                <div>
                  <span>{text("Recommended action by engineer", "Aanbevolen actie door de ingenieur")}</span>
                  <strong>{issue.recommended_action ? { rework: text("Rework", "Opnieuw uitvoeren"), repair: text("Repair", "Herstellen"), alternative: text("Alternative solution", "Alternatieve oplossing") }[issue.recommended_action] : text("Not chosen", "Niet gekozen")}</strong>
                  <p>{issue.recommended_action_detail || issue.action_steps || text("No instruction recorded.", "Geen instructie vastgelegd.")}</p>
                  {/* Who drew the NCR up stands on the record itself, next to the written
                      signature of the engineer who issued it. */}
                  <small>{text("Drawn up by", "Opgesteld door")}: {issue.issued_by || text("not recorded", "niet vastgelegd")}</small>
                  {issue.signature_image ? (
                    // A stored signature is a data URL, which the image optimizer cannot take.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="record-signature-proof" src={issue.signature_image} alt={text(`Signature of ${issue.signed_by ?? ""}`, `Handtekening van ${issue.signed_by ?? ""}`)} />
                  ) : null}
                  <small>{issue.signed_by ? text(`Signed by ${issue.signed_by} · ${formatDate(issue.signed_at ?? null, locale)}`, `Ondertekend door ${issue.signed_by} · ${formatDate(issue.signed_at ?? null, locale)}`) : text("Not signed", "Niet ondertekend")}</small>
                  {issue.signed_position ? <small>{text("Position", "Functie")}: {issue.signed_position}</small> : null}
                </div>
                <div className={finding.proposed_correction ? "answered" : ""}>
                  <span>{text("Proposed corrective action by contractor", "Voorgestelde correctieve actie door de aannemer")}</span>
                  <p>{finding.proposed_correction || (activeExternalShares.length
                    ? text("Waiting for the contractor's answer through the sent link.", "Wacht op het antwoord van de aannemer via de verstuurde link.")
                    : text("No contractor answer yet.", "Nog geen antwoord van de aannemer."))}</p>
                  {/* The name the contractor typed under the correction is the signature. */}
                  {finding.proposed_correction && issue.correction_signature_image ? (
                    // The signature the contractor wrote through the shared link.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="record-signature-proof" src={issue.correction_signature_image} alt={text(`Signature of ${issue.correction_signed_by ?? ""}`, `Handtekening van ${issue.correction_signed_by ?? ""}`)} />
                  ) : null}
                  {finding.proposed_correction ? <small>{issue.correction_signed_by
                    ? text(`Signed by ${issue.correction_signed_by} · ${formatDate(issue.correction_signed_at ?? null, locale)}`, `Ondertekend door ${issue.correction_signed_by} · ${formatDate(issue.correction_signed_at ?? null, locale)}`)
                    : text("Recorded without a name", "Vastgelegd zonder naam")}</small> : null}
                </div>
                <div className={finding.status === "closed" ? "answered" : ""}>
                  <span>{text("Quality control / verification", "Kwaliteitscontrole / verificatie")}</span>
                  {/* "Issue resolved" is what the verifier signed for, not what the status
                      column happens to say: an NCR can be closed on a solution that only
                      partly worked, and the client's own form has a box for exactly that. */}
                  <strong>{issue.qc_issue_resolved === false
                    ? text("Issue not resolved", "Afwijking niet opgelost")
                    : finding.status === "closed" || issue.qc_issue_resolved
                    ? text("Issue resolved", "Afwijking opgelost")
                    : text("Not checked yet", "Nog niet gecontroleerd")}</strong>
                  <p>{finding.final_measure || text("No verified close-out yet.", "Nog geen geverifieerde afsluiting.")}</p>
                  {issue.qc_inspection_date ? <small>{text("Date of QC inspection", "Datum QC-inspectie")}: {formatDate(issue.qc_inspection_date, locale)}</small> : null}
                  {issue.qc_remarks ? <small>{text("Remarks / observations:", "Opmerkingen / waarnemingen:")} {issue.qc_remarks}</small> : null}
                  {issue.verification_comments ? <small>{text("Verification comments:", "Verificatiecommentaar:")} {issue.verification_comments}</small> : null}
                  {issue.remarks ? <small>{text("Remarks:", "Opmerkingen:")} {issue.remarks}</small> : null}
                  {/* The written signature under the Quality Control / Verification box,
                      next to the drawn signatures on the other two boxes of this form. */}
                  {issue.verification_signature_image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="record-signature-proof" src={issue.verification_signature_image} alt={text(`Signature of ${issue.verification_signed_by ?? ""}`, `Handtekening van ${issue.verification_signed_by ?? ""}`)} />
                  ) : null}
                  {finding.status === "closed" ? <small>{issue.verification_signed_by
                    ? text(`Signed by ${issue.verification_signed_by} · ${formatDate(issue.verification_signed_at ?? null, locale)}`, `Ondertekend door ${issue.verification_signed_by} · ${formatDate(issue.verification_signed_at ?? null, locale)}`)
                    : text("Recorded without a signature", "Vastgelegd zonder handtekening")}</small> : null}
                  {issue.verification_signed_position ? <small>{text("Position", "Functie")}: {issue.verification_signed_position}</small> : null}
                </div>
              </section>
              </details>
            ) : null}
            <RecordPhotoStrip data={data} client={client} kind="finding" recordId={finding.id} resolver={fileOriginResolver} buildings={buildings} projectId={projectId} busy={busy} run={run} openPhotoMarking={openPhotoMarking} />
            {activeExternalShares.length ? (
              <section className="active-external-shares" aria-label={text("Active external links", "Actieve externe links")}>
                <header><Link2 size={16} /><span><strong>{text(`${activeExternalShares.length} active external link${activeExternalShares.length === 1 ? "" : "s"}`, `${activeExternalShares.length} actieve externe link${activeExternalShares.length === 1 ? "" : "s"}`)}</strong><small>{text("The link is shown once. Revoke it here.", "De link wordt één keer getoond. Trek hem hier in.")}</small></span></header>
                {activeExternalShares.map((shared) => (
                  <div className="active-external-share-row" key={shared.id}>
                    <span><strong>{text("Expires", "Vervalt")} {formatDate(shared.expires_at, locale)}</strong><small>{text(`${shared.view_count} view${shared.view_count === 1 ? "" : "s"}`, `${shared.view_count} keer bekeken`)}</small></span>
                    {revokeControl(shared.id, shared.id)}
                  </div>
                ))}
              </section>
            ) : null}
            {externalShare?.findingId === finding.id ? (
              <section className="external-share-preflight" aria-label={text("External party link ready", "Link voor externe partij klaar")}>
                <div className="external-share-preflight-heading"><span><Link2 size={18} /></span><div><strong>{text("Ready to send · recipient needs no account", "Klaar om te sturen · ontvanger heeft geen account nodig")}</strong><small>{text("Only this workpoint and its evidence are shared.", "Alleen dit werkpunt en het bijbehorende bewijs worden gedeeld.")}</small></div><button type="button" aria-label={text("Close external link panel", "Sluit extern-linkpaneel")} onClick={() => setExternalShare(null)}><X size={16} /></button></div>
                <ul>
                  <li>{text("Contractor sees: project, building, location, priority, deadline, photo.", "Aannemer ziet: project, gebouw, locatie, prioriteit, deadline, foto.")}</li>
                  <li>{text("Can report completion or a problem with one tap.", "Kan met één tik gereedmelden of een probleem terugmelden.")}</li>
                  <li>{text("Can take and attach a correction photo directly.", "Kan direct een correctiefoto maken en meesturen.")}</li>
                </ul>
                <label><span>{text("Secure link · expires", "Beveiligde link · vervalt")} {formatDate(externalShare.expiresAt, locale)}</span><input readOnly value={externalShare.url} onFocus={(event) => event.currentTarget.select()} /></label>
                {shareFeedback ? <p className="external-share-feedback" role="status">{shareFeedback}</p> : null}
                <div className="external-share-preflight-actions">
                  <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => void copyToClipboard(externalShare.url).then(() => setShareFeedback(text("Link copied.", "Link gekopieerd."))).catch((error) => setShareFeedback(userFacingError(error, text)))}><Copy size={16} /> {text("Copy link", "Kopieer link")}</button>
                  <button className="whatsapp-button" type="button" onClick={() => openWhatsApp(externalMessage(finding, externalShare))}><MessageCircle size={17} /> {text("Open WhatsApp and send", "Open WhatsApp en stuur")}</button>
                  <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => openSms(externalMessage(finding, externalShare))}><Smartphone size={16} /> {text("Send as SMS", "Als SMS sturen")}</button>
                  <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => openEmail(externalMessage(finding, externalShare))}><Mail size={16} /> {text("Send as email", "Als e-mail sturen")}</button>
                  {revokeControl(`panel:${externalShare.shareId}`, externalShare.shareId)}
                </div>
              </section>
            ) : null}
            {progressActive === finding.id ? (
              <div className="inline-transition issue-progress-form">
                <div className="form-grid-2"><label className="form-field"><span>{text("Progress at this inspection", "Voortgang bij deze inspectie")}</span><input type="number" min="0" max="100" step="1" value={progressPercent} onChange={(event) => setProgressPercent(event.target.value)} /></label><label className="form-field"><span>{text("Disposition", "Beoordeling")}</span><select value={progressDisposition} onChange={(event) => setProgressDisposition(event.target.value as typeof progressDisposition)}><option value="validated">{text("Validated", "Gevalideerd")}</option><option value="to_be_corrected">{text("To be corrected", "Te corrigeren")}</option><option value="alternative_solution">{text("Alternative solution", "Alternatieve oplossing")}</option></select></label></div>
                <label className="form-field"><span>{text("Inspection note", "Inspectienotitie")}</span><textarea rows={2} value={progressNote} onChange={(event) => setProgressNote(event.target.value)} /><DictateButton onText={(transcript) => setProgressNote((current) => appendDictation(current, transcript))} /></label>
                <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || Number(progressPercent) < 0 || Number(progressPercent) > 100 || progressNote.trim().length < 2} onClick={() => void recordProgress(finding, Number(progressPercent), progressDisposition, progressNote).then((okay) => { if (okay) { setProgressActive(null); setProgressNote(""); } })}><Save size={15} aria-hidden="true" /> {text("Save dated progress point", "Sla gedateerd voortgangspunt op")}</button>
              </div>
            ) : null}
            {active === finding.id && nextStatus ? (
              <div className="inline-transition">
                {nextStatus === "ready_for_verification" ? <><div className="quick-issue-presets" aria-label={text("Choose the completed measure", "Kies de uitgevoerde maatregel")}>{measureChoices.map((choice) => <button className={measure === choice ? "active" : ""} type="button" onClick={() => setMeasure(choice)} key={choice}>{choice}</button>)}</div><label className="form-field"><span>{text("Final resolution & rationale", "Definitieve oplossing en onderbouwing")}</span><textarea rows={2} value={measure} onChange={(event) => setMeasure(event.target.value)} /><DictateButton onText={(transcript) => setMeasure((current) => appendDictation(current, transcript))} /></label></> : null}
                {/* An NCR answered by phone or on paper still belongs in the same box as
                    the answer that comes back through the link. */}
                {finding.finding_type === "ncr" && nextStatus === "in_progress" ? (
                  <label className="form-field"><span>{text("Proposed corrective action by contractor · optional", "Voorgestelde correctieve actie door de aannemer · optioneel")}</span><textarea rows={2} value={correction} onChange={(event) => setCorrection(event.target.value)} placeholder={finding.proposed_correction ?? text("Only needed when the contractor answered outside the app.", "Alleen nodig als de aannemer buiten de app heeft geantwoord.")} /><DictateButton onText={(transcript) => setCorrection((current) => appendDictation(current, transcript))} /></label>
                ) : null}
                <div className="quick-issue-presets" aria-label={text("Choose a status note", "Kies een statusnotitie")}>{(noteChoices[nextStatus] ?? []).map((choice) => <button className={note === choice ? "active" : ""} type="button" onClick={() => setNote(choice)} key={choice}>{choice}</button>)}</div>
                <label className="form-field"><span>{nextStatus === "closed" ? finding.finding_type === "ncr" ? text("Quality control · issue resolved because", "Kwaliteitscontrole · afwijking opgelost omdat") : text("Verification finding", "Verificatiebevinding") : text("Comment", "Toelichting")}</span><textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} /><DictateButton onText={(transcript) => setNote((current) => appendDictation(current, transcript))} /></label>
                {/* The Quality Control / Verification box of the client's own NCR form, in
                    full: whether the issue is resolved, the day the re-inspection was
                    actually carried out, what was observed, the comments the verifier
                    signs for, and the written signature the form marks required. */}
                {finding.finding_type === "ncr" && nextStatus === "closed" ? (
                  <div className="ncr-verification-box">
                    <div className="form-grid-2">
                      <div className="form-field">
                        <span>{text("Quality control issue", "Bevinding kwaliteitscontrole")}</span>
                        <div className="quick-issue-presets">
                          {([[true, text("Issue resolved", "Afwijking opgelost")], [false, text("Issue not resolved", "Afwijking niet opgelost")]] as const).map(([value, label]) => (
                            <button className={verification.issueResolved === value ? "active" : ""} type="button" onClick={() => setVerification({ ...verification, issueResolved: value })} key={String(value)}>{label}</button>
                          ))}
                        </div>
                      </div>
                      <label className="form-field"><span>{text("Date of QC inspection", "Datum QC-inspectie")}</span><input type="date" value={verification.inspectionDate} onChange={(event) => setVerification({ ...verification, inspectionDate: event.target.value })} /></label>
                    </div>
                    <label className="form-field"><span>{text("Remarks / observations", "Opmerkingen / waarnemingen")}</span><textarea rows={2} maxLength={1000} value={verification.remarks} onChange={(event) => setVerification({ ...verification, remarks: event.target.value })} placeholder={text("What the re-inspection actually saw.", "Wat er bij de herinspectie daadwerkelijk is gezien.")} /><DictateButton onText={(transcript) => setVerification((current) => ({ ...current, remarks: appendDictation(current.remarks, transcript) }))} /></label>
                    <label className="form-field"><span>{text("Verification comments", "Verificatiecommentaar")}</span><textarea rows={2} maxLength={1000} value={verification.comments} onChange={(event) => setVerification({ ...verification, comments: event.target.value })} placeholder={text("Corrective action verified. NCR can be closed.", "Corrigerende maatregel geverifieerd. NCR kan worden gesloten.")} /><DictateButton onText={(transcript) => setVerification((current) => ({ ...current, comments: appendDictation(current.comments, transcript) }))} /></label>
                    <SignatureField
                      label={text("Sign as the person closing this NCR", "Onderteken als afsluiter van deze NCR")}
                      declaration={text(
                        "By signing you confirm the corrective action was verified and this non-conformance report is closed.",
                        "Met je handtekening bevestig je dat de correctieve actie is geverifieerd en dat dit non-conformance report wordt afgesloten.",
                      )}
                      hint={text("Signature, name and date are stored with the report.", "Handtekening, naam en datum worden bij het rapport bewaard.")}
                      nameSuggestion={currentUserName}
                      value={verificationSignature}
                      onChange={setVerificationSignature}
                    />
                    <label className="form-field"><span>{text("Position", "Functie")}</span><input value={verification.position} onChange={(event) => setVerification({ ...verification, position: event.target.value })} placeholder={text("Quality Engineer", "Quality Engineer")} /></label>
                  </div>
                ) : null}
                {(() => {
                  // A disabled button that does not say why is how a verification form gets abandoned.
                  const missing = [
                    note.trim().length < 2 ? text("note", "notitie") : "",
                    nextStatus === "ready_for_verification" && measure.trim().length < 3 ? text("final measure", "definitieve maatregel") : "",
                    finding.finding_type === "ncr" && nextStatus === "closed" && !verification.inspectionDate ? text("date of QC inspection", "datum QC-inspectie") : "",
                    finding.finding_type === "ncr" && nextStatus === "closed" && verification.comments.trim().length < 3 ? text("verification comments", "verificatiecommentaar") : "",
                    finding.finding_type === "ncr" && nextStatus === "closed" && !verificationSignature ? text("signature", "handtekening") : "",
                  ].filter(Boolean);
                  return missing.length ? <small className="confirm-needs">{text("Still needed", "Nog nodig")}: {missing.join(" · ")}</small> : null;
                })()}
                <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || note.trim().length < 2 || (nextStatus === "ready_for_verification" && measure.trim().length < 3) || (finding.finding_type === "ncr" && nextStatus === "closed" && (!verificationSignature || !verification.inspectionDate || verification.comments.trim().length < 3))} onClick={() => void transition(finding, nextStatus, note, measure, correction, verificationSignature?.name ?? "", verificationSignature?.image ?? "", finding.finding_type === "ncr" && nextStatus === "closed" ? {
                  verification_signed_position: verification.position.trim(),
                  verification_comments: verification.comments.trim(),
                  qc_inspection_date: verification.inspectionDate,
                  qc_issue_resolved: verification.issueResolved,
                  qc_remarks: verification.remarks.trim(),
                } : {}).then((okay) => { if (okay) { setActive(null); setNote(""); setMeasure(""); setCorrection(""); setVerificationSignature(null); setVerification({ ...emptyVerification }); } })}><Check size={15} aria-hidden="true" /> {nextStatus === "ready_for_verification" ? text("Mark repair ready", "Herstel gereedmelden")
                  : finding.finding_type !== "ncr" ? text("Save status", "Status opslaan")
                  : nextStatus === "closed" ? text("Close NCR", "NCR sluiten") : text("Save contractor's answer", "Antwoord aannemer opslaan")}</button>
              </div>
            ) : null}
            {returning === finding.id ? (
              <div className="inline-transition" role="group" aria-label={text("Return for correction", "Terug voor correctie")}>
                <label className="form-field"><span>{text("What still has to be corrected", "Wat er nog gecorrigeerd moet worden")}</span><textarea rows={2} maxLength={1000} value={returnReason} onChange={(event) => setReturnReason(event.target.value)} placeholder={text("The contractor reads this and sees the issue open again.", "De aannemer leest dit en ziet de bevinding weer open.")} /><DictateButton onText={(transcript) => setReturnReason((current) => appendDictation(current, transcript))} /></label>
                {returnReason.trim().length < 5 ? <small className="confirm-needs">{text("Still needed", "Nog nodig")}: {text("reason (5 characters)", "reden (5 tekens)")}</small> : null}
                <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || returnReason.trim().length < 5} onClick={() => void transition(finding, "reopened", returnReason.trim(), "", "", "", "").then((okay) => { if (okay) { setReturning(null); setReturnReason(""); } })}><Undo2 size={15} aria-hidden="true" /> {text("Send back for correction", "Stuur terug voor correctie")}</button>
              </div>
            ) : null}
          </article>
        );
      })}
      {decision ? (() => {
        const target = findings.find((item) => item.id === decision.findingId);
        if (!target) return null;
        return (
          <IssueDecisionDialog
            action={decision.action}
            issueNumber={target.finding_number}
            title={target.title}
            defaultNextActor={parties.find((party) => party.id === target.responsible_party_id)?.name ?? ""}
            onCancel={() => setDecision(null)}
            onConfirm={async (choice) => {
              const okay = await decide(target, choice);
              if (okay) setDecision(null);
              return okay;
            }}
          />
        );
      })() : null}
    </div>
  );
}

function ReportOperations({ focusRecordId, data: operations, reportId: todayReportId, reportNumber: todayReportNumber, reportStatus: todayReportStatus, currentUserName, projectId, projectName, busy, run, client, openModule, openDeadlines, openReportCheck, buildings, parties, projectCode, openRecord, projectActions = [], reportPeople = [] }: { focusRecordId: string; reportPeople?: Array<{ id: string; name: string; role: string }>; projectActions?: Array<{ id: string; action_number: string; title: string; status: string; priority: string; due_at: string | null; owner_party_id?: string | null; action_category?: string | null }>; data: OperationSnapshot; reportId: string | null; reportNumber: string; reportStatus: string; currentUserName: string; projectId: string; projectName: string; busy: boolean; run: (operation: () => Promise<unknown>, success: string, whenQueued?: string, offlineText?: string) => Promise<boolean>; client: SupabaseClient; openModule: (tab: "documents" | "drawings" | "findings" | "ncr" | "hse" | "inspections" | "registers" | "files" | "assets" | "daily") => void; openDeadlines: () => void; openReportCheck?: () => void; buildings: BuildingOption[]; parties: ProjectParty[]; projectCode: string; openRecord: (tab: "findings" | "ncr" | "hse" | "inspections" | "registers" | "daily" | "files", recordId?: string) => void }) {
  const { language, locale, text } = useLanguage();
  const statusLabels = language === "en" ? reportStatusLabelsEnglish : reportStatusLabels;
  /** A download or a preview: nothing is saved, so without a connection the message must not speak about a form. */
  const makeReport = (operation: () => Promise<unknown>, success: string) => run(operation, success, "", text("No connection. The report could not be made. Try again when you are online.", "Geen verbinding. Het rapport kon niet worden gemaakt. Probeer het opnieuw zodra je online bent."));
  /** A day report opened from the history; without one, Review & sign and History work on today's report. */
  const [openedReportId, setOpenedReportId] = useState("");
  const openedReport = operations.dayReports?.find((report) => report.id === openedReportId && report.id !== todayReportId) ?? null;
  const loadedReportId = openedReport?.id ?? "";
  const [openedWorkflow, setOpenedWorkflow] = useState<{ reportId: string; workflow: ReportWorkflow | null; error: string } | null>(null);
  // `operations` is reloaded after every save, so the opened report is read again with it.
  useEffect(() => {
    if (!loadedReportId) return;
    let alive = true;
    void loadReportWorkflow(client, loadedReportId)
      .then((workflow) => { if (alive) setOpenedWorkflow({ reportId: loadedReportId, workflow, error: "" }); })
      .catch((caught) => { if (alive) setOpenedWorkflow({ reportId: loadedReportId, workflow: null, error: userFacingError(caught, text) }); });
    return () => { alive = false; };
  }, [client, loadedReportId, operations, text]);
  const openedState = openedWorkflow?.reportId === loadedReportId ? openedWorkflow : null;
  const data = openedReport
    ? { ...operations, ...(openedState?.workflow ?? { reportVersions: [], reportReviews: [], reportSignatures: [], reportDistributions: [] }) }
    : operations;
  const reportId = openedReport?.id ?? todayReportId;
  const reportNumber = openedReport?.report_number ?? todayReportNumber;
  const reportStatus = openedReport?.status ?? todayReportStatus;
  const [reviewComment, setReviewComment] = useState("");
  const [signerRole, setSignerRole] = useState("");
  const [declaration, setDeclaration] = useState(() => text("I declare that I reviewed this fixed report version and confirmed it truthfully.", "Ik verklaar dat ik deze vastgezette rapportversie heb gecontroleerd en naar waarheid heb bevestigd."));
  /** The declaration is signed by hand, at the moment it is recorded. */
  const [reportSignature, setReportSignature] = useState<HandwrittenSignature | null>(null);
  const [distribution, setDistribution] = useState({ name: "", address: "", channel: "manual" });
  const [revisionReason, setRevisionReason] = useState("");
  /**
   * The declarations that belong to one fixed version. A version is signed after it is
   * frozen, so they travel next to the snapshot into the PDF and the Word file.
   */
  const signatureLines = (versionId: string, signatures = data.reportSignatures) => signatures
    .filter((signature) => signature.report_version_id === versionId)
    .map((signature) => ({
      name: signature.signer_name,
      role: signature.signer_role,
      declaration: signature.declaration,
      signedAt: signature.signed_at,
      legalLevel: signature.legal_level,
      // The signature that was written when the version was signed, so the file that
      // leaves the app carries it too.
      signatureImage: signature.signature_image ?? null,
    }));
  /** An approved day report is downloaded as it was fixed, not rebuilt from the records of now. */
  const fixedDayReport = async (dayReportId: string) => {
    const workflow = await loadReportWorkflow(client, dayReportId);
    const version = workflow.reportVersions[0];
    if (!version) throw new Error("The day report has no fixed version");
    return [version.snapshot as FormalReportSnapshot, version.revision, version.sha256, signatureLines(version.id, workflow.reportSignatures)] as const;
  };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(new Date());
  const [period, setPeriod] = useState({ start: `${today.slice(0, 8)}01`, end: today });
  const reportChoices: Array<{ id: string; title: string; sections: PeriodReportSection[] }> = [
    ...(data.settings?.report_sections?.length ? [{
      id: "project",
      title: text("Client report", "Klantrapport"),
      sections: ["management", "boq"] as PeriodReportSection[],
    }] : []),
    { id: "complete", title: text("Complete project report", "Compleet projectrapport"), sections: ["management", "workforce", "work", "quality", "hse", "actions", "logistics", "instructions", "commercial", "communications", "requests", "boq", "visual", "documents", "environment", "buildings"] },
    { id: "management", title: text("Management report", "Managementrapport"), sections: ["management", "workforce", "work", "actions", "commercial"] },
    { id: "quality", title: text("Quality and HSE", "Kwaliteit & HSE"), sections: ["quality", "hse", "environment", "actions", "visual", "buildings"] },
    { id: "visual", title: text("Visual progress report", "Visueel voortgangsrapport"), sections: ["visual", "work"] },
    // Word 11.2: the report types of the specification; each one pre-selects its usual forms.
    ...reportTypes.map((type) => ({ id: type.id, title: text(type.en, type.nl), sections: reportTypeSections(type.id) as PeriodReportSection[] })),
  ];
  const [reportChoice, setReportChoice] = useState(data.settings?.report_sections?.length ? "project" : "complete");
  // "Eén centraal rapport": Reports opens on the day overview — everything recorded today.
  const [reportView, showReportView] = useState<"overview" | "create" | "workflow" | "history" | "prompts">(focusRecordId ? "history" : "overview");
  /** Shows another day's report in Review & sign. What was typed or signed for one report never goes to the next. */
  const openDayReport = (id: string) => {
    setOpenedReportId(id);
    setReviewComment("");
    setReportSignature(null);
    setDistribution({ name: "", address: "", channel: "manual" });
    setRevisionReason("");
  };
  const setReportView = (view: typeof reportView) => {
    if (openedReport && view !== "workflow" && view !== "history") openDayReport("");
    showReportView(view);
  };
  const [historyType, setHistoryType] = useState<"all" | "daily" | "weekly" | "monthly">("all");
  const [openHistoryId, setOpenHistoryId] = useState(focusRecordId ? `daily:${focusRecordId}` : "");
  useRecordFocus(focusRecordId, Boolean(focusRecordId && reportView === "history" && data.dayReports?.some((report) => report.id === focusRecordId)));
  const [periodPreset, setPeriodPreset] = useState<"day" | "week" | "month" | "custom">("month");
  const [appliedTemplate, setAppliedTemplate] = useState<{ settings: ReportBuilderSettings } | null>(null);
  /** The report type the menu asked for. Picking a period further down leaves the Word and PDF report as it was filled in. */
  const [menuReportType, setMenuReportType] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [periodFilter, setPeriodFilter] = useState<SpecFacetFilter>({});
  // V5-11 · Word §11.1 filters: building / area, level, contractor / company and open / closed, beside the spec facets.
  const [reportScope, setReportScope] = useState<{ building: string; level: string; contractor: string; state: "all" | "open" | "closed" }>({ building: "", level: "", contractor: "", state: "all" });
  const [reportPreview, setReportPreview] = useState<{ counts: ReturnType<typeof reportPreviewCounts>; lines: Array<{ code: string; title: string; status: string }>; total: number } | null>(null);
  const reportLevels = data.locationNodes.filter((node) => node.node_type === "floor" && node.status !== "archived" && (!reportScope.building || node.building_id === reportScope.building));
  const reportFilterText = [
    ...Object.entries(periodFilter ?? {}).filter(([key, chosen]) => key !== "scope" && (Array.isArray(chosen) ? chosen.length : Boolean(chosen))).map(([key, chosen]) => `${({ discipline: "Discipline", type: text("Type / category", "Soort / categorie"), status: "Status", priority: text("Priority", "Prioriteit") } as Record<string, string>)[key] ?? key}: ${Array.isArray(chosen) ? chosen.map((value) => specLabel(value, language)).join(", ") : specLabel(String(chosen), language)}`),
    reportScope.building ? `${text("Building", "Gebouw")}: ${buildings.find((item: { id: string; name: string }) => item.id === reportScope.building)?.name ?? ""}` : "",
    reportScope.level ? `${text("Level", "Niveau")}: ${(() => { const node = data.locationNodes.find((item) => item.id === reportScope.level); return node ? `${node.code} ${node.name}` : ""; })()}` : "",
    reportScope.contractor ? `${text("Contractor", "Aannemer")}: ${parties.find((party) => party.id === reportScope.contractor)?.name ?? ""}` : "",
    reportScope.state !== "all" ? `${text("Open / closed", "Open / gesloten")}: ${reportScope.state === "open" ? text("open", "open") : text("closed", "gesloten")}` : "",
  ].filter(Boolean).join("; ");
  // Word 11.1 options beyond the period and the forms.
  const [photoMode, setPhotoMode] = useState<ReportPhotoMode>("thumbnails");
  const [withSignatures, setWithSignatures] = useState(true);
  const [withSignoffLog, setWithSignoffLog] = useState(false);
  const [openFromBefore, setOpenFromBefore] = useState(false);
  /** Word 11.1: group the records, print a summary or the full report, and list what the contractors answered. */
  const [groupBy, setGroupBy] = useState("none");
  const [detail, setDetail] = useState<"full" | "summary">("full");
  const [withResponses, setWithResponses] = useState(false);
  const periodFacets = useMemo(() => [...data.findings, ...data.hseEvents, ...data.registerEntries, ...data.inspections]
    .map((record) => specFacets(recordSpec(record as unknown as Record<string, unknown>))), [data.findings, data.hseEvents, data.inspections, data.registerEntries]);
  const [periodLabel, setPeriodLabel] = useState(() => text("Monthly supervision report", "Maandelijks supervisierapport"));
  const selectedReport = reportChoices.find((choice) => choice.id === reportChoice) ?? reportChoices[0];
  const clientReportOptions: Array<{ id: string; label: string; sections: PeriodReportSection[] }> = [
    { id: "photos", label: text("Photos", "Foto's"), sections: ["visual"] },
    { id: "works_ongoing", label: text("Works ongoing", "Werkzaamheden gaande"), sections: ["work"] },
    { id: "works_completed", label: text("Works completed", "Werkzaamheden afgerond"), sections: ["work"] },
    { id: "workforce", label: "Workforce", sections: ["workforce"] },
    { id: "delays", label: text("Delays", "Vertragingen"), sections: ["logistics"] },
    { id: "issues", label: "Issues", sections: ["quality"] },
    { id: "hse", label: "HSE", sections: ["hse"] },
    { id: "materials_delivery", label: text("Materials delivery", "Materiaallevering"), sections: ["logistics"] },
    { id: "inspections", label: text("Inspections", "Inspecties"), sections: ["quality"] },
    { id: "technical_instructions", label: text("Technical instructions", "Technische instructies"), sections: ["instructions"] },
    { id: "change_order", label: text("Change order · CO", "Wijzigingsopdracht · CO"), sections: ["commercial"] },
    { id: "ncr", label: "NCR", sections: ["quality"] },
    // Word §11.1: "a checkbox per form (15 forms + Actions + Project Documents)".
    { id: "deadlines", label: text("Actions", "Acties"), sections: ["actions"] },
    { id: "hse_incident", label: text("HSE incident", "HSE-incident"), sections: ["hse"] },
    { id: "agreements_made", label: text("Agreements made", "Gemaakte afspraken"), sections: ["communications"] },
    { id: "lessons_learned", label: text("Lessons learned", "Lessons learned"), sections: ["communications"] },
    { id: "document_register", label: text("Project Documents", "Projectdocumenten"), sections: ["documents"] },
  ];
  /** The forms that fill the sections of a report choice. */
  const formsOfChoice = (id: string) => {
    if (id === "project") return savedClientForms(data.settings?.report_sections) ?? clientReportOptions.map((option) => option.id);
    const sections = reportChoices.find((choice) => choice.id === id)?.sections ?? [];
    return clientReportOptions.filter((option) => option.sections.some((section) => sections.includes(section))).map((option) => option.id);
  };
  const [includedClientOptions, setIncludedClientOptions] = useState(() => formsOfChoice(reportChoice));
  // The ticked forms decide their own sections; a section without a form (management, BOQ, requests) comes with the chosen report.
  const activeSections = [...new Set([
    ...clientReportOptions.filter((option) => includedClientOptions.includes(option.id)).flatMap((option) => option.sections),
    ...selectedReport.sections.filter((section) => !clientReportOptions.some((option) => option.sections.includes(section))),
  ])] as PeriodReportSection[];
  // Sections decide which pages exist; topics decide which blocks appear inside them,
  // so unticking one subject always changes the document.
  const activeTopics = includedClientOptions as PeriodReportTopic[];
  const toggleReportSection = (sectionId: string) => setIncludedClientOptions((current) => current.includes(sectionId)
    ? current.filter((id) => id !== sectionId)
    : [...current, sectionId]);
  const reportPermissions = useProjectPermissions();
  /** Goes up when the Word and PDF report saves a template, so the list of templates loads again. */
  const [templatesSaved, setTemplatesSaved] = useState(0);
  const [savedTemplates, setSavedTemplates] = useState<Array<{ id: string; name: string }>>([]);
  /** A report type pre-selects its usual forms; the period follows for the daily, weekly and monthly types. */
  const chooseReportType = (id: string) => {
    setReportChoice(id);
    if (!reportTypes.some((type) => type.id === id)) { setIncludedClientOptions(formsOfChoice(id)); return; }
    setIncludedClientOptions(reportTypeForms(id));
    const preset = id === "daily" ? "today" : id === "weekly" ? "last_week" : id === "monthly" ? "last_month" : "";
    if (preset) pickPreset(reportPresetRange(preset, today), reportTypes.find((type) => type.id === id)?.[language === "en" ? "en" : "nl"] ?? "", preset);
  };
  /** The exact quick period, so a template keeps "this month" apart from "last month". */
  const [quickPeriod, setQuickPeriod] = useState("this_month");
  const pickPreset = (range: { start: string; end: string }, label: string, preset: string) => {
    setPeriod(range);
    setQuickPeriod(preset);
    setPeriodLabel(label);
    setPeriodPreset(preset === "today" || preset === "yesterday" ? "day" : preset.endsWith("week") ? "week" : preset.endsWith("month") ? "month" : "custom");
  };
  const publicationType = reportChoice === "visual" ? "progress"
    : ["daily", "weekly", "monthly", "quality", "hse", "inspection", "delay", "contractor_performance"].includes(reportChoice) ? reportChoice
      : period.start === period.end ? "daily" : periodPreset === "month" ? "monthly" : "weekly";
  const builderSettings: ReportBuilderSettings = { reportChoice, forms: includedClientOptions, preset: periodPreset === "custom" ? "custom" : quickPeriod, label: periodLabel, filter: { ...(periodFilter as Record<string, unknown>), scope: reportScope }, photoMode, signatures: withSignatures, signoffLog: withSignoffLog, openFromBefore, groupBy, detail, contractorResponses: withResponses };
  /** One rule for which records belong to a period: the preview, every download and the history use it. */
  const periodSnapshot = async (start: string, end: string) => periodRecords(
    await buildPeriodReportSnapshot(client, projectId, start, end),
    data.inspections as unknown as Array<Record<string, unknown>>, start, end,
  );
  /**
   * The snapshot and the options of one download: the period (plus what is still open from before), the facet filter,
   * the photos made small in the browser, and the sign-off log of the records that are printed.
   */
  const prepareReport = async (heavy = true) => {
    const raw = await periodSnapshot(period.start, period.end);
    const widened = openFromBefore
      ? addOpenFromBefore(raw, { findings: data.findings, hse_events: data.hseEvents, register_entries: data.registerEntries, inspections: data.inspections } as unknown as Record<string, Array<Record<string, unknown>>>, period.start)
      : raw;
    // One scope for the preview, the PDF, the Word file, the workbook and the published version (V5-11).
    const snapshot = scopeReportSnapshot(filterPeriodSnapshot(widened, periodFilter), reportScope);
    const extra: Partial<PeriodReportOptions> = { signatures: withSignatures, filtersText: reportFilterText };
    if (heavy && photoMode !== "none" && activeTopics.includes("photos")) {
      const { loadReportPhotos } = await import("@/lib/reports/report-photos");
      const loaded = await loadReportPhotos(client, snapshot.visual_captures, photoMode);
      Object.assign(extra, { photoMode, photos: loaded.photos, photosOmitted: loaded.omitted });
    }
    const printed = [...snapshot.findings, ...snapshot.inspections, ...snapshot.register_entries, ...snapshot.hse_events] as Array<Record<string, unknown>>;
    const codeOf = (row: Record<string, unknown>) => String(row.entry_number ?? row.finding_number ?? row.inspection_number ?? row.event_number ?? row.id);
    const history = heavy && (withSignoffLog || withResponses)
      ? await loadSignoffHistory(client, projectId, printed.map((row) => String(row.id ?? "")))
      : new Map<string, SignoffEvent[]>();
    if (heavy && withSignoffLog) {
      extra.signoffLog = printed.flatMap((row) => {
        const events = history.get(String(row.id ?? ""));
        if (!events?.length) return [];
        return [{ code: codeOf(row), title: String(row.title ?? ""), history: signoffHistoryEntries(events, "nl") }];
      });
    }
    // Group by, summary versus full, and the contractors' responses: one structure for the PDF, the Word file and the Excel workbook.
    const effectiveGroupBy = detail === "summary" && groupBy === "none" ? "form" : groupBy;
    const lines = reportRecordLines(snapshot, snapshotLookup(snapshot, "nl"));
    extra.structure = {
      groupBy: effectiveGroupBy,
      groupLabel: effectiveGroupBy === "none" ? "" : reportGroupingLabels[effectiveGroupBy as keyof typeof reportGroupingLabels]?.nl ?? "",
      detail,
      groups: groupReportLines(lines, effectiveGroupBy),
      responses: withResponses && heavy ? contractorResponses(printed.map((row) => ({ id: String(row.id ?? ""), code: codeOf(row), title: String(row.title ?? "") })), history as unknown as Map<string, Array<Record<string, unknown>>>) : undefined,
    };
    // The same photos as pictures for the Excel workbook.
    const { dataUrlBytes } = await import("@/lib/reports/report-photos");
    const buildingNames = new Map((snapshot.buildings ?? []).map((building) => [String(building.id), String(building.name ?? "")]));
    const excelPhotos = Object.keys(extra.photos ?? {}).length
      ? (snapshot.visual_captures as Array<Record<string, unknown>>).flatMap((capture) => {
        const photo = extra.photos?.[String(capture.id)];
        if (!photo) return [];
        return [{ code: String(capture.capture_number ?? capture.title ?? capture.id), caption: [capture.title, capture.location_label].filter(Boolean).join(" · "), building: buildingNames.get(String(capture.building_id ?? "")) ?? "", date: siteDay(String(capture.captured_at ?? "")), bytes: dataUrlBytes(photo.dataUrl), width: photo.width, height: photo.height }];
      })
      : [];
    return { snapshot, extra, excelPhotos };
  };
  // A label that repeats the report type is printed once.
  const reportTitle = periodLabel === selectedReport.title ? periodLabel : `${periodLabel} · ${selectedReport.title}`;
  const applyTemplate = (settings: ReportBuilderSettings) => {
    setAppliedTemplate({ settings });
    // The quick period that was saved. Other templates only say day, week or month: today, the last full week or month.
    const preset = [...reportPresets, "rolling_week"].includes(settings.preset) ? settings.preset
      : ({ day: "today", week: "last_week", month: "last_month" } as Record<string, string>)[settings.preset];
    if (preset) pickPreset(reportPresetRange(preset, today), settings.label || periodLabel, preset);
    if (settings.reportChoice) setReportChoice(settings.reportChoice);
    if (Array.isArray(settings.forms)) setIncludedClientOptions(settings.forms);
    if (settings.label) setPeriodLabel(settings.label);
    if (settings.filter) {
      // The Word and PDF report saves these four beside the other filters, without `scope`.
      const { scope, building, level, contractor, state, ...facets } = settings.filter as Record<string, unknown> & Partial<typeof reportScope> & { scope?: typeof reportScope };
      setPeriodFilter(facets as SpecFacetFilter);
      setReportScope({ building: building || "", level: level || "", contractor: contractor || "", state: state || "all", ...(scope ?? {}) });
    }
    if (settings.photoMode) setPhotoMode(settings.photoMode as ReportPhotoMode);
    if (typeof settings.signatures === "boolean") setWithSignatures(settings.signatures);
    if (typeof settings.signoffLog === "boolean") setWithSignoffLog(settings.signoffLog);
    if (typeof settings.openFromBefore === "boolean") setOpenFromBefore(settings.openFromBefore);
    if (settings.groupBy && reportGroupings.includes(settings.groupBy)) setGroupBy(settings.groupBy);
    if (settings.detail === "full" || settings.detail === "summary") setDetail(settings.detail);
    if (typeof settings.contractorResponses === "boolean") setWithResponses(settings.contractorResponses);
  };
  const canReview = reportStatus === "ready_for_review" || reportStatus === "in_review";
  const canSign = reportStatus === "approved" || reportStatus === "signed";
  // The database asks the same rights; saying so here beats a refusal after typing.
  const mayReview = reportPermissions.can("reports.review");
  const mayApprove = mayReview && reportPermissions.can("reports.freeze");
  const maySign = reportPermissions.can("reports.sign");
  const mayDistribute = reportPermissions.can("reports.distribute");
  /**
   * Who has to sign is a project setting, not a fixed list. The database refuses a role
   * the signer does not hold and only marks the report "signed" when every required role
   * of this project has signed, so the form has to offer exactly those roles.
   */
  const signingWorkflow = data.settings?.signing_workflow?.length
    ? data.settings.signing_workflow
    : [{ role: "supervisor", required: true }, { role: "project_manager", required: true }];
  const roleLabels: Record<string, string> = {
    supervisor: "Supervisor",
    lead_supervisor: "Lead supervisor",
    project_manager: text("Project manager", "Projectleider"),
    contractor: text("Contractor", "Aannemer"),
    client: text("Client", "Opdrachtgever"),
    quality_hse_manager: text("Quality/HSE", "Kwaliteit/HSE"),
  };
  const latestVersionId = data.reportVersions[0]?.id ?? "";
  const requiredRoles = signingWorkflow.filter((rule) => rule.required);
  const signedRequiredRoles = requiredRoles.filter((rule) => data.reportSignatures.some(
    (signature) => signature.report_version_id === latestVersionId && signature.signer_role === rule.role,
  ));
  // Until a role is chosen: the one this user holds when that is known, else supervisor, else the first of this project.
  const ownRole = (reportPeople.find((person) => person.name === currentUserName)?.role ?? "").toLowerCase().replace(/[^a-z]+/g, "_");
  const effectiveSignerRole = [signerRole, ownRole, "supervisor"].find((role) => signingWorkflow.some((rule) => rule.role === role))
    ?? signingWorkflow[0]?.role ?? "supervisor";
  const channelLabels: Record<string, string> = {
    manual: text("Manual transfer", "Handmatige overdracht"),
    email: text("Email (sent externally)", "E-mail (extern verzonden)"),
    download: text("Secure download", "Beveiligde download"),
  };
  const canDistribute = reportStatus === "signed" || reportStatus === "sent";
  const reportViews = [
    { id: "create" as const, icon: FilePlus2, title: text("Create report", "Rapport maken") },
    { id: "workflow" as const, icon: FileCheck2, title: text("Review & sign", "Beoordeel en onderteken") },
    { id: "history" as const, icon: Archive, title: text("Versions & history", "Versies & historie") },
    { id: "prompts" as const, icon: MessageCircle, title: text("Beyond this app", "Buiten deze app") },
  ];
  const workflowStep = canReview ? 1 : reportStatus === "approved" ? 2 : ["signed", "sent"].includes(reportStatus) ? 3 : 0;
  const workflowGuidance = !reportId
    ? text("Start the workday first, on the Overview.", "Start eerst de werkdag, op het Overzicht.")
    : ["draft", "in_progress", "returned"].includes(reportStatus)
      ? text(`Start the day and fill in the day log for every building. Then choose ${openedReport ? "Submit for review" : "Check report"}.`, `Start de dag en vul het daglog in voor elk gebouw. Kies daarna ${openedReport ? "Indienen ter beoordeling" : "Rapport controleren"}.`)
      : canReview
        ? text("Next: an authorized reviewer records a comment and approves or returns this version.", "Nu: iemand die mag controleren schrijft een opmerking en keurt het rapport goed of stuurt het terug.")
        : reportStatus === "approved"
          ? text("Review is complete. Record the signing declaration for the fixed report version.", "Het rapport is goedgekeurd. Onderteken het nu.")
          : reportStatus === "signed"
            ? text("The declaration is recorded. Register only a distribution that actually took place.", "De verklaring is vastgelegd. Registreer nu alleen een distributie die werkelijk heeft plaatsgevonden.")
            : reportStatus === "sent"
              ? text("The formal flow is complete. Additional real recipients may be recorded here; the fixed version remains in History.", "De formele flow is afgerond. Extra werkelijke ontvangers kunnen hier worden geregistreerd; de vastgezette versie blijft in Historie.")
              : text("This report status has no formal action available. Check History or return to Overview.", "Voor deze rapportstatus is geen formele actie beschikbaar. Controleer Historie of ga terug naar Overzicht.");
  const dayReportArchive = (data.dayReports ?? []).map((report) => ({
    id: `daily:${report.id}`,
    type: "daily" as const,
    title: report.report_number,
    start: report.report_date,
    end: report.report_date,
    status: report.status,
    count: 1,
    approved: dayReportFixed(report.status) ? 1 : 0,
    completeness: report.completeness_percent,
  }));
  const groupedArchive = (type: "weekly" | "monthly") => {
    const groups = new Map<string, typeof dayReportArchive>();
    dayReportArchive.forEach((report) => {
      const date = new Date(`${report.start}T12:00:00-03:00`);
      let key = report.start.slice(0, 7);
      if (type === "weekly") {
        const day = date.getDay() || 7;
        date.setDate(date.getDate() - day + 1);
        key = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(date);
      }
      groups.set(key, [...(groups.get(key) ?? []), report]);
    });
    // The whole week or month, also the days without a day report: a record of such a day belongs in it.
    const lastDay = (key: string) => {
      const end = type === "weekly" ? addReportDays(key, 6) : addReportDays(`${addReportDays(`${key}-01`, 31).slice(0, 7)}-01`, -1);
      return end > today ? today : end;
    };
    return [...groups.entries()].map(([key, reports]) => ({
      id: `${type}:${key}`,
      type,
      title: type === "weekly" ? text(`Week of ${formatDay(key, locale)}`, `Week van ${formatDay(key, locale)}`) : formatMonth(key, locale),
      start: type === "weekly" ? key : `${key}-01`,
      end: lastDay(key),
      status: reports.every((report) => ["approved", "signed", "sent"].includes(report.status)) ? "complete" : "in_progress",
      count: reports.length,
      approved: reports.filter((report) => report.approved).length,
      completeness: Math.round(reports.reduce((sum, report) => sum + report.completeness, 0) / Math.max(1, reports.length)),
    }));
  };
  const reportArchive = [...dayReportArchive, ...groupedArchive("weekly"), ...groupedArchive("monthly")]
    .filter((report) => historyType === "all" || report.type === historyType)
    .sort((left, right) => right.end.localeCompare(left.end));
  return (
    <>
      <header className="secondary-header report-page-header ui-page-header"><div><h1>{text("Reports", "Rapporten")}</h1><p>{plainWord("reports", text)}</p></div><div className="report-header-state"><span className="record-number ui-page-header__code">{text("Day report", "Dagrapport")} {reportNumber}</span><span className={`report-state-pill ui-status-badge ${reportStatus}`}>{statusLabels[reportStatus] ?? reportStatus}</span></div></header>
      <SectionNav
        label={text("Report workspace", "Rapportwerkruimte")}
        wrap
        items={[
          { id: "overview", label: text("Day overview", "Dagoverzicht"), icon: <ClipboardList size={16} aria-hidden="true" />, selected: reportView === "overview", onSelect: () => setReportView("overview") },
          { id: "day", label: text("Daily report", "Dagrapport"), icon: <CalendarDays size={16} aria-hidden="true" />, selected: reportView === "create" && periodPreset === "day", onSelect: () => { setReportView("create"); setMenuReportType("daily"); setAppliedTemplate(null); chooseReportType("daily"); } },
          { id: "week", more: true, label: text("Weekly report", "Weekrapport"), icon: <CalendarRange size={16} aria-hidden="true" />, selected: reportView === "create" && periodPreset === "week", onSelect: () => { setReportView("create"); setMenuReportType("weekly"); setAppliedTemplate(null); chooseReportType("weekly"); pickPreset(reportPresetRange("rolling_week", today), text("Weekly supervision report", "Wekelijks supervisierapport"), "rolling_week"); } },
          { id: "month", more: true, label: text("Monthly report", "Maandrapport"), icon: <CalendarRange size={16} aria-hidden="true" />, selected: reportView === "create" && periodPreset === "month", onSelect: () => { setReportView("create"); setMenuReportType("monthly"); setAppliedTemplate(null); chooseReportType("monthly"); pickPreset(reportPresetRange("this_month", today), text("Monthly supervision report", "Maandelijks supervisierapport"), "this_month"); } },
          ...reportViews.map((view) => ({ id: view.id, more: view.id === "prompts", label: view.title, icon: <view.icon size={16} aria-hidden="true" />, selected: reportView === view.id && (view.id !== "create" || periodPreset === "custom"), onSelect: () => { setReportView(view.id); if (view.id === "create") setPeriodPreset("custom"); } })),
        ]}
      />
      {reportView === "overview" ? (
        <DayOverviewReport
          data={data}
          client={client}
          projectId={projectId}
          projectName={projectName}
          projectCode={projectCode}
          currentUserName={currentUserName}
          buildings={buildings}
          partyNames={Object.fromEntries(parties.map((party) => [party.id, party.name]))}
          registerNames={language === "en" ? registerLabelsEnglish : registerLabels}
          busy={busy}
          run={makeReport}
          openRecord={openRecord}
        />
      ) : null}
      {reportView === "prompts" ? (
        <PromptLibrary
          shortcuts={{
            // The month is the period most of these prompts are written for, so the
            // shortcut sets it rather than dropping the reader on an empty date range.
            openMonthlyReport: () => {
              setReportView("create");
              setMenuReportType("monthly");
              setAppliedTemplate(null);
              chooseReportType("monthly");
            },
            openReportBuilder: () => setReportView("create"),
            openModule,
            openDeadlines,
          }}
        />
      ) : null}
      {reportView === "create" ? (
        <ReportTemplatesPanel
          // Daily, Weekly and Monthly report in the menu open the builder on that report, not on today's daily report.
          menuType={menuReportType}
          applied={appliedTemplate}
          client={client}
          projectId={projectId}
          today={today}
          filters={{ ...(periodFilter as Record<string, string | string[]>), ...Object.fromEntries(Object.entries(reportScope).filter(([key, value]) => value && !(key === "state" && value === "all"))) }}
          filterText={reportFilterText}
          onTemplateSaved={() => setTemplatesSaved((count) => count + 1)}
          forms={includedClientOptions}
          records={reportRecordOptions(data, locale)}
          clientParties={parties.filter((party) => party.type === "client").map((party) => ({ id: party.id, name: party.name }))}
          canEdit={reportPermissions.can("reports.edit")}
          canPublish={reportPermissions.can("portal.share")}
        />
      ) : null}
      {reportView === "create" ? (
        <details className="ui-panel report-fold period-report-own" data-report-fold>
        <summary><ListChecks size={16} aria-hidden="true" /><h2>{text("Choose forms and filters yourself", "Zelf formulieren en filters kiezen")}</h2></summary>
        <section className="period-report-card">
          <div className="period-report-copy"><p>{text("These forms and filters also apply to the ready-made report above. The period does not.", "Deze formulieren en filters gelden ook voor het kant-en-klare rapport hierboven. De periode niet.")}</p></div>
          <div className="period-report-types" role="radiogroup" aria-label={text("Report type", "Rapporttype")}>{reportChoices.map((choice) => <button className={reportChoice === choice.id ? "active" : ""} type="button" role="radio" aria-checked={reportChoice === choice.id} onClick={() => chooseReportType(choice.id)} key={choice.id}><strong>{choice.title}</strong><span>{choice.sections.length} {text("parts", "onderdelen")}</span></button>)}</div>
          <fieldset className="report-source-checklist">
            <legend>{text("Include in this report", "Opnemen in dit rapport")}</legend>
            {clientReportOptions.map((option) => <label key={option.id}><input type="checkbox" checked={includedClientOptions.includes(option.id)} onChange={() => toggleReportSection(option.id)} /><span>{option.label}</span></label>)}
            <div className="report-source-bulk">
              <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setIncludedClientOptions(clientReportOptions.map((option) => option.id))}><ListChecks size={15} aria-hidden="true" /> {text("Select all", "Alles selecteren")}</button>
              <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setIncludedClientOptions([])}><Eraser size={15} aria-hidden="true" /> {text("Clear", "Wissen")}</button>
            </div>
          </fieldset>
          <fieldset className="report-source-checklist report-options" data-report-options>
            <legend>{text("Report options", "Rapportopties")}</legend>
            <label className="form-field"><span>{text("Photos", "Foto's")}</span>
              <select value={photoMode} onChange={(event) => setPhotoMode(event.target.value as ReportPhotoMode)} disabled={!includedClientOptions.includes("photos")}>
                <option value="none">{text("None (list only)", "Geen (alleen lijst)")}</option>
                <option value="thumbnails">{text("Thumbnails", "Miniaturen")}</option>
                <option value="large">{text("Large", "Groot")}</option>
              </select>
            </label>
            <label><input type="checkbox" checked={withSignatures} onChange={(event) => setWithSignatures(event.target.checked)} /><span>{text("Signatures", "Handtekeningen")}</span></label>
            <label><input type="checkbox" checked={withSignoffLog} onChange={(event) => setWithSignoffLog(event.target.checked)} /><span>{text("Sign-off log", "Ondertekeningslog")}</span></label>
            <label><input type="checkbox" checked={openFromBefore} onChange={(event) => setOpenFromBefore(event.target.checked)} /><span>{text("Include records still open from before the period", "Ook registraties die nog open staan van vóór de periode")}</span></label>
            <label><input type="checkbox" checked={withResponses} onChange={(event) => setWithResponses(event.target.checked)} /><span>{text("Contractor responses", "Reacties van aannemers")}</span></label>
            <label className="form-field"><span>{text("Group by", "Groeperen op")}</span>
              <select value={groupBy} onChange={(event) => setGroupBy(event.target.value)} data-report-group-by>
                {reportGroupings.map((option) => <option value={option} key={option}>{reportGroupingLabels[option as keyof typeof reportGroupingLabels][language === "nl" ? "nl" : "en"]}</option>)}
              </select>
            </label>
            <label className="form-field"><span>{text("Detail", "Detailniveau")}</span>
              <select value={detail} onChange={(event) => setDetail(event.target.value as "full" | "summary")} data-report-detail>
                <option value="full">{text("Full report", "Volledig rapport")}</option>
                <option value="summary">{text("Summary", "Samenvatting")}</option>
              </select>
            </label>
          </fieldset>
          <ReportPresets today={today} onPick={pickPreset} />
          {/* The full library is a view of its own now; this points at it instead of
              hiding ten prompts behind a summary nobody opened. */}
          <button className="report-prompt-link" type="button" onClick={() => setReportView("prompts")}>
            <MessageCircle size={15} />
            <span>
              <strong>{text("Something this report cannot do?", "Iets wat dit rapport niet kan?")}</strong>
            </span>
            <ChevronRight size={15} />
          </button>
          <label className="form-field"><span>{text("From", "Van")}</span><input type="date" value={period.start} max={period.end} onChange={(event) => { setPeriod({ ...period, start: event.target.value }); setPeriodLabel(text("Period supervision report", "Supervisierapport over periode")); setPeriodPreset("custom"); }} /></label>
          <label className="form-field"><span>{text("Through", "Tot en met")}</span><input type="date" value={period.end} min={period.start} max={today} onChange={(event) => { setPeriod({ ...period, end: event.target.value }); setPeriodLabel(text("Period supervision report", "Supervisierapport over periode")); setPeriodPreset("custom"); }} /></label>
          {/* Reporting filters of the specification: discipline, type / category, status and priority. */}
          <SpecFacetFilterBar id="period-report-facets" facets={periodFacets} value={periodFilter} onChange={setPeriodFilter} />
          <div className="form-grid-2 report-scope-filters" data-report-scope>
            <label className="form-field"><span>{text("Building / area", "Gebouw / zone")}</span>
              <select value={reportScope.building} onChange={(event) => setReportScope({ ...reportScope, building: event.target.value, level: "" })}>
                <option value="">{text("All buildings", "Alle gebouwen")}</option>
                {buildings.map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}
              </select>
            </label>
            <label className="form-field"><span>{text("Level", "Niveau")}</span>
              <select value={reportScope.level} onChange={(event) => setReportScope({ ...reportScope, level: event.target.value })}>
                <option value="">{reportLevels.length ? text("All levels", "Alle niveaus") : text("No levels in the Location Register", "Geen niveaus in het locatieregister")}</option>
                {reportLevels.map((node) => <option key={node.id} value={node.id}>{node.code} {node.name}</option>)}
              </select>
            </label>
            <label className="form-field"><span>{text("Contractor / company", "Aannemer / bedrijf")}</span>
              <select value={reportScope.contractor} onChange={(event) => setReportScope({ ...reportScope, contractor: event.target.value })}>
                <option value="">{text("All companies", "Alle bedrijven")}</option>
                {parties.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
              </select>
            </label>
            <label className="form-field"><span>{text("Open / closed", "Open / gesloten")}</span>
              <select value={reportScope.state} onChange={(event) => setReportScope({ ...reportScope, state: event.target.value as typeof reportScope.state })}>
                <option value="all">{text("All", "Alle")}</option>
                <option value="open">{text("Open", "Open")}</option>
                <option value="closed">{text("Closed", "Gesloten")}</option>
              </select>
            </label>
          </div>
          {/* Word §11.1 "Output: preview on screen → PDF or Excel": the same pipeline as the files, without the photos. */}
          <div className="report-preview" data-report-preview>
            <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || !activeSections.length || !period.start || !period.end || period.end < period.start}
              onClick={() => makeReport(async () => {
                const { snapshot, extra } = await prepareReport(false);
                const lines = (extra.structure?.groups ?? []).flatMap((group) => group.lines).map((line) => ({ code: line.code, title: line.title, status: line.status }));
                setReportPreview({ counts: reportPreviewCounts(snapshot), lines: lines.slice(0, 200), total: lines.length });
              }, text("Preview updated.", "Voorbeeld bijgewerkt."))}><Eye size={15} aria-hidden="true" /> {text("Preview", "Voorbeeld")}</button>
            {reportPreview ? (
              <div className="report-preview-body" role="region" aria-label={text("Report preview", "Voorbeeld van het rapport")}>
                <p className="form-helper">{text(`${reportPreview.total} records · ${period.start} – ${period.end}`, `${reportPreview.total} registraties · ${period.start} – ${period.end}`)}{reportFilterText ? ` · ${reportFilterText}` : ""}</p>
                <ul className="report-preview-counts">
                  <li>Issues: {reportPreview.counts.issues}</li><li>NCR: {reportPreview.counts.ncr}</li><li>HSE: {reportPreview.counts.hse}</li>
                  <li>{text("HSE incidents", "HSE-incidenten")}: {reportPreview.counts.hse_incident}</li><li>{text("Inspections", "Inspecties")}: {reportPreview.counts.inspections}</li>
                  <li>{text("Photos", "Foto's")}: {reportPreview.counts.photos}</li><li>{text("Worker-days", "Mandagen")}: {reportPreview.counts.workforce}</li><li>{text("Open actions", "Open acties")}: {reportPreview.counts.actions}</li>
                  {Object.entries(reportPreview.counts.registers).map(([type, count]) => <li key={type}>{(language === "en" ? registerLabelsEnglish : registerLabels)[type] ?? typeText(type, text)}: {count}</li>)}
                </ul>
                <ul className="report-preview-lines">
                  {reportPreview.lines.map((line, index) => <li key={`${line.code}-${index}`}><strong>{line.code}</strong> {line.title}{line.status ? ` · ${statusText(line.status, text)}` : ""}</li>)}
                </ul>
              </div>
            ) : null}
          </div>
          <ReportDownloadButtons
            variant="prominent"
            className="report-create-button"
            disabled={busy || !activeSections.length || !period.start || !period.end || period.end < period.start}
            onDownloadPdf={() => makeReport(async () => { const { snapshot, extra } = await prepareReport(); const { downloadPeriodReportPdf } = await import("@/lib/reports/period-report-pdf"); await downloadPeriodReportPdf(snapshot, { sections: activeSections, topics: activeTopics, reportTitle, headerText: data.settings?.report_header, footerText: data.settings?.report_footer, ...extra }); }, text(`${periodLabel} for ${projectName} downloaded.`, `${periodLabel} voor ${projectName} gedownload.`))}
            onDownloadWord={() => makeReport(async () => { const { snapshot, extra } = await prepareReport(); const { downloadPeriodReportDocx } = await import("@/lib/reports/period-report-docx"); await downloadPeriodReportDocx(snapshot, { sections: activeSections, topics: activeTopics, reportTitle, headerText: data.settings?.report_header, footerText: data.settings?.report_footer, ...extra }); }, text(`${periodLabel} for ${projectName} downloaded as Word.`, `${periodLabel} voor ${projectName} als Word gedownload.`))}
            onDownloadExcel={() => makeReport(async () => { const { snapshot, extra, excelPhotos } = await prepareReport(); const { periodReportWorkbook } = await import("@/lib/reports/period-report-xlsx.mjs"); const title = reportTitle; const blob = await periodReportWorkbook(snapshot, { title, language, groupBy, detail, responses: extra.structure?.responses, signoffLog: extra.signoffLog ?? [], photos: excelPhotos, filters: reportFilterText }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `${title.replace(/[^\p{L}\p{N} ._-]+/gu, '-')} ${period.start} ${period.end}.xlsx`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }, text("Excel workbook downloaded.", "Excel-werkmap gedownload."))}
          />
          <PublishToClient
            client={client}
            projectId={projectId}
            buildingId={reportScope.building || (buildings[0]?.id ?? "")}
            title={reportTitle}
            periodStart={period.start}
            periodEnd={period.end}
            defaultType={publicationType}
            disabled={busy || !activeSections.length || !period.start || !period.end || period.end < period.start}
            buildPdf={async () => { const { snapshot, extra } = await prepareReport(); const { periodReportPdfFile } = await import("@/lib/reports/period-report-pdf"); return periodReportPdfFile(snapshot, { sections: activeSections, topics: activeTopics, reportTitle, headerText: data.settings?.report_header, footerText: data.settings?.report_footer, ...extra }); }}
          />
          <ReportTemplates client={client} projectId={projectId} current={builderSettings} canEdit={reportPermissions.can("reports.edit")} onApply={applyTemplate} onChanged={setSavedTemplates} reloadKey={templatesSaved} />
          <ReportSchedules client={client} projectId={projectId} templates={savedTemplates} people={reportPeople} canEdit={reportPermissions.can("reports.edit")} canPublish={reportPermissions.can("reports.distribute")} />
        </section>
        </details>
      ) : null}
      {reportView === "create" ? <RegisterReports client={client} projectId={projectId} projectName={projectName} data={data} parties={parties} actions={projectActions} /> : null}
      {reportView === "create" && reportPermissions.can("project.configure") ? <ReportSettingsAdmin key={projectId} client={client} projectId={projectId} /> : null}
      {reportView === "workflow" ? (
        <>
          <div className={`operation-alert report-next-step ${workflowStep ? "success" : "warning"}`} role="status">
            {workflowStep ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            <div><strong>{text("Current next step", "Wat nu?")}</strong><span>{workflowGuidance}</span></div>
            {openedReport && ["draft", "in_progress", "returned"].includes(reportStatus) && reportPermissions.can("reports.edit") ? (
              <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => void run(() => submitReportForReview(client, openedReport.id), text("The day report has been submitted for review.", "Het dagrapport is ter beoordeling ingediend."))}><ClipboardCheck size={15} /> {text("Submit for review", "Indienen ter beoordeling")}</button>
            ) : null}
            {openedReport ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => openDayReport("")}><ArrowLeft size={15} aria-hidden="true" /> {text("Back to today's report", "Terug naar het rapport van vandaag")}</button> : null}
            {/* The step the guidance names has to be one tap away from it. */}
            {!openedReport && reportId && openReportCheck && ["draft", "in_progress", "returned"].includes(reportStatus) ? (
              <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={openReportCheck}><ClipboardCheck size={15} /> {text("Check report", "Rapport controleren")}</button>
            ) : null}
          </div>
          {openedState?.error ? <p className="form-error" role="alert">{openedState.error}</p> : null}
          <section className="workflow-grid">
            <div className={`workflow-card ${workflowStep === 1 ? "current" : workflowStep > 1 ? "complete" : "locked"}`}><div className="workflow-icon"><ClipboardCheck size={19} /></div><h2>1. {text("Review", "Beoordeling")}</h2><p>{text("Approval fixes this version; it can no longer change. A returned report needs a reason.", "Goedkeuring zet deze versie vast; die kan daarna niet meer wijzigen. Terugsturen vraagt een reden.")}</p><label className="form-field"><span>{text("Review comment", "Opmerking bij de beoordeling")}</span><textarea rows={3} value={reviewComment} disabled={!mayReview} onChange={(event) => setReviewComment(event.target.value)} />{mayReview ? <DictateButton onText={(transcript) => setReviewComment((current) => appendDictation(current, transcript))} /> : null}</label>{canReview && !mayApprove ? <p className="form-helper">{mayReview ? text("Only someone who may approve reports can approve.", "Alleen wie rapporten mag goedkeuren kan dit vastzetten.") : text("Waiting for a lead supervisor or project manager.", "Wacht op een lead supervisor of projectleider.")}</p> : null}<div className="button-row"><button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || !reportId || !canReview || !mayReview || reviewComment.trim().length < 2} onClick={() => void run(() => reviewReport(client, reportId!, "returned", reviewComment), text("Report returned for correction with a reason.", "Rapport gemotiveerd teruggestuurd voor correctie."))}><Undo2 size={15} aria-hidden="true" /> {text("Return", "Terugsturen")}</button><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || !reportId || !canReview || !mayApprove || reviewComment.trim().length < 2} onClick={() => void run(() => reviewReport(client, reportId!, "approved", reviewComment), text("Report approved. This version can no longer be changed.", "Rapport goedgekeurd. Deze versie kan niet meer worden gewijzigd."))}><FileCheck2 size={15} /> {text("Approve and freeze", "Goedkeuren & vastzetten")}</button></div></div>
            <div className={`workflow-card ${workflowStep === 2 ? "current" : workflowStep > 2 ? "complete" : "locked"}`}><div className="workflow-icon"><FileCheck2 size={19} /></div><h2>2. {text("Signing declaration", "Ondertekenverklaring")}</h2><p>{text("Your name, role and signature are kept with this version. They cannot be changed or removed.", "Je naam, rol en handtekening worden bij deze versie bewaard. Ze kunnen niet worden gewijzigd of verwijderd.")}</p><details className="report-signature-legal"><summary>{text("About this signature", "Over deze handtekening")}</summary><p>{text("The legal level of this signature is not yet laid down in the contract; CODECO still has to decide this formally.", "Het juridische niveau van deze handtekening is nog niet in het contract vastgelegd; CODECO moet dit nog formeel kiezen.")}</p></details><label className="form-field"><span>{text("Sign as", "Onderteken als")}</span><select value={effectiveSignerRole} disabled={!maySign} onChange={(event) => setSignerRole(event.target.value)}>{signingWorkflow.map((rule) => <option value={rule.role} key={rule.role}>{roleLabels[rule.role] ?? rule.role.replaceAll("_", " ")}{rule.required ? ` · ${text("required", "verplicht")}` : ""}</option>)}</select><small>{text(`${signedRequiredRoles.length} of ${requiredRoles.length} required signatures recorded. You can only sign in a role you hold.`, `${signedRequiredRoles.length} van ${requiredRoles.length} verplichte handtekeningen gezet. Je kunt alleen tekenen in een rol die je hebt.`)}</small></label><label className="form-field"><span>{text("Declaration", "Verklaring")}</span><textarea rows={3} value={declaration} disabled={!maySign} onChange={(event) => setDeclaration(event.target.value)} />{maySign ? <DictateButton onText={(transcript) => setDeclaration((current) => appendDictation(current, transcript))} /> : null}</label>{/* The declaration is signed here and now, by hand, like every other document in the app. */}<SignatureField label={text("Sign this declaration", "Onderteken deze verklaring")} declaration={declaration} hint={text("The signature is stored with this version and cannot be changed.", "De handtekening wordt met deze versie bewaard en kan niet worden gewijzigd.")} nameSuggestion={currentUserName} value={reportSignature} onChange={setReportSignature} disabled={!canSign || !maySign} disabledHint={canSign ? text("You may not sign reports in this project.", "Je mag in dit project geen rapporten ondertekenen.") : text("You can sign after the report is approved.", "Je kunt tekenen nadat het rapport is goedgekeurd.")} /><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || !reportId || !canSign || !maySign || declaration.trim().length < 10 || !reportSignature} onClick={() => void run(async () => { await signReport(client, reportId!, effectiveSignerRole, reportSignature?.name || currentUserName, declaration, reportSignature?.image ?? null); setReportSignature(null); }, text("Signing declaration immutably linked to the report version.", "Ondertekenverklaring onveranderbaar aan de rapportversie gekoppeld."))}><FileCheck2 size={15} /> {text("Record signed declaration", "Ondertekende verklaring vastleggen")}</button></div>
            <div className={`workflow-card ${workflowStep === 3 ? "current" : "locked"}`}><div className="workflow-icon"><Users size={19} /></div><h2>3. {text("Distribution", "Distributie")}</h2><p>{text("This only records it. The app does not send the report.", "Dit legt het alleen vast. De app verstuurt het rapport niet.")}</p>{canDistribute && !mayDistribute ? <p className="form-helper">{text("The project manager or lead supervisor records this.", "De projectleider of lead supervisor legt dit vast.")}</p> : null}<label className="form-field"><span>{text("Recipient", "Ontvanger")}</span><input value={distribution.name} disabled={!mayDistribute} onChange={(event) => setDistribution({ ...distribution, name: event.target.value })} /></label><label className="form-field"><span>{text("Address / reference", "Adres / referentie")}</span><input value={distribution.address} disabled={!mayDistribute} onChange={(event) => setDistribution({ ...distribution, address: event.target.value })} /></label><label className="form-field"><span>{text("Channel", "Kanaal")}</span><select value={distribution.channel} disabled={!mayDistribute} onChange={(event) => setDistribution({ ...distribution, channel: event.target.value })}>{Object.entries(channelLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || !reportId || !canDistribute || !mayDistribute || distribution.name.trim().length < 2 || distribution.address.trim().length < 3} onClick={() => void run(() => recordDistribution(client, reportId!, distribution.name, distribution.address, distribution.channel), text("Noted who received this version.", "Genoteerd wie deze versie heeft ontvangen."))}><FileText size={15} /> {text("Record distribution", "Distributie registreren")}</button></div>
          </section>
        </>
      ) : null}
      {reportView === "history" ? (
        <>
          {/* The day, week and month reports are listed below; the issues, NCRs, inspections,
              technical instructions and other registered forms are in Assets & folders. */}
          <div className="form-actions report-forms-link">
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => openModule("assets")}><FolderOpen size={15} /> {text("Reports and registered forms", "Rapporten en geregistreerde formulieren")}</button>
          </div>
          <section className="report-archive">
            <header><div><h2>{text("Report history", "Rapporthistorie")}</h2></div><label className="form-field"><span>{text("Report type", "Rapporttype")}</span><select value={historyType} onChange={(event) => setHistoryType(event.target.value as typeof historyType)}><option value="all">{text("All reports", "Alle rapporten")}</option><option value="daily">{text("Daily", "Dagrapport")}</option><option value="weekly">{text("Weekly", "Weekrapport")}</option><option value="monthly">{text("Monthly", "Maandrapport")}</option></select></label></header>
            <div className="report-archive-list">
              {reportArchive.map((report) => <article id={report.type === "daily" ? recordAnchorId(report.id.slice("daily:".length)) : undefined} className={openHistoryId === report.id ? "open" : ""} key={report.id}>
                <button type="button" onClick={() => setOpenHistoryId((current) => current === report.id ? "" : report.id)}><span className={`report-type-badge ${report.type}`}>{report.type === "weekly" ? text("Weekly", "Week") : report.type === "monthly" ? text("Monthly", "Maand") : text("Daily", "Dag")}</span><span><strong>{report.title}</strong><small>{formatDay(report.start, locale)}{report.end !== report.start ? ` → ${formatDay(report.end, locale)}` : ""} · {text(`${report.count} day record(s)`, `${report.count} dagregistratie(s)`)}</small></span><span className="report-archive-progress"><b>{text(`${report.completeness}% filled in`, `${report.completeness}% ingevuld`)}</b><i><em style={{ width: `${report.completeness}%` }} /></i></span><ArrowRight size={15} /></button>
                {openHistoryId === report.id ? <div className="report-archive-detail">{report.type === "daily" ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => { openDayReport(report.id.slice("daily:".length)); setReportView("workflow"); }}><FileCheck2 size={15} /> {text("Open this day report", "Dit dagrapport openen")}</button> : null}<span>{text("Status", "Status")}: <strong>{statusText(report.status, text)}</strong></span>{report.type !== "daily" ? <span>{text(`${report.count} day ${report.count === 1 ? "report" : "reports"}, ${report.approved} approved.`, `${report.count} ${report.count === 1 ? "dagrapport" : "dagrapporten"}, ${report.approved} goedgekeurd.`)}</span> : null}<ReportDownloadButtons disabled={busy} onDownloadPdf={() => makeReport(async () => { if (report.type === "daily" && dayReportFixed(report.status)) { const fixed = await fixedDayReport(report.id.slice("daily:".length)); const { downloadFormalReportPdf } = await import("@/lib/reports/daily-report-pdf"); return downloadFormalReportPdf(...fixed); } const snapshot = await periodSnapshot(report.start, report.end); const { downloadPeriodReportPdf } = await import("@/lib/reports/period-report-pdf"); await downloadPeriodReportPdf(snapshot, { reportTitle: report.title, headerText: data.settings?.report_header, footerText: data.settings?.report_footer }); }, text("Archived report view downloaded.", "Rapportweergave uit de historie gedownload."))} onDownloadWord={() => makeReport(async () => { if (report.type === "daily" && dayReportFixed(report.status)) { const fixed = await fixedDayReport(report.id.slice("daily:".length)); const { downloadFormalReportDocx } = await import("@/lib/reports/daily-report-docx"); return downloadFormalReportDocx(...fixed); } const snapshot = await periodSnapshot(report.start, report.end); const { downloadPeriodReportDocx } = await import("@/lib/reports/period-report-docx"); await downloadPeriodReportDocx(snapshot, { reportTitle: report.title, headerText: data.settings?.report_header, footerText: data.settings?.report_footer }); }, text("Archived report view downloaded as Word.", "Rapportweergave uit de historie als Word gedownload."))} /></div> : null}
              </article>)}
              {!reportArchive.length ? <div className="empty-list-state"><Archive size={22} /><strong>{text("No reports for this filter", "Geen rapporten voor dit filter")}</strong></div> : null}
            </div>
          </section>
          <div className="report-history-heading">
            <h2>{text(`Report ${reportNumber}`, `Rapport ${reportNumber}`)}</h2>
            <p className="form-helper">{text("Open another day report in the list to see its versions.", "Open een ander dagrapport in de lijst om de versies daarvan te zien.")}</p>
          </div>
          <section className="report-history-grid">
            <HistoryColumn title={text("Fixed versions", "Vastgezette versies")} empty={text("No approved version yet.", "Nog geen goedgekeurde versie.")} rows={data.reportVersions.map((version) => <div className="history-version" key={version.id} title={`SHA-256 ${version.sha256}`}><span>{text("Revision", "Revisie")} {version.revision} · {formatDate(version.created_at, locale)} · SHA {version.sha256.slice(0, 12)}…</span><ReportDownloadButtons disabled={busy} onDownloadPdf={() => makeReport(async () => { const { downloadFormalReportPdf } = await import("@/lib/reports/daily-report-pdf"); await downloadFormalReportPdf(version.snapshot as FormalReportSnapshot, version.revision, version.sha256, signatureLines(version.id)); }, text(`Revision ${version.revision} downloaded.`, `Revisie ${version.revision} gedownload.`))} onDownloadWord={() => makeReport(async () => { const { downloadFormalReportDocx } = await import("@/lib/reports/daily-report-docx"); await downloadFormalReportDocx(version.snapshot as FormalReportSnapshot, version.revision, version.sha256, signatureLines(version.id)); }, text(`Revision ${version.revision} downloaded as Word.`, `Revisie ${version.revision} als Word gedownload.`))} /></div>)} />
            <HistoryColumn title={text("Reviews", "Beoordelingen")} empty={text("No review decision yet.", "Nog geen beoordelingsbesluit.")} rows={data.reportReviews.map((review) => `${statusLabels[review.decision] ?? review.decision} · ${review.comment} · ${formatDate(review.created_at, locale)}`)} />
            <HistoryColumn title={text("Declarations", "Verklaringen")} empty={text("No signing declaration yet.", "Nog geen ondertekenverklaring.")} rows={data.reportSignatures.map((signature) => `${signature.signer_name} · ${roleLabels[signature.signer_role] ?? codeText(signature.signer_role, text)} · ${formatDate(signature.signed_at, locale)}`)} />
            <HistoryColumn title={text("Distribution", "Distributie")} empty={text("No delivery recorded yet.", "Nog geen verzending geregistreerd.")} rows={data.reportDistributions.map((item) => `${item.recipient_name} · ${channelLabels[item.channel] ?? item.channel} · ${statusText(item.status, text)}`)} />
          </section>
          {mayReview && dayReportFixed(reportStatus) ? <div className="revision-bar"><div><strong>{text("Correction after freezing?", "Correctie na vastzetten?")}</strong><span>{text("Corrections start a new revision.", "Correcties starten een nieuwe revisie.")}</span></div><input value={revisionReason} onChange={(event) => setRevisionReason(event.target.value)} aria-label={text("Required revision reason", "Verplichte revisiereden")} placeholder={text("Required revision reason", "Verplichte revisiereden")} /><button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || !reportId || revisionReason.trim().length < 5} onClick={() => void run(() => startRevision(client, reportId!, revisionReason), text("New revision started. The original is unchanged.", "Nieuwe revisie gestart. Het origineel is ongewijzigd."))}><RotateCcw size={15} /> {text("Start revision", "Start revisie")}</button></div> : null}
        </>
      ) : null}
    </>
  );
}

const managementIcons = {
  overview: <Home size={16} />, information: <ScrollText size={16} />, settings: <Settings size={16} />, specification: <ListChecks size={16} />, portals: <Share2 size={16} />,
  documents: <FolderOpen size={16} />, structure: <Wrench size={16} />, templates: <ClipboardCheck size={16} />, backup: <DatabaseBackup size={16} />,
};

function AdminOperations({ focusRecordId, data, client, organizationId, projectId, projectName, reportStatus, buildingId, buildingName, buildings, companyEmployees, resolveUserName, projectActions, parties, canManageOrganization, openUserAdmin, openBuildings, openProjectArea, openActionCenter, createProjectAction, noteUnsavedSettings, openShareRecord, createShareAction, busy, run }: { openShareRecord?: (recordType: PortalShare["record_type"], recordId: string) => void; createShareAction?: CreateShareAction; focusRecordId: string; noteUnsavedSettings?: (unsaved: boolean) => void; data: OperationSnapshot; client: SupabaseClient; organizationId: string; projectId: string; projectName: string; reportStatus: string; buildingId: string; buildingName: string; buildings: BuildingOption[]; companyEmployees: InternalMember[]; resolveUserName: (userId: string | null) => string; projectActions: Array<{ id: string; title: string; action_number: string; status: string; priority: string; due_at: string | null; owner_user_id?: string | null }>; parties: ProjectParty[]; canManageOrganization: boolean; openUserAdmin: () => void; openBuildings: () => void; openProjectArea: (tab: "inspections" | "findings" | "registers" | "visual" | "submissions") => void; openActionCenter: () => void; createProjectAction: () => void; busy: boolean; run: (operation: () => Promise<unknown>, success: string | (() => string)) => Promise<boolean> }) {
  const { language, text, locale } = useLanguage();
  const permissions = useProjectPermissions();
  // A role that may not read a module sees a dash, not a zero that reads like a fact.
  const readsFindings = permissions.can("findings.read");
  const readsInspections = permissions.can("inspections.read");
  // The same rights the row rules of the database ask for each save.
  const canConfigure = permissions.can("project.configure");
  const canTemplates = permissions.can("templates.manage");
  const canAssign = permissions.can("actions.manage");
  const canBackup = permissions.can("backup.manage");
  const readOnlyLine = text("You can read this; changing it needs the right to set up the project.", "Je kunt dit lezen; wijzigen vraagt het recht om het project in te richten.");
  const [section, setSection] = useState<"overview" | "information" | "settings" | "specification" | "portals" | "documents" | "structure" | "templates" | "backup">(focusRecordId && permissions.can("portal.share") ? "portals" : "overview");
  /** Workflows & lists and Document settings lose what was typed when another section opens. */
  const [unsaved, noteUnsaved] = useState(false);
  const openSection = async (next: typeof section) => {
    if (next === section) return;
    if (unsaved && !(await askConfirm({ title: text("Leave without saving?", "Weggaan zonder opslaan?"), action: text("Leave", "Weggaan"), danger: true }))) return;
    setSection(next);
  };
  const queryClient = useQueryClient();
  const [structureBuildingId, setStructureBuildingId] = useState(() => resolveDefaultBuildingId(buildings, buildingId));
  const [template, setTemplate] = useState({ module: "inspection", code: "", name: "", prompts: "" });
  const [upload, setUpload] = useState<{ module: string; code: string; name: string; fileName: string; items: Record<string, unknown>[]; errors: string[] }>({ module: "inspection", code: "", name: "", fileName: "", items: [], errors: [] });
  /** Raised after an upload, so the file field starts empty and takes the same file again. */
  const [uploadRound, setUploadRound] = useState(0);
  const savedSettings = {
    // Numbers stay text while someone types: an emptied field is not a zero.
    maxFileSizeMb: String(data.settings?.max_file_size_mb ?? 100),
    leadHours: String(data.settings?.notification_lead_hours ?? 24),
    retentionDays: data.settings?.retention_days?.toString() ?? "",
    reportPrefix: data.settings?.report_prefix ?? "DR",
    pushNotificationsEnabled: data.settings?.push_notifications_enabled ?? true,
    defaultLanguage: data.settings?.default_language ?? "en",
    shiftStart: data.settings?.default_shift_start?.slice(0, 5) ?? "07:00",
    shiftEnd: data.settings?.default_shift_end?.slice(0, 5) ?? "16:00",
    disciplines: (data.settings?.disciplines ?? []).join("\n"),
    requiredLocationDepth: data.settings?.required_location_depth ?? "building",
    lowDays: String(data.settings?.finding_deadlines?.low ?? 14),
    mediumDays: String(data.settings?.finding_deadlines?.medium ?? 7),
    highDays: String(data.settings?.finding_deadlines?.high ?? 3),
    criticalDays: String(data.settings?.finding_deadlines?.critical ?? 1),
    reportSections: savedClientForms(data.settings?.report_sections) ?? [
      "photos", "works_ongoing", "works_completed", "workforce", "delays", "issues", "hse",
      "materials_delivery", "inspections", "technical_instructions", "change_order", "ncr",
      "deadlines", "hse_incident", "agreements_made",
    ],
    reportHeader: data.settings?.report_header ?? "",
    reportFooter: data.settings?.report_footer ?? "",
    modules: data.settings?.modules ?? {},
  };
  const [settings, setSettings] = useState(savedSettings);
  // Coming back just after a save, the new values arrive a moment later: show them, unless someone is already typing.
  const savedKey = settingsKey(savedSettings);
  const typedKey = settingsKey(settings);
  // Someone who is typing keeps what they changed; the other fields follow what somebody else saved.
  const [shownSettings, setShownSettings] = useState(savedSettings);
  const [sentKey, setSentKey] = useState("");
  if (savedKey !== settingsKey(shownSettings)) {
    setShownSettings(savedSettings);
    setSentKey("");
    setSettings(typedKey === sentKey ? savedSettings : keepTyped(settings, shownSettings, savedSettings));
  }
  /** The row as this screen last saved it, until the reloaded one arrives. */
  const lastSaved = useRef<{ from: OperationSnapshot["settings"]; row: NonNullable<OperationSnapshot["settings"]> } | null>(null);
  const rulesUnsaved = canConfigure && typedKey !== savedKey && typedKey !== sentKey;
  // The main menu asks the same question before it leaves Management.
  const settingsUnsaved = unsaved || rulesUnsaved;
  useEffect(() => {
    noteUnsavedSettings?.(settingsUnsaved);
    return () => noteUnsavedSettings?.(false);
  }, [settingsUnsaved, noteUnsavedSettings]);
  const [checkNumbers, setCheckNumbers] = useState(false);
  const numberLimits = { maxFileSizeMb: [1, 100], leadHours: [1, 720], retentionDays: [30, 36_500], lowDays: [0, 365], mediumDays: [0, 365], highDays: [0, 365], criticalDays: [0, 365] };
  const numberProblem = (key: keyof typeof numberLimits) => {
    const typed = settings[key].trim();
    const [least, most] = numberLimits[key];
    if (!typed) return key === "retentionDays" ? "" : key.endsWith("Days") ? text("Fill in the number of days.", "Vul het aantal dagen in.") : text("Fill in a number.", "Vul een getal in.");
    return Number.isInteger(Number(typed)) && Number(typed) >= least && Number(typed) <= most ? "" : text(`Fill in a whole number from ${least} to ${most}.`, `Vul een heel getal in van ${least} tot ${most}.`);
  };
  const numbersRefused = checkNumbers && (Object.keys(numberLimits) as Array<keyof typeof numberLimits>).some((key) => numberProblem(key));
  const numberField = (key: keyof typeof numberLimits, label: string) => <label className="form-field" key={key}><span>{label}</span><input type="number" min={numberLimits[key][0]} max={numberLimits[key][1]} value={settings[key]} aria-invalid={checkNumbers && Boolean(numberProblem(key))} onChange={(event) => setSettings({ ...settings, [key]: event.target.value })} />{checkNumbers && numberProblem(key) ? <small className="field-error">{numberProblem(key)}</small> : null}</label>;
  const [location, setLocation] = useState({ type: "zone", code: "", name: "", parentId: "", description: "" });
  const [party, setParty] = useState({ type: "contractor", code: "", name: "" });
  const [libraryCategory, setLibraryCategory] = useState("all");
  const [assignmentDrafts, setAssignmentDrafts] = useState<Record<string, string>>({});
  const [showAllTasks, setShowAllTasks] = useState(false);
  const latestScheduledBackup = data.backupRuns.find((item) => item.run_type === "scheduled" && item.status === "verified");
  const backupIsStale = (hoursSince(latestScheduledBackup?.verified_at) ?? Infinity) > backupStaleAfterHours;
  const openFindings = data.findings.filter((item) => !["closed", "cancelled", "rejected"].includes(item.status));
  const criticalFindings = openFindings.filter((item) => item.severity === "critical" || item.severity === "high");
  const activeInspections = data.inspections.filter((item) => item.status === "planned" || item.status === "in_progress" || item.status === "failed" || item.status === "ready_for_reinspection");
  const externalSubmissions = data.registerEntries.filter((entry) => ["rfi", "rfa", "inspection_request", "wcr"].includes(entry.register_type));
  const assignableActions = projectActions.filter((action) => !["verified", "cancelled"].includes(action.status));
  const employeeName = (userId: string | null | undefined) => {
    if (!userId) return text("Nobody yet", "Nog niemand");
    return resolveUserName(userId) || text("Name not available", "Naam niet beschikbaar");
  };
  const templatePrompts = template.prompts.split("\n").map((value) => value.trim()).filter(Boolean);
  const templateComplete = template.code.trim().length >= 2 && template.name.trim().length >= 3 && templatePrompts.length > 0;
  const addTemplate = () => {
    if (!templateComplete) return;
    void run(() => createChecklist(client, { organizationId, projectId, module: template.module, code: template.code, name: template.name, prompts: templatePrompts }), text("Checklist published. Earlier inspections keep their version.", "Checklist gepubliceerd. Eerdere inspecties behouden hun versie.")).then((okay) => { if (okay) setTemplate({ module: "inspection", code: "", name: "", prompts: "" }); });
  };
  const templateCard = (item: OperationSnapshot["templates"][number]) => <article className="template-card" key={item.id}><span>{item.code} · {text("version", "versie")} {item.version_number}</span><h3>{checklistText(item.name, language)}</h3><p>{item.items.length} {text("checkpoints", "controlepunten")} · {statusText(item.status, text)}</p></article>;
  const templatesInUse = data.templates.filter((item) => item.status === "published");
  const templatesNotInUse = data.templates.filter((item) => item.status !== "published");
  const saveRules = () => {
    if (!data.settings) return;
    setCheckNumbers(true);
    if ((Object.keys(numberLimits) as Array<keyof typeof numberLimits>).some((key) => numberProblem(key))) return;
    const from = data.settings;
    const row = lastSaved.current?.from === from ? lastSaved.current.row : from;
    void run(async () => { lastSaved.current = { from, row: await saveProjectSettings(client, row, {
      report_prefix: settings.reportPrefix,
      default_language: settings.defaultLanguage,
      // The database adds seconds; unchanged, the stored value goes back so it does not count as a change.
      default_shift_start: settings.shiftStart === row.default_shift_start?.slice(0, 5) ? row.default_shift_start : settings.shiftStart,
      default_shift_end: settings.shiftEnd === row.default_shift_end?.slice(0, 5) ? row.default_shift_end : settings.shiftEnd,
      max_file_size_mb: Number(settings.maxFileSizeMb),
      notification_lead_hours: Number(settings.leadHours),
      push_notifications_enabled: settings.pushNotificationsEnabled,
      email_notifications_enabled: false,
      retention_days: settings.retentionDays ? Number(settings.retentionDays) : null,
      disciplines: settings.disciplines.split("\n").map((item) => item.trim()).filter(Boolean),
      required_location_depth: settings.requiredLocationDepth,
      finding_deadlines: { low: Number(settings.lowDays), medium: Number(settings.mediumDays), high: Number(settings.highDays), critical: Number(settings.criticalDays) },
      report_sections: settings.reportSections,
      report_header: settings.reportHeader.trim() || null,
      report_footer: settings.reportFooter.trim() || null,
      modules: settings.modules,
      configuration_status: "active",
    }) }; }, text("Project rules saved.", "Projectregels opgeslagen.")).then((okay) => {
      if (!okay) return;
      setSentKey(typedKey);
      setCheckNumbers(false);
      // The shift times, disciplines and location detail of the day forms come from this copy.
      void queryClient.invalidateQueries({ queryKey: ["project-configuration", projectId] });
    });
  };
  return (
    <>
      <header className="secondary-header ui-page-header"><div><h1>{section === "overview" ? text("Management overview", "Beheeroverzicht") : text("Management", "Beheer")}</h1><span className="ui-page-header__code">{plainWord("management", text)}</span></div><div className="management-header-actions">{canManageOrganization ? <button className={`ui-button ${section === "overview" ? "ui-button--primary" : "ui-button--secondary"} ui-button--md`} type="button" onClick={openUserAdmin}><Users size={15} /> {text("Manage team", "Team beheren")}</button> : null}</div></header>
      <SectionNav
        label={text("Management sections", "Beheeronderdelen")}
        wrap
        items={([["overview", text("Overview", "Overzicht")], ["information", text("Project information", "Projectgegevens")], ["settings", text("Team & rules", "Team & regels")], ...(canConfigure ? [["specification", text("Workflows & lists", "Workflows & lijsten")]] as const : []), ...(permissions.can("portal.share") || canManageOrganization ? [["portals", text("Portals", "Portalen")]] as const : []), ...(canConfigure ? [["documents", text("Document settings", "Documentinstellingen")]] as const : []), ["structure", text("Project setup", "Projectinrichting")], ["templates", text("Quality standards", "Kwaliteitsstandaarden")], ...(canBackup ? [["backup", text("Backup & continuity", "Back-up & continuïteit")]] as const : [])] as const).map(([id, label]) => ({ id, label, icon: managementIcons[id], more: canConfigure && (id === "structure" || id === "templates" || id === "backup"), selected: section === id, onSelect: () => void openSection(id) }))}
      />
      {section === "documents" ? <DocumentSettings client={client} projectId={projectId} configuration={data.settings?.spec_configuration} noteUnsaved={noteUnsaved} /> : null}
      {section === "portals" ? (
        <div className="portal-section">
          {permissions.can("portal.share") ? <PortalRegister initialShareId={focusRecordId} client={client} projectId={projectId} parties={parties} openRecord={openShareRecord} createAction={createShareAction} /> : null}
          {canManageOrganization ? <PortalMembers client={client} projectId={projectId} parties={parties} /> : null}
        </div>
      ) : null}
      {section === "overview" ? <section className="management-overview">
        <div className="management-kpis">
          <button className={data.settings ? "healthy" : "attention"} type="button" onClick={() => setSection("settings")}><span><Settings size={16} aria-hidden="true" /> {text("Project configuration", "Projectconfiguratie")}</span><strong>{data.settings ? text("Active", "Actief") : text("Missing", "Ontbreekt")}</strong>{data.settings ? null : <small>{text("Fill in the project rules first", "Vul eerst de projectregels in")}</small>}</button>
          <button className={criticalFindings.length ? "attention" : ""} type="button" onClick={() => openProjectArea("findings")}><span><AlertTriangle size={16} aria-hidden="true" /> {text("Critical and high issues / NCRs", "Kritieke en hoge issues / NCR's")}</span><strong>{readsFindings ? criticalFindings.length : "–"}</strong><small>{readsFindings ? openFindings.length : "–"} {text("issues / NCRs still open", "issues / NCR's nog open")}</small></button>
          <button type="button" onClick={() => openProjectArea("inspections")}><span><ClipboardCheck size={16} aria-hidden="true" /> {text("Open inspections", "Open inspecties")}</span><strong>{readsInspections ? activeInspections.length : "–"}</strong><small>{readsInspections ? data.inspections.length : "–"} {text("inspections recorded", "inspecties geregistreerd")}</small></button>
          {canBackup ? <button className={backupIsStale ? "attention" : "healthy"} type="button" onClick={() => setSection("backup")}><span><DatabaseBackup size={16} aria-hidden="true" /> {text("Latest backup", "Laatste back-up")}</span><strong>{!latestScheduledBackup ? text("Missing", "Ontbreekt") : backupIsStale ? text("Too old", "Te oud") : text("Checked", "Gecontroleerd")}</strong><small>{latestScheduledBackup ? formatDate(latestScheduledBackup.verified_at, locale) : text("No checked backup yet", "Nog geen gecontroleerde back-up")}</small></button> : null}
        </div>
        <div className="management-columns">
          <article className="management-card ui-panel"><header className="ui-panel__heading"><h2>{text("Needs attention", "Vraagt aandacht")}</h2></header><div className="management-attention-list">{criticalFindings.length ? criticalFindings.slice(0, 4).map((item) => <button className="ui-list-row" type="button" key={item.id} onClick={() => openProjectArea("findings")}><span><strong>{item.title}</strong><small>{item.finding_number} · {statusText(item.status, text)}</small></span></button>) : <div className="management-clear"><CheckCircle2 size={18} /><span><strong>{text("No critical or high issues / NCRs", "Geen kritieke of hoge issues / NCR's")}</strong></span></div>}</div></article>
          <article className="management-card ui-panel"><header className="ui-panel__heading"><h2>{text("Settings", "Instellingen")}</h2></header><div className="management-control-list">{canManageOrganization ? <button type="button" onClick={openUserAdmin}><Users size={16} /><span><strong>{text("Team and access", "Team en toegang")}</strong></span></button> : null}{permissions.can("project.configure") ? <button type="button" onClick={() => setSection("settings")}><Settings size={16} /><span><strong>{text("Project rules", "Projectregels")}</strong></span></button> : null}{permissions.can("project.configure") ? <button type="button" onClick={() => setSection("structure")}><Wrench size={16} /><span><strong>{text("Structure and parties", "Structuur en partijen")}</strong></span></button> : null}{permissions.can("backup.manage") ? <button type="button" onClick={() => setSection("backup")}><DatabaseBackup size={16} /><span><strong>{text("Backups", "Back-ups")}</strong></span></button> : null}</div></article>
        </div>
        <section className="external-submission-center">
          <header><div><h2>{text("External parties", "Externe partijen")}</h2><p>{text("Submissions, decisions and task ownership", "Indieningen, besluiten en taakverdeling")}</p></div><div className="button-row">{permissions.can("records.create") ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => openProjectArea("submissions")}><FileText size={15} /> {text("Record external submission", "Externe indiening registreren")}</button> : null}</div></header>
          <div className="external-access-summary">
            <span><KeyRound size={17} /><strong>{text("With account", "Met account")}</strong><small>{text("Signs in to the portal; the role decides what they see and may do.", "Logt in op het portaal; de rol bepaalt wat zichtbaar is en mag.")}</small></span>
            <span><Link2 size={17} /><strong>{text("Without account", "Zonder account")}</strong><small>{text("Gets a link to one task. You can withdraw the link.", "Krijgt een link naar één taak. De link is in te trekken.")}</small></span>
            <span><Archive size={17} /><strong>{externalSubmissions.length} {externalSubmissions.length === 1 ? text("submission", "indiening") : text("submissions", "indieningen")}</strong><small>{externalSubmissions.filter((entry) => !["approved", "closed", "cancelled"].includes(entry.status)).length} {text("require a decision", "vragen een besluit")}</small></span>
          </div>
        </section>
          <section className="company-task-assignment ui-panel">
            <header>
              <div><h3>{text("Assign and redistribute project tasks", "Projecttaken toewijzen en herverdelen")}</h3></div>
              <div className="button-row">{permissions.can("actions.manage") ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={openActionCenter}><ClipboardCheck size={15} /> {text("Manage tasks", "Taken beheren")}</button> : null}{permissions.can("actions.manage") ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={createProjectAction}><Plus size={15} /> {text("Assign follow-up", "Opvolging toewijzen")}</button> : null}{canManageOrganization ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={openUserAdmin}><Users size={15} /> {text("Manage employees", "Medewerkers beheren")}</button> : null}</div>
            </header>
            {companyEmployees.length ? (
              <>
                <div className="employee-workload-strip">
                  {companyEmployees.map((employee) => {
                    const openCount = assignableActions.filter((action) => action.owner_user_id === employee.userId).length;
                    const projectRole = employee.projectRoles.find((role) => role.projectId === projectId);
                    return <span key={employee.userId}><strong>{employee.displayName?.trim() || employee.email}</strong><small>{projectRole?.roleName || employee.organizationRoles[0]?.name || text("Company employee", "Bedrijfsmedewerker")} · {openCount} {text("open", "open")}</small></span>;
                  })}
                </div>
                <div className="company-action-assignment-list">
                  {(showAllTasks ? assignableActions : assignableActions.slice(0, 8)).map((action) => {
                    const selectedUserId = assignmentDrafts[action.id] ?? action.owner_user_id ?? "";
                    const changed = Boolean(selectedUserId) && selectedUserId !== action.owner_user_id;
                    return <article key={action.id}>
                      <div><span className={`priority-dot ${action.priority}`} /><span><strong>{action.title}</strong><small>{action.action_number} · {statusText(action.status, text)} · {text("Current", "Huidig")}: {employeeName(action.owner_user_id)}</small></span></div>
                      {canAssign ? <><label className="form-field"><span>{text("Responsible employee", "Wie doet dit?")}</span><select value={selectedUserId} onChange={(event) => setAssignmentDrafts((current) => ({ ...current, [action.id]: event.target.value }))}><option value="">{text("Choose an employee", "Kies een medewerker")}</option>{companyEmployees.map((employee) => <option value={employee.userId} key={employee.userId}>{employee.displayName?.trim() || employee.email}</option>)}</select></label>
                      <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || !changed} onClick={() => void run(() => assignProjectAction(client, { actionId: action.id, ownerUserId: selectedUserId, note: "Assigned or reassigned by Management." }), text("Task assigned.", "Taak toegewezen.")).then((okay) => { if (okay) setAssignmentDrafts((current) => { const next = { ...current }; delete next[action.id]; return next; }); })}><UserPlus size={15} aria-hidden="true" /> {text("Assign", "Toewijzen")}</button></> : null}
                    </article>;
                  })}
                  {!assignableActions.length ? <div className="empty-list-state"><CheckCircle2 size={20} /><strong>{text("No open project tasks", "Geen open projecttaken")}</strong></div> : null}
                </div>
                {assignableActions.length > 8 && !showAllTasks ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setShowAllTasks(true)}><ChevronDown size={15} aria-hidden="true" /> {text(`Show all ${assignableActions.length}`, `Toon alle ${assignableActions.length}`)}</button> : null}
              </>
            ) : <div className="operation-alert warning"><Users size={18} /><div><strong>{text("No assignable company employees", "Geen toewijsbare eigen medewerkers")}</strong><span>{text("Add an active employee first.", "Voeg eerst een actieve medewerker toe.")}</span></div></div>}
          </section>
          <ControlledDocumentList projectId={projectId} entries={externalSubmissions} buildings={buildings} locationNodes={data.locationNodes} busy={busy} currentUserName={text("Company / owner reviewer", "Reviewer bedrijf / eigenaar")} client={client} run={run} />
        <div className="management-context"><div><span>{text("Current report", "Huidig rapport")}</span><strong>{statusText(reportStatus, text)}</strong></div><div><span>{text("Rooms and areas", "Ruimtes en zones")}</span><strong>{data.locationNodes.length}</strong></div><div><span>{text("Published checklists", "Gepubliceerde checklists")}</span><strong>{data.templates.filter((item) => item.status === "published").length}</strong></div><div><span>{text("Files", "Bestanden")}</span><strong>{data.files.length}</strong></div></div>
      </section> : null}
      {section === "information" ? <><ProjectInformationPanel key={projectId} client={client} projectId={projectId} canEdit={permissions.can("project.configure")} /><CompanyRegister key={`companies-${projectId}`} client={client} organizationId={organizationId} projectId={projectId} canEdit={canConfigure} /><PurchaseOrderRegister key={`orders-${projectId}`} client={client} projectId={projectId} canEdit={permissions.can("records.create")} /></> : null}
      {section === "specification" && canConfigure ? (
        <SpecConfigurationPanel client={client} projectId={projectId} configuration={data.settings?.spec_configuration} busy={busy} run={run} noteUnsaved={noteUnsaved} />
      ) : null}
      {section === "settings" ? (
        <section className="operation-panel">
          <div className="admin-card-grid">
            <div className="management-account">
              <h2>{text("Your account", "Je account")}</h2>
              <MfaSecurityCard client={client} />
              <p className="form-helper">{text("New phone? Ask your CODECO administrator.", "Nieuwe telefoon? Vraag je CODECO-beheerder.")}</p>
            </div>
            {canManageOrganization ? <button className="module-card" type="button" onClick={openUserAdmin}><span className="module-card-icon"><Users size={19} /></span><h2>{text("Users and access", "Gebruikers en toegang")}</h2><p>{text("Only administrators can create accounts and assign roles.", "Alleen beheerders kunnen accounts aanmaken en rollen toewijzen.")}</p><ArrowRight size={16} aria-hidden="true" /></button> : null}
            <div className="operation-form">
              <div className="operation-form-heading"><div><h2>{text("Project rules", "Projectregels")}</h2></div><span className={`task-status ui-status-badge ${data.settings?.configuration_status === "active" ? "ui-status-badge--green" : ""}`}>{data.settings?.configuration_status === "active" ? text("Active", "Actief") : data.settings?.configuration_status === "ready" ? text("Ready", "Gereed") : text("Not set up yet", "Nog niet ingericht")}</span></div>
              {canConfigure ? null : <p className="form-helper">{readOnlyLine}</p>}
              {rulesUnsaved ? <span className="settings-unsaved" role="status">{text("Not saved yet", "Nog niet opgeslagen")}</span> : null}
              <fieldset className="settings-fields" disabled={!canConfigure}>
              <div className="form-grid-2">
                <label className="form-field"><span>{text("Report prefix", "Rapportprefix")}</span><input value={settings.reportPrefix} onChange={(event) => setSettings({ ...settings, reportPrefix: event.target.value.toUpperCase() })} /></label>
                <label className="form-field"><span>{text("Default language", "Standaardtaal")}</span><select value={settings.defaultLanguage} onChange={(event) => setSettings({ ...settings, defaultLanguage: event.target.value })}><option value="en">English</option><option value="nl">Nederlands</option></select></label>
                <label className="form-field"><span>{text("Default shift start", "Standaard starttijd")}</span><TimeField label={text("Default shift start", "Standaard starttijd")} value={settings.shiftStart} onChange={(value) => setSettings({ ...settings, shiftStart: value })} /></label>
                <label className="form-field"><span>{text("Default shift end", "Standaard eindtijd")}</span><TimeField label={text("Default shift end", "Standaard eindtijd")} value={settings.shiftEnd} onChange={(value) => setSettings({ ...settings, shiftEnd: value })} /></label>
                <label className="form-field"><span>{text("Required location detail", "Verplicht locatieniveau")}</span><select value={settings.requiredLocationDepth} onChange={(event) => setSettings({ ...settings, requiredLocationDepth: event.target.value as typeof settings.requiredLocationDepth })}><option value="building">{text("Building", "Gebouw")}</option><option value="floor">{text("Floor", "Verdieping")}</option><option value="room">{text("Room", "Ruimte")}</option><option value="element">{text("Element", "Element")}</option></select></label>
                {numberField("maxFileSizeMb", text("File limit (MB)", "Bestandslimiet (MB)"))}
                {numberField("leadHours", text("Reminder before deadline (hours)", "Herinnering vóór deadline (uur)"))}
                {numberField("retentionDays", text("Retention period (days)", "Bewaartermijn (dagen)"))}
              </div>
              <p className="form-helper">{text("The retention period is written down for your own archive: nothing is deleted automatically. Everyone picks the language of the app on their own device; the language of the reports is set under Report settings.", "De bewaartermijn leg je vast voor je eigen archief: er wordt niets automatisch verwijderd. De taal van de app kiest iedereen op het eigen apparaat; de taal van de rapporten staat bij Rapportinstellingen.")}</p>
              <label className="form-field"><span>{text("Workforce disciplines · one per line", "Workforce-disciplines · één per regel")}</span><textarea rows={7} value={settings.disciplines} onChange={(event) => setSettings({ ...settings, disciplines: event.target.value })} /><DictateButton onText={(transcript) => setSettings((current) => ({ ...current, disciplines: appendDictation(current.disciplines, transcript) }))} /></label>
              <div className="form-grid-2">
                {([
                  ["lowDays", text("Low severity deadline (days)", "Deadline lage ernst (dagen)")],
                  ["mediumDays", text("Medium severity deadline (days)", "Deadline middelhoge ernst (dagen)")],
                  ["highDays", text("High severity deadline (days)", "Deadline hoge ernst (dagen)")],
                  ["criticalDays", text("Critical severity deadline (days)", "Deadline kritieke ernst (dagen)")],
                ] as const).map(([key, label]) => numberField(key, label))}
              </div>
              <div className="click-answer-block">
                <strong>{text("Active project modules", "Actieve projectmodules")}</strong>
                <div className="quick-issue-presets toggle-presets">{Object.entries({
                  attendance: text("Workforce", "Workforce"), inspections: text("Inspections", "Inspecties"),
                  quality: text("Issues & NCR", "Issues & NCR"), hse: "HSE", actions: text("Actions", "Acties"),
                  documents: text("Documents", "Documenten"), visual_evidence: text("Visual evidence", "Visueel bewijs"),
                }).map(([module, label]) => <button className={settings.modules[module] !== false ? "active" : ""} type="button" aria-pressed={settings.modules[module] !== false} onClick={() => setSettings({ ...settings, modules: { ...settings.modules, [module]: settings.modules[module] === false } })} key={module}>{label}</button>)}</div>
              </div>
              <div className="click-answer-block">
                <strong>{text("Client report sections", "Secties in klantrapport")}</strong>
                <div className="quick-issue-presets toggle-presets">{[
                  ["photos", text("Photos", "Foto's")],
                  ["works_ongoing", text("Works ongoing", "Werkzaamheden gaande")],
                  ["works_completed", text("Works completed", "Werkzaamheden afgerond")],
                  ["workforce", "Workforce"],
                  ["delays", text("Delays", "Vertragingen")],
                  ["issues", "Issues"],
                  ["hse", "HSE"],
                  ["materials_delivery", text("Materials delivery", "Materiaallevering")],
                  ["inspections", text("Inspections", "Inspecties")],
                  ["technical_instructions", text("Technical instructions", "Technische instructies")],
                  ["change_order", text("Change order · CO", "Wijzigingsopdracht · CO")],
                  ["ncr", "NCR"],
                  ["deadlines", text("Deadlines", "Deadlines")],
                  ["hse_incident", text("HSE incident", "HSE-incident")],
                  ["agreements_made", text("Agreements made", "Gemaakte afspraken")],
                ].map(([sectionName, label]) => <button className={settings.reportSections.includes(sectionName) ? "active" : ""} type="button" aria-pressed={settings.reportSections.includes(sectionName)} onClick={() => setSettings({ ...settings, reportSections: settings.reportSections.includes(sectionName) ? settings.reportSections.filter((item) => item !== sectionName) : [...settings.reportSections, sectionName] })} key={sectionName}>{label}</button>)}</div>
              </div>
              <div className="form-grid-2">
                <label className="form-field"><span>{text("Report header", "Rapportkop")}</span><input value={settings.reportHeader} onChange={(event) => setSettings({ ...settings, reportHeader: event.target.value })} /></label>
                <label className="form-field"><span>{text("Report footer", "Rapportvoettekst")}</span><input value={settings.reportFooter} onChange={(event) => setSettings({ ...settings, reportFooter: event.target.value })} /></label>
              </div>
              <label className="confirmation-check"><input type="checkbox" checked={settings.pushNotificationsEnabled} onChange={(event) => setSettings({ ...settings, pushNotificationsEnabled: event.target.checked })} /><span><strong>{text("Automatic push notifications for deadlines", "Automatische pushmeldingen voor deadlines")}</strong><small>{text("The in-app inbox keeps the auditable copy.", "De inbox bewaart de auditeerbare kopie.")}</small></span></label>
              </fieldset>
              {canConfigure ? <>
                {numbersRefused ? <p className="field-error" role="alert">{text("Not saved. Check the marked numbers.", "Niet opgeslagen. Controleer de gemarkeerde getallen.")}</p> : null}
                {rulesUnsaved ? <span className="settings-unsaved">{text("Not saved yet", "Nog niet opgeslagen")}</span> : null}
                <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || !data.settings || settings.disciplines.split("\n").filter((item) => item.trim()).length === 0 || settings.reportSections.length === 0} onClick={saveRules}><Save size={15} /> {text("Save all project parameters", "Sla alle projectparameters op")}</button>
              </> : null}
            </div>
          </div>
        </section>
      ) : null}
      {section === "structure" ? <section className="operation-panel">{canConfigure ? null : <p className="form-helper">{readOnlyLine}</p>}<div className="admin-card-grid"><div className="operation-form"><h2>{text("Location tree", "Locatieboom")} · {buildings.find((item) => item.id === structureBuildingId)?.name ?? buildingName}</h2><div className="structure-building-row"><BuildingPicker id="structure-building" buildings={buildings} value={structureBuildingId} onChange={setStructureBuildingId} /><button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={openBuildings}><Building2 size={15} aria-hidden="true" /> {text("Buildings", "Gebouwen")}</button></div>{canConfigure ? <><div className="form-grid-2"><label className="form-field"><span>Type</span><select value={location.type} onChange={(event) => setLocation({ ...location, type: event.target.value })}><option value="zone">{text("Zone", "Zone")}</option><option value="floor">{text("Floor", "Verdieping")}</option><option value="room">{text("Room", "Ruimte")}</option><option value="element">{text("Element", "Element")}</option><option value="work_package">{text("Work package", "Werkpakket")}</option></select></label><label className="form-field"><span>Code</span><input value={location.code} onChange={(event) => setLocation({ ...location, code: event.target.value })} /></label></div><label className="form-field"><span>{text("Name", "Naam")}</span><input value={location.name} onChange={(event) => setLocation({ ...location, name: event.target.value })} /></label><label className="form-field"><span>{text("Parent location", "Bovenliggende locatie")}</span><select value={location.parentId} onChange={(event) => setLocation({ ...location, parentId: event.target.value })}><option value="">{text("Directly under", "Direct onder")} {buildings.find((item) => item.id === structureBuildingId)?.name ?? buildingName}</option>{data.locationNodes.filter((node) => node.building_id === structureBuildingId).map((node) => <option value={node.id} key={node.id}>{node.code} · {node.name}</option>)}</select></label><label className="form-field"><span>{text("Notes", "Toelichting")}</span><input value={location.description} onChange={(event) => setLocation({ ...location, description: event.target.value })} /></label><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || location.code.trim().length < 1 || location.name.trim().length < 2} onClick={() => void run(() => createLocationNode(client, { organizationId, projectId, buildingId: structureBuildingId, parentId: location.parentId, type: location.type, code: location.code, name: location.name, description: location.description }), text("Location added.", "Locatie toegevoegd.")).then((okay) => { if (okay) setLocation({ type: "zone", code: "", name: "", parentId: "", description: "" }); })}><Plus size={15} /> {text("Add location", "Locatie toevoegen")}</button></> : null}<div className="compact-register">{data.locationNodes.filter((node) => node.building_id === structureBuildingId).map((node) => <span key={node.id}><strong>{node.code}</strong> {node.name} · {typeText(node.node_type, text)}</span>)}</div></div><div className="operation-form"><h2>{text("Project parties", "Projectpartijen")}</h2>{canConfigure ? <><div className="form-grid-2"><label className="form-field"><span>Type</span><select value={party.type} onChange={(event) => setParty({ ...party, type: event.target.value })}><option value="client">{text("Client", "Opdrachtgever")}</option><option value="supervisor">Supervisor</option><option value="contractor">{text("Contractor", "Aannemer")}</option><option value="subcontractor">{text("Subcontractor", "Onderaannemer")}</option><option value="supplier">{text("Supplier", "Leverancier")}</option><option value="consultant">{text("Consultant", "Adviseur")}</option><option value="other">{text("Other", "Overig")}</option></select></label><label className="form-field"><span>Code</span><input value={party.code} onChange={(event) => setParty({ ...party, code: event.target.value })} /></label></div><label className="form-field"><span>{text("Name", "Naam")}</span><input value={party.name} onChange={(event) => setParty({ ...party, name: event.target.value })} /></label><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || party.code.trim().length < 1 || party.name.trim().length < 2} onClick={() => void run(() => createProjectParty(client, { organizationId, projectId, code: party.code, name: party.name, type: party.type }), text("Project party added.", "Projectpartij toegevoegd.")).then((okay) => { if (okay) setParty({ type: "contractor", code: "", name: "" }); })}><Plus size={15} /> {text("Add party", "Partij toevoegen")}</button></> : null}<div className="compact-register">{parties.map((item) => <span key={item.id}><strong>{item.name}</strong> {partyTypeText(item.type, text)}</span>)}</div></div></div></section> : null}
      {section === "templates" ? (
        <section className="operation-panel checklist-management">
          {canTemplates ? null : <p className="form-helper">{text("You can read this; changing it needs the right to manage checklists.", "Je kunt dit lezen; wijzigen vraagt het recht om checklists te beheren.")}</p>}
          {templatesInUse.length ? <><h2>{text("In use in this project", "In gebruik in dit project")}</h2><div className="template-grid">{templatesInUse.map(templateCard)}</div></> : null}
          {templatesNotInUse.length ? <details className="custom-checklist-details"><summary>{text(`Not in use (${templatesNotInUse.length})`, `Niet in gebruik (${templatesNotInUse.length})`)}</summary><div className="template-grid">{templatesNotInUse.map(templateCard)}</div></details> : null}
          <div className="checklist-library-header">
            <div><h2>{text(`${data.checklistLibrary.length} ready-to-install construction checklists`, `${data.checklistLibrary.length} direct installeerbare bouwchecklists`)}</h2><p>{text("Installing creates a project version; completed inspections keep their original version.", "Installeren maakt een projectversie; afgeronde inspecties behouden hun oorspronkelijke versie.")}</p></div>
            <label className="form-field"><span>{text("Category", "Categorie")}</span><select value={libraryCategory} onChange={(event) => setLibraryCategory(event.target.value)}><option value="all">{text(`All ${data.checklistLibrary.length}`, `Alle ${data.checklistLibrary.length}`)}</option>{[...new Set(data.checklistLibrary.map((item) => item.category))].map((category) => <option value={category} key={category}>{checklistText(category, language)}</option>)}</select></label>
          </div>
          <div className="checklist-library-grid">
            {data.checklistLibrary.filter((item) => libraryCategory === "all" || item.category === libraryCategory).map((item) => {
              const installed = data.templates.some((templateItem) => templateItem.project_id === projectId && templateItem.code === item.code && templateItem.status === "published");
              return <article className="checklist-library-card" key={item.code}><span>{item.code} · {checklistText(item.category, language)}</span><h3>{checklistText(item.name, language)}</h3><small>{item.prompts.length} {text("mandatory checkpoints", "verplichte controlepunten")}</small>{canTemplates || installed ? <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || installed} onClick={() => void run(() => installChecklistLibraryTemplate(client, projectId, item.code), text(`${checklistText(item.name, language)} installed as a project checklist.`, `${checklistText(item.name, language)} als projectchecklist geïnstalleerd.`))}>{installed ? <CheckCircle2 size={15} /> : <Plus size={15} />} {installed ? text("Installed", "Geïnstalleerd") : text("Install checklist", "Installeer checklist")}</button> : null}</article>;
            })}
          </div>
          {canTemplates ? <><details className="custom-checklist-details"><summary>{text("Upload a checklist (xlsx or csv)", "Upload een checklist (xlsx of csv)")}</summary><div className="operation-form"><h2>{text("Upload a project checklist", "Projectchecklist uploaden")}</h2><p>{text("Columns: section, prompt, type, required, guidance, unit. Only prompt is required. A code that exists gets the next version; inspections already started keep their version.", "Kolommen: sectie, controlepunt, type, verplicht, toelichting, eenheid. Alleen het controlepunt is verplicht. Een bestaande code krijgt de volgende versie; gestarte inspecties behouden hun versie.")}</p><div className="form-grid-2"><label className="form-field"><span>{text("Module", "Module")}</span><select value={upload.module} onChange={(event) => setUpload({ ...upload, module: event.target.value })}><option value="inspection">{text("Inspection", "Inspectie")}</option><option value="hse">HSE</option><option value="delivery">{text("Delivery", "Levering")}</option><option value="test">{text("Test / measurement", "Test / meting")}</option></select></label><label className="form-field"><span>Code</span><input value={upload.code} onChange={(event) => setUpload({ ...upload, code: event.target.value })} placeholder={text("For example CONC-01", "Bijv. BETON-01")} /></label></div><label className="form-field"><span>{text("Name", "Naam")}</span><input value={upload.name} onChange={(event) => setUpload({ ...upload, name: event.target.value })} /></label><label className="form-field"><span>{text("File", "Bestand")}</span><input key={uploadRound} type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; void readChecklistFile(file).then((result) => setUpload((current) => ({ ...current, fileName: file.name, items: result.items, errors: result.errors }))).catch(() => setUpload((current) => ({ ...current, fileName: file.name, items: [], errors: [text("The file could not be read.", "Het bestand kon niet worden gelezen.")] }))); }} /></label>{upload.fileName ? <p role="status">{upload.errors.length ? upload.errors.slice(0, 5).join(" ") : text(`${upload.items.length} checkpoint(s) read from ${upload.fileName}.`, `${upload.items.length} controlepunt(en) gelezen uit ${upload.fileName}.`)}</p> : null}<button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || upload.errors.length > 0 || upload.items.length === 0 || upload.code.trim().length < 2 || upload.name.trim().length < 2} onClick={() => void run(() => uploadChecklist(client, { projectId, module: upload.module, code: upload.code, name: upload.name, items: upload.items }), text("Checklist uploaded and published as the next version.", "Checklist geüpload en als volgende versie gepubliceerd.")).then((okay) => { if (okay) { setUpload({ module: "inspection", code: "", name: "", fileName: "", items: [], errors: [] }); setUploadRound((round) => round + 1); } })}><Upload size={15} /> {text("Upload and publish", "Uploaden en publiceren")}</button></div></details>
          <details className="custom-checklist-details"><summary>{text("Create a custom project checklist", "Maak een eigen projectchecklist")}</summary><div className="operation-form"><h2>{text("Publish new project checklist", "Nieuwe projectchecklist publiceren")}</h2><div className="form-grid-2"><label className="form-field"><span>{text("Module", "Module")}</span><select value={template.module} onChange={(event) => setTemplate({ ...template, module: event.target.value })}><option value="inspection">{text("Inspection", "Inspectie")}</option><option value="hse">HSE</option><option value="delivery">{text("Delivery", "Levering")}</option><option value="test">{text("Test / measurement", "Test / meting")}</option></select></label><label className="form-field"><span>Code</span><input value={template.code} onChange={(event) => setTemplate({ ...template, code: event.target.value })} placeholder={text("For example CONC-01", "Bijv. BETON-01")} /></label></div><label className="form-field"><span>{text("Name", "Naam")}</span><input value={template.name} onChange={(event) => setTemplate({ ...template, name: event.target.value })} /></label><label className="form-field"><span>{text("Checkpoints · one per line", "Controlepunten · één per regel")}</span><textarea rows={6} value={template.prompts} onChange={(event) => setTemplate({ ...template, prompts: event.target.value })} /><DictateButton onText={(transcript) => setTemplate((current) => ({ ...current, prompts: appendDictation(current.prompts, transcript) }))} /></label><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy || !templateComplete} onClick={addTemplate}><Send size={15} /> {text("Publish checklist", "Checklist publiceren")}</button>{templateComplete ? null : <small className="form-helper">{text("Fill in code, name and at least one point.", "Vul code, naam en minstens één punt in.")}</small>}</div></details></> : null}
        </section>
      ) : null}
      {section === "backup" && canBackup ? (
        <BackupCenter
          client={client}
          data={data}
          organizationId={organizationId}
          projectId={projectId}
          projectName={projectName}
          canBackup={canBackup}
          isStorageGatewayConfigured={isStorageGatewayConfigured}
          busy={busy}
          run={run}
        />
      ) : null}
    </>
  );
}

const readinessStatusLabels: Record<ProductionReadinessItem["status"], string> = {
  todo: "Nog te doen",
  in_progress: "In uitvoering",
  done: "Gereed",
  not_applicable: "Niet van toepassing",
};

const readinessStatusLabelsEnglish: Record<ProductionReadinessItem["status"], string> = {
  todo: "To do", in_progress: "In progress", done: "Done", not_applicable: "Not applicable",
};

const readinessCategoryLabels: Record<ProductionReadinessItem["category"], string> = {
  accounts: "Accounts",
  configuration: "Configuratie",
  operations: "Beheer",
  legal: "Besluiten",
  acceptance: "Acceptatie",
};

const readinessCategoryLabelsEnglish: Record<ProductionReadinessItem["category"], string> = {
  accounts: "Accounts", configuration: "Configuration", operations: "Operations",
  legal: "Decisions", acceptance: "Acceptance",
};

// Kept for historical records but intentionally no longer exposed in Management.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function ReadinessChecklist({ items, editable, busy, run, client }: { items: ProductionReadinessItem[]; editable: boolean; busy: boolean; run: (operation: () => Promise<unknown>, success: string) => Promise<boolean>; client: SupabaseClient }) {
  const { text } = useLanguage();
  const completed = items.filter((item) => item.status === "done" || item.status === "not_applicable").length;
  const blockingOpen = items.filter((item) => item.blocking && item.status !== "done" && item.status !== "not_applicable").length;
  const percentage = items.length ? Math.round((completed / items.length) * 100) : 0;

  return (
    <section className="operation-panel readiness-panel">
      <div className={`readiness-summary ${blockingOpen ? "blocked" : "ready"}`}>
        <div className="readiness-summary-icon">{blockingOpen ? <AlertTriangle size={22} /> : <ShieldCheck size={22} />}</div>
        <div className="readiness-summary-copy"><span>{text("Production status", "Productiestatus")}</span><strong>{blockingOpen ? text(`${blockingOpen} blocking item(s) open`, `${blockingOpen} blokkerend(e) punt(en) open`) : text("Go-live checklist complete", "Go-live checklist voltooid")}</strong><p>{text(`${completed} of ${items.length} items completed`, `${completed} van ${items.length} punten afgerond`)} · {percentage}%</p></div>
        <div className="readiness-progress" aria-label={text(`${percentage} percent complete`, `${percentage} procent gereed`)}><span style={{ width: `${percentage}%` }} /></div>
      </div>
      <div className="operation-alert warning"><AlertTriangle size={18} /><div><strong>{text("Evidence references, never secrets", "Bewijsreferenties, nooit geheimen")}</strong><span>{text("Enter only ticket numbers, dates, names or locations. Never paste passwords, tokens or recovery codes.", "Voer alleen ticketnummers, datums, namen of locaties in. Plak nooit wachtwoorden, tokens of herstelcodes.")}</span></div></div>
      {!editable ? <div className="operation-alert"><ShieldCheck size={18} /><div><strong>{text("Read only", "Alleen-lezen")}</strong><span>{text("Only an administrator can change this.", "Alleen een beheerder kan dit wijzigen.")}</span></div></div> : null}
      <div className="readiness-list">
        {items.map((item) => <ReadinessItem key={`${item.id}:${item.status}:${item.evidence ?? ""}`} item={item} editable={editable} busy={busy} run={run} client={client} />)}
      </div>
    </section>
  );
}

function ReadinessItem({ item, editable, busy, run, client }: { item: ProductionReadinessItem; editable: boolean; busy: boolean; run: (operation: () => Promise<unknown>, success: string) => Promise<boolean>; client: SupabaseClient }) {
  const { language, locale, text } = useLanguage();
  const statusLabels = language === "en" ? readinessStatusLabelsEnglish : readinessStatusLabels;
  const categoryLabels = language === "en" ? readinessCategoryLabelsEnglish : readinessCategoryLabels;
  const [status, setStatus] = useState<ProductionReadinessItem["status"]>(item.status);
  const [evidence, setEvidence] = useState(item.evidence ?? "");

  const requiresEvidence = status === "done" || status === "not_applicable";
  const unchanged = status === item.status && evidence.trim() === (item.evidence ?? "");

  return (
    <article className={`readiness-item ${item.status === "done" || item.status === "not_applicable" ? "complete" : ""}`}>
      <div className="readiness-item-main">
        <div className="readiness-item-heading"><div><span className="record-number">{categoryLabels[item.category]} · {item.code}</span><h2>{item.title}</h2></div>{item.blocking ? <span className="readiness-blocker">{text("Blocking", "Blokkerend")}</span> : <span className="readiness-optional">{text("Non-blocking", "Niet-blokkerend")}</span>}</div>
        <p>{item.description}</p>
        <span className="readiness-owner">{text("Owner", "Eigenaar")}: {item.owner_hint}{item.completed_at ? ` · ${text("Completed", "Afgerond")} ${formatDate(item.completed_at, locale)}` : ""}</span>
      </div>
      <div className="readiness-item-controls">
        <label className="form-field"><span>Status</span><select value={status} disabled={!editable || busy} onChange={(event) => setStatus(event.target.value as ProductionReadinessItem["status"])}>{Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        <label className="form-field readiness-evidence"><span>{text("Evidence reference", "Bewijsreferentie")}{requiresEvidence ? text(" · required", " · verplicht") : ""}</span><textarea rows={2} maxLength={1000} value={evidence} disabled={!editable || busy} onChange={(event) => setEvidence(event.target.value)} placeholder={text("For example ticket CODECO-42 · checked 18-07-2026 by administrator", "Bijv. ticket CODECO-42 · gecontroleerd 18-07-2026 door beheerder")} />{editable && !busy ? <DictateButton onText={(transcript) => setEvidence((current) => appendDictation(current, transcript))} /> : null}</label>
        <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={!editable || busy || unchanged || (requiresEvidence && evidence.trim().length < 5)} onClick={() => void run(() => updateProductionReadiness(client, item.id, status, evidence), text(`${item.code} updated centrally and recorded in the audit log.`, `${item.code} centraal bijgewerkt en in het auditlog vastgelegd.`))}><Save size={15} /> {text("Save status", "Status opslaan")}</button>
      </div>
    </article>
  );
}

function MfaSecurityCard({ client }: { client: SupabaseClient }) {
  const { text } = useLanguage();
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [factorId, setFactorId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void client.auth.mfa.listFactors().then(({ data, error: listError }) => {
      if (!active) return;
      if (listError) setError(userFacingError(listError, text));
      setVerified(Boolean(data?.totp.some((factor) => factor.status === "verified")));
      setLoading(false);
    });
    return () => { active = false; };
  }, [client, text]);

  const enroll = async () => {
    setLoading(true);
    setError("");
    // A set-up that was never confirmed keeps its name and would refuse a new one.
    const earlier = await client.auth.mfa.listFactors();
    for (const factor of earlier.data?.all.filter((item) => item.status !== "verified") ?? []) await client.auth.mfa.unenroll({ factorId: factor.id });
    const result = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: "CODECO Supervisie" });
    if (result.error) setError(userFacingError(result.error, text));
    else {
      setFactorId(result.data.id);
      setQrCode(result.data.totp.qr_code);
      setSecret(result.data.totp.secret);
    }
    setLoading(false);
  };

  const verify = async () => {
    setLoading(true);
    setError("");
    const result = await client.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    if (result.error) setError(userFacingError(result.error, text));
    else {
      setVerified(true);
      setQrCode("");
      setSecret("");
      setMessage(text("Two-step verification is on.", "Tweestapsverificatie staat aan."));
    }
    setLoading(false);
  };

  return (
    <div className="mfa-card">
      <span className="module-card-icon"><KeyRound size={19} /></span>
      <div><h2>{text("Two-step verification", "Tweestapsverificatie")}</h2><p>{verified ? text("Authenticator active for this internal account.", "Authenticator actief voor dit interne account.") : text("Protect admin, review and signing with an authenticator app.", "Beveilig beheer, beoordeling en ondertekening met een authenticator-app.")}</p></div>
      {error ? <span className="inline-error">{error}</span> : null}
      {message ? <span className="inline-success">{message}</span> : null}
      {!verified && !qrCode ? <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={loading} onClick={() => void enroll()}>{loading ? <Loader2 className="spin" size={15} /> : <KeyRound size={15} />} {text("Set up authenticator", "Authenticator instellen")}</button> : null}
      {qrCode ? <div className="mfa-enroll"><NextImage src={qrCode} alt={text("QR code for CODECO two-step verification", "QR-code voor CODECO tweestapsverificatie")} width={150} height={150} unoptimized /><div><span>{text("Scan with your authenticator app or use this key:", "Scan met je authenticator-app of gebruik deze sleutel:")}</span><code>{secret}</code><label className="form-field"><span>{text("6-digit code", "6-cijferige code")}</span><input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} /></label><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={loading || code.length !== 6} onClick={() => void verify()}><Check size={15} aria-hidden="true" /> {text("Confirm authenticator", "Bevestig authenticator")}</button></div></div> : null}
    </div>
  );
}

function HistoryColumn({ title, empty, rows }: { title: string; empty: string; rows: React.ReactNode[] }) {
  return <div className="history-column"><h3>{title}</h3>{rows.length ? <ul>{rows.map((row, index) => <li key={index}>{row}</li>)}</ul> : <p>{empty}</p>}</div>;
}

/** Rapportsjablonen v1.2: the records a per-record report can be made of, by form (§7.4-7.8). */
function reportRecordOptions(data: OperationSnapshot, locale: string): ReportRecordOption[] {
  const incident = new Set(["incident", "near_miss", "stop_work"]);
  return [
    ...data.findings.map((finding) => ({ id: finding.id, code: finding.finding_number, title: finding.title, form: finding.finding_type === "ncr" ? "ncr" : "issue" })),
    ...data.hseEvents.map((event) => ({ id: event.id, code: event.event_number, title: event.title, form: incident.has(event.event_type) ? "hse_incident" : "hse" })),
    ...data.inspections.map((inspection) => ({ id: inspection.id, code: inspection.inspection_number, title: inspection.title, form: "inspection" })),
    ...data.registerEntries.map((entry) => ({ id: entry.id, code: entry.entry_number, title: entry.title, form: entry.register_type === "delay_report" ? "delay_report" : entry.register_type === "delivery" ? "delivery" : entry.register_type })),
    // G08: Photos and Workforce are Single records too. A photo by its Record ID; a workforce record is one day report's
    // headcount rows together, under its <PROJECT>-WF-<YYYY>-<NNNN> Record ID.
    ...data.visualCaptures.filter((capture) => capture.capture_number).map((capture) => ({ id: capture.capture_number!, code: capture.capture_number!, title: capture.title, form: "photo" })),
    ...(data.dayReports ?? []).filter((report) => report.workforce_number && (data.attendance ?? []).some((row) => String(row.day_report_id) === report.id && String(row.entry_type ?? "workforce") === "workforce"))
      .map((report) => ({ id: report.workforce_number!, code: report.workforce_number!, title: `Workforce ${new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${report.report_date}T12:00:00Z`))}`, form: "workforce" })),
  ];
}
