/**
 * The fields of the client's developer specification (workbook FINAL v2) that the app's own
 * screens did not have yet, per form, in the workbook's order. Every list comes from
 * spec-catalogue.ts, which is generated from that workbook.
 *
 * Fields the screens already had (record number, project, date/time, title, description,
 * photos, reporter, signatures) are not repeated here. Where the client's handwritten notes of
 * 19-11-2026 struck a workbook field (Change Order "Reason for change", HSE "Root cause",
 * Lessons Learned drawing location), the note wins and the field is absent.
 *
 * START HERE: "Project, location, user, contractor, supplier, crew and linked-record selections
 * must come from live app registers." Those fields are pickers (person, people, record,
 * location) fed by the project's people, parties, records and location tree; a person not in
 * the register is "Other" with a short name. The picker stores the name in the field itself and
 * the register reference beside it (`<key>_ref`, `<key>_refs`), so lists, exports and older
 * records keep reading a plain name.
 */
import * as catalogue from "./spec-catalogue.ts";
import { dueDateFromRiskRating, eventDateInFuture, targetDateFromPriority } from "./record-defaults.mjs";
import type { SpecActivity, SpecOption } from "./spec-catalogue.ts";
import { technicalPrompts, type TechnicalPrompt } from "./technical-prompts.ts";

export type SpecRow = Record<string, string>;
export type SpecValue = string | string[] | SpecRow[];
export type SpecValues = Record<string, SpecValue | undefined>;

export type SpecFormKey =
  | "issue"
  | "ncr"
  | "hse"
  | "hse_incident"
  | "delivery"
  | "technical_instruction"
  | "change_order"
  | "delay_report"
  | "lessons_learned"
  | "agreement"
  | "photo"
  | "works_ongoing"
  | "works_completed"
  | "workforce"
  | "inspection";

type Words = { en: string; nl: string };

/** The lists the workbook marks "project-configurable", with the workbook's values as defaults. */
export type SpecListKey = "shifts" | "units" | "crews" | "storage_locations" | "risk_likelihoods" | "risk_severities" | "notification_authorities" | "disciplines";
export type SpecListConfig = { added?: string[]; retired?: string[]; descriptions?: Record<string, string> };
export type SpecStageConfig = { required_approvals?: number; approver_user_ids?: string[]; due_days?: number; role_en?: string; role_nl?: string };
export type SpecWorkflowConfig = {
  stages?: Record<string, SpecStageConfig>;
  approval_limit?: number | null;
  above_limit_user_ids?: string[];
  delegations?: Array<{ from: string; to: string; until?: string }>;
};
export type SpecConfiguration = {
  lists?: Partial<Record<SpecListKey, SpecListConfig>>;
  /** Likelihood × severity → rating, approved by HSE management. Without it nothing is calculated. */
  risk_matrix?: { enabled?: boolean; cells?: Record<string, string>; ratings?: string[] };
  workflows?: Record<string, SpecWorkflowConfig>;
  /** Raised on every change of the lists, stored with each record (controlled classifications). */
  lists_version?: number;
  /** Project Documents folders (requirements 4.1); empty means the default 00-13. */
  document_folders?: Array<{ code: string; en: string; nl: string }>;
  /** Project document numbering convention as a regular expression (4.2), checked on registration. */
  document_number_pattern?: string;
  /** Days a submitted revision may wait for review before reviewers are reminded (section 14). */
  document_review_days?: number;
};

/** The starting disciplines of the Project Documents register, before the project adds its own (Word 4.2). */
export const documentDisciplineDefaults = ["Architectural", "Structural", "Civil", "Mechanical", "HVAC", "Electrical", "Plumbing & Sanitary", "Fire Protection", "External Works"];

export const specListDefaults: Record<SpecListKey, string[]> = {
  shifts: catalogue.shifts,
  units: catalogue.sharedUnits,
  crews: [],
  storage_locations: [],
  risk_likelihoods: catalogue.riskLikelihoods,
  risk_severities: catalogue.riskSeverities,
  notification_authorities: [],
  disciplines: [...catalogue.workDisciplines, ...documentDisciplineDefaults],
};

/**
 * Values of a project list that cannot be retired: the workbook's own work disciplines. The Works
 * Ongoing, Works Completed and Technical Instructions forms hang their activity guides and
 * categories on exactly these 17, so the project can add disciplines but not remove these.
 */
export const specListLocked: Partial<Record<SpecListKey, string[]>> = { disciplines: catalogue.workDisciplines };

export const specListLabels: Record<SpecListKey, Words> = {
  shifts: { en: "Shifts", nl: "Diensten" },
  units: { en: "Units", nl: "Eenheden" },
  crews: { en: "Crews", nl: "Ploegen" },
  storage_locations: { en: "Storage locations", nl: "Opslaglocaties" },
  risk_likelihoods: { en: "Risk likelihood definitions", nl: "Definities waarschijnlijkheid" },
  risk_severities: { en: "Severity definitions", nl: "Definities ernst" },
  notification_authorities: { en: "Authorities to notify", nl: "Te melden instanties" },
  disciplines: { en: "Project disciplines", nl: "Projectdisciplines" },
};

/** The workbook's values plus the project's own, without the retired ones; "Other" stays last. */
export function projectList(key: SpecListKey, config?: SpecConfiguration | null): SpecOption[] {
  const list = config?.lists?.[key];
  const locked = new Set(specListLocked[key] ?? []);
  const retired = new Set((list?.retired ?? []).filter((value) => !locked.has(value)));
  const values = [...specListDefaults[key], ...(list?.added ?? [])].filter((value, index, all) => value.trim() && all.indexOf(value) === index && !retired.has(value));
  const other = values.filter(isOtherOption);
  return [...values.filter((value) => !isOtherOption(value)), ...other].map((value) => ({ value, description: list?.descriptions?.[value] ?? "" }));
}

/** A column of a repeatable row (one corrective action, one notification, one containment step). */
export type SpecColumn = {
  key: string;
  label: Words;
  kind: "text" | "person" | "date" | "datetime";
  required?: boolean;
};

export type SpecField = {
  dropdown?: boolean;
  key: string;
  label: Words;
  kind:
    | "select" | "dependent" | "multi" | "text" | "textarea" | "number" | "date" | "datetime" | "time" | "activity" | "completion"
    /** One person from the project's people and parties, or "Other" with a short name. */
    | "person"
    /** Several people and/or companies. */
    | "people"
    /** A record of this project: stores its number in the field and `<kind>:<id>` in `<key>_ref`. */
    | "record"
    /** An exact revision of the Project Documents register: "<number> rev <mark>" and `revision:<id>` in `<key>_ref` (F11). */
    | "document"
    /** A building or a node of the Project Location Register. */
    | "location"
    /** Risk rating: from the project's approved matrix, else a controlled rating list. */
    | "rating"
    /** Repeatable rows, e.g. one corrective action per row with its owner and due date. */
    | "rows"
    /** A yes/no tick box. */
    | "toggle";
  /** Flat list for select / multi. */
  options?: string[];
  /** A project-configurable list (Management · Project rules); `options` is ignored. */
  listKey?: SpecListKey;
  /** Type → category list for a dependent field, filtered by the value of `parent`. */
  groups?: Record<string, SpecOption[]>;
  parent?: string;
  required?: boolean | ((values: SpecValues) => boolean);
  visible?: (values: SpecValues) => boolean;
  /** Choosing "Other" (or an option starting with it) reveals a required explanation. */
  otherExplanation?: boolean;
  /** Activity Detail Guide column of a `completion` field: D (Works Completed, default) or H (Works Ongoing). */
  guide?: "completed" | "ongoing";
  /** A `record` field that also takes a typed reference when the record is not in the register. */
  freeText?: boolean;
  /** Read-only while this key holds a register link: the value follows the linked record (Materials Delivery row 5). */
  lockedBy?: string;
  /** Read-only while this holds: the value is fixed by another answer (Issue row 11: the category's discipline). */
  lockedWhen?: { test: (values: SpecValues) => boolean; source: Words };
  /** The value follows this linked-record field and is read-only while that record gives one (Inspections row 9). */
  followsLink?: string;
  hint?: Words;
  min?: number;
  max?: number;
  /** The longest text the sheet allows (Issue row 13.1: max 100 characters). */
  maxLength?: number;
  /** Column C's unit of a number, shown after the input (Works Ongoing rows 9-10: "Number (mm)", "Number (hours)"). */
  unit?: Words;
  /** A number between `min` and `max` shown as a slider with its value (mockup 02, "Progress percentage"). */
  slider?: boolean;
  /** The value a new record starts with, e.g. a new issue is Open (workbook status lists). */
  initial?: string;
  /** Person pickers: which people are offered. Default: users and every party. */
  people?: {
    users?: boolean; partyTypes?: string[]; listKey?: SpecListKey;
    /** No typed names: only the registers (Issue row 13, "No free-text company names"). */
    closed?: boolean;
    /** Fixed answers beside the companies (Project Delay Report row 10: Weather, Shared, Undetermined). */
    extra?: string[];
  };
  /** Record pickers: which kinds of record are offered (`finding`, `ncr`, `hse`, `inspection`, `register:<type>`). */
  recordKinds?: string[];
  /** Values only a reviewer may choose ("any" = any value). The database enforces the same. */
  decision?: string[] | "any";
  /** Written by the database when the decision is taken (who and when); shown, never typed. */
  auto?: boolean;
  /** The workbook Status: set by the sign-off actions, shown read-only. */
  derived?: boolean;
  /** Restricted personal data: kept out of exports and shown only to HSE managers. */
  sensitive?: boolean;
  /** Row columns of a `rows` field. */
  columns?: SpecColumn[];
  /** Rows of this field become linked action records (owner + due date each). */
  followUp?: boolean;
  /** One row per chosen value of this multi field (containment steps), or per Activity Detail Guide prompt (`activityPrompts`). */
  rowsFrom?: string;
  /** Mockups 05-15 "DEFAULT": the value is suggested by the system and stays editable; the label carries the tag. */
  defaultTag?: boolean;
  /** Starts with the signed-in user ("Auto-filled user … allow supervisor confirmation"). */
  defaultsToCurrentUser?: boolean;
  /** Shown in the auto bar only (Excel column I "AUTO BAR"): stored and checked, never asked in the form. */
  autoBarOnly?: boolean;
  /** "Date default" / "Date/time default": starts with today or now, the user may correct it. */
  defaultsToNow?: boolean;
  /** A warning shown under the field while it holds; it never blocks saving ("Supervision decides acceptance"). */
  warn?: (values: SpecValues) => Words | null;
};

const w = (en: string, nl: string): Words => ({ en, nl });
const isString = (value: unknown): value is string => typeof value === "string";
const val = (values: SpecValues, key: string): string[] => {
  const value = values[key];
  return Array.isArray(value) ? value.filter(isString) : isString(value) && value ? [value] : [];
};
const one = (values: SpecValues, key: string) => {
  const value = values[key];
  return typeof value === "string" ? value : "";
};
const has = (values: SpecValues, key: string) => val(values, key).length > 0;

/**
 * A condition both the form and the database evaluate (F03). The form turns it into the field's
 * `visible`/`required` function; scripts/generate-spec-server-rules.mjs exports it as JSON for
 * app_private.spec_rule_holds. The values of a key are its non-empty strings (one or several).
 */
export type SpecCondition =
  | { key: string; in: string[] }
  | { key: string; filled: true }
  | { key: string; match: string }
  | { not: SpecCondition }
  | { all: SpecCondition[] }
  | { any: SpecCondition[] }
  /** Both numbers entered and different. */
  | { differ: [string, string] }
  /** Both entered and the first sorts before the second (times as HH:MM). */
  | { earlier: [string, string] };
export type SpecPredicate = ((values: SpecValues) => boolean) & { rule?: SpecCondition };

export function specConditionHolds(rule: SpecCondition, values: SpecValues): boolean {
  if ("not" in rule) return !specConditionHolds(rule.not, values);
  if ("all" in rule) return rule.all.every((item) => specConditionHolds(item, values));
  if ("any" in rule) return rule.any.some((item) => specConditionHolds(item, values));
  if ("differ" in rule || "earlier" in rule) {
    const [a, b] = ("differ" in rule ? rule.differ : rule.earlier).map((key) => one(values, key).trim());
    if (!a || !b) return false;
    return "differ" in rule ? Number(a) !== Number(b) : a < b;
  }
  const entered = val(values, rule.key).map((item) => item.trim()).filter(Boolean);
  if ("filled" in rule) return entered.length > 0;
  if ("in" in rule) return entered.some((item) => rule.in.includes(item));
  const pattern = new RegExp(rule.match, "i");
  return entered.some((item) => pattern.test(item));
}
const when = (rule: SpecCondition): SpecPredicate => Object.assign((values: SpecValues) => specConditionHolds(rule, values), { rule });
const is = (key: string, ...options: string[]): SpecCondition => ({ key, in: options });
const filled = (key: string): SpecCondition => ({ key, filled: true });
const matches = (key: string, pattern: string): SpecCondition => ({ key, match: pattern });
const not = (rule: SpecCondition): SpecCondition => ({ not: rule });
const all = (...rules: SpecCondition[]): SpecCondition => ({ all: rules });
export const specRows = (values: SpecValues, key: string): SpecRow[] => {
  const value = values[key];
  return Array.isArray(value) ? value.filter((item): item is SpecRow => Boolean(item) && typeof item === "object") : [];
};

/** The photo category lists by photo purpose (workbook Photo Log). */
export const photoPurposeCategories = catalogue.photoCategories;

export const isOtherOption = (option: string) => /^other\b/i.test(option.trim());

const discipline = (key = "discipline", required = true, label = w("Work discipline", "Werkdiscipline")): SpecField => ({
  key,
  label,
  kind: "select",
  options: catalogue.workDisciplines,
  required,
});

const unitField = (quantityKey: string): SpecField => ({
  key: `${quantityKey}_unit`,
  label: w("Unit", "Eenheid"),
  kind: "select",
  listKey: "units",
  required: when(filled(quantityKey)),
  visible: when(not(is(`${quantityKey}_na`, "yes"))),
  otherExplanation: true,
});

/** "Yes where measurable": a quantity unless the activity cannot be measured (N/A). */
const quantityFields = (label: Words): SpecField[] => [
  { key: "quantity_na", label: w("Quantity not measurable (N/A)", "Hoeveelheid niet meetbaar (n.v.t.)"), kind: "toggle" },
  { key: "quantity", label, kind: "number", min: 0, required: when(not(is("quantity_na", "yes"))), visible: when(not(is("quantity_na", "yes"))) },
  unitField("quantity"),
];

// Excel v5.0 "Status": "AUTO BAR (top of form) – visible, read-only" on every form that has it (the Works forms name a
// separate "Workflow status" in their sign-off section instead): stored, shown in the auto bar, not repeated in a card.
const recordStatus: SpecField = {
  autoBarOnly: true,
  key: "workflow_status",
  label: w("Status", "Status"),
  kind: "select",
  options: catalogue.recordStatuses,
  initial: "Open",
  derived: true,
  hint: w("Set by the sign-off actions; earlier states stay in the sign-off history.", "Volgt uit de ondertekeningsacties; eerdere statussen blijven in de geschiedenis."),
};

const closureNote = (label = w("Resolution / closure note", "Oplossing / afsluitnotitie")): SpecField => ({
  key: "closure_note",
  label,
  kind: "textarea",
  required: when(is("workflow_status", "Closed")),
  visible: when(is("workflow_status", "Pending Verification", "Closed", "Cancelled")),
});

const relatedRecord = (label = w("Related record", "Gekoppelde registratie"), recordKinds?: string[]): SpecField => ({
  key: "related_record",
  label,
  kind: "record",
  recordKinds,
  hint: w("Search by number or title; the link can be added later.", "Zoek op nummer of titel; de koppeling kan later worden toegevoegd."),
});

const person = (key: string, label: Words, extra: Partial<SpecField> = {}): SpecField => ({ key, label, kind: "person", ...extra });

const actionRequired = when(is("action_required", "Yes"));

const actionOwner = person("action_owner", w("Action owner", "Actiehouder"), {
  required: true,
  hint: w("One accountable person or company", "Eén verantwoordelijke persoon of bedrijf"),
});

const followUpColumns: SpecColumn[] = [
  { key: "action", label: w("Action", "Maatregel"), kind: "text", required: true },
  { key: "owner", label: w("Owner", "Eigenaar"), kind: "person", required: true },
  { key: "due", label: w("Due date", "Uiterste datum"), kind: "date", required: true },
];

/** Building / area and the exact spot, from the Project Location Register. */
const locationFields = (detailHint = w("e.g. Level 1, grids A-D/1-4, slab S1", "bv. Niveau 1, stramien A-D/1-4, vloer S1")): SpecField[] => [
  { key: "building_area", label: w("Building / area", "Gebouw / gebied"), kind: "location", required: true },
  { key: "exact_location", label: w("Exact location / grid / level", "Exacte locatie / stramien / niveau"), kind: "text", required: true, hint: detailHint },
];

/**
 * Form Steps & Location row 2 and L3 (Excel v5.0), mockups 05-07 and 10-14: the Location block ends in the exact spot as
 * text ("FROM PIN"). The pin fills it when the drawing has grid metadata; otherwise the supervisor completes it. A linked
 * record copies it (link-prefill).
 */
const exactLocation: SpecField = {
  key: "exact_location",
  label: w("Exact location / grid / level", "Exacte locatie / stramien / niveau"),
  kind: "text",
  required: true,
  maxLength: 120,
  hint: w("Grid / room, e.g. Level 1, grids B-C / 2-3, slab S1", "Stramien / ruimte, bv. Niveau 1, stramien B-C / 2-3, vloer S1"),
};

const decisionStatuses = ["Approved", "Rejected"];

/** Activity-specific technical fields of the Activity Detail Guide, for Concrete Pouring. */
/** Materials Delivery: a delivery that is late, partial, damaged, refused or short. */
const deliveryException = when({ any: [
  is("delivery_status", "Delayed", "Partial Delivery"),
  all(filled("arrival_condition"), not(is("arrival_condition", "Good"))),
  is("inspection_result", "Rejected", "Quarantined"),
  { differ: ["ordered_quantity", "delivered_quantity"] },
] });
/** Inspections 12 to 16 (v5.0): a result other than Accepted (or Cancelled) asks for the findings. */
const needsFindings = when(is("inspection_result", "Accepted with Comments", "Rejected", "Re-inspection Required", "Not Ready for Inspection"));
const deliveryAccepted = when(is("inspection_result", "Accepted", "Accepted with Comments"));
/** Materials Delivery 9.1 / 9.2 (v5.0): cement, reinforcement, structural steel, precast and piles are traced by batch and certificate. */
export const traceableMaterialGroups = ["Cement & Binders", "Concrete & Precast", "Reinforcement & Structural Steel", "Piles & Foundation Products"];
export const traceableMaterial = when(is("material_group", ...traceableMaterialGroups));
/** Materials Delivery 9.3: the ticket of a ready-mix concrete delivery. */
const readyMixConcrete = when(is("material_category", "Ready-mix concrete"));
const minutesOf = (value: string) => { const [h, m] = value.split(":").map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN; };
/** The project limit for a truck's time from batching to arrival is typically 90 minutes; concrete above 32 °C is flagged. */
export const readyMixLimits = { minutes: 90, celsius: 32 };

/**
 * Works Ongoing field 16 / Works Completed field 8.1 (Excel v5.0 `Technical Prompts`): the technical fields of the chosen
 * Work discipline + Activity, each stored as a row with the label it answers. An activity the sheet does not list has
 * none ("use only the general prompts in Activity Detail Guide column E", which are guidance for the developer).
 */
const activityAnswers: SpecField = {
  key: "activity_answers",
  label: w("Technical details of the activity", "Technische gegevens van de activiteit"),
  kind: "rows",
  rowsFrom: "__activity_prompts",
  columns: [{ key: "answer", label: w("Answer", "Antwoord"), kind: "text" }],
  hint: w("Only shown for the selected activity", "Alleen voor de gekozen activiteit"),
};

const concretePouring = when(is("activity", "Concrete Pouring"));

/** Works Ongoing row 4.1 (v5.0): rain asks for the rainfall and the working time lost. */
const rainyWeather = when(is("weather", "Light rain", "Heavy rain", "Thunderstorm"));

/** Change Order row 8 "Reason for change", the sheet's own values. */
const changeReasons = [
  "Client Request", "Consultant Instruction", "Design Development", "Design Error / Omission", "Unforeseen Site Condition",
  "Regulatory Requirement", "Material Unavailability", "Quality Improvement", "Value Engineering", "HSE Requirement",
  "Contractor Proposal", "Coordination Requirement", "Other",
];

export const specForms: Record<SpecFormKey, SpecField[]> = {
  issue: [
    exactLocation,
    { key: "identified_at", label: w("Date/time identified", "Datum/tijd vastgesteld"), kind: "datetime", required: true, defaultsToNow: true, hint: w("When the issue was observed or raised", "Wanneer het issue is waargenomen of gemeld") },
    { key: "issue_type", label: w("Issue type", "Soort issue"), kind: "select", options: catalogue.issueTypes, required: true },
    { key: "issue_category", label: w("Category", "Categorie"), kind: "dependent", groups: catalogue.issueCategories, parent: "issue_type", required: true },
    // Row 11 (v5.0): "Discipline", filled from the category and locked when the category fixes one; otherwise from the
    // related record, or chosen (optional).
    {
      ...discipline("discipline", false, w("Discipline", "Discipline")),
      lockedWhen: { test: (values) => Boolean(issueCategoryDisciplines[one(values, "issue_category")]), source: w("From the category", "Uit de categorie") },
    },
    // Row 13 (v5.0): the responsible company by name from the Project Company Register, no free text; it defaults to
    // the responsible company of the related record. Row 13.1: the person there, free text of at most 100 characters.
    person("responsible_party", w("Responsible party", "Verantwoordelijke partij"), {
      required: true,
      people: { users: false, closed: true },
      defaultTag: true,
      hint: w("From the related record when linked · companies entered at project set-up or later", "Uit de gekoppelde registratie · bedrijven uit de projectinrichting of later toegevoegd"),
    }),
    { key: "responsible_person", label: w("Responsible person", "Verantwoordelijke persoon"), kind: "text", maxLength: 100, hint: w("Free text", "Vrije tekst") },
    { key: "priority", label: w("Priority", "Prioriteit"), kind: "select", options: catalogue.priorities, required: true, hint: w("Critical notifies the project team at once", "Kritiek meldt het projectteam direct") },
    { key: "impact_types", label: w("Impact type", "Soort impact"), kind: "multi", options: catalogue.impactTypes, otherExplanation: true },
    { key: "immediate_action", label: w("Immediate action taken", "Directe maatregel"), kind: "text" },
    // Responsible party (row 13, "Contractor / user dropdown") is the screen's own picker of
    // the project's people and companies; it is stored on the record, not here.
    { key: "corrective_action", label: w("Corrective action required", "Vereiste corrigerende maatregel"), kind: "textarea", required: true },
    { key: "target_date", label: w("Target completion date", "Streefdatum gereed"), kind: "date", required: true, defaultTag: true, hint: w("From Priority, with the project's days per severity", "Uit de prioriteit, met de dagen per ernst van het project") },
    relatedRecord(),
    recordStatus,
  ],
  ncr: [
    exactLocation,
    { key: "raised_at", label: w("Date raised", "Datum gemeld"), kind: "datetime", required: true, defaultsToNow: true },
    { key: "ncr_type", label: w("NCR type", "NCR-soort"), kind: "select", options: catalogue.ncrTypes, required: true },
    { key: "ncr_category", label: w("Category", "Categorie"), kind: "dependent", groups: catalogue.ncrCategories, parent: "ncr_type", required: true, dropdown: true },
    // Row 10 (v5.0): "AUTO from the Related inspection (12); else from Category via the same Category → Discipline
    // mapping as Issue (9). Editable dropdown only when neither gives a discipline." The mapping names Issue categories
    // only, none of the NCR categories, so the related inspection is the source here.
    { ...discipline("discipline", true, w("Discipline / work package", "Discipline / werkpakket")), followsLink: "related_inspection" },
    { key: "requirement_reference", label: w("Requirement reference", "Referentie eis"), kind: "document", required: true, defaultTag: true, hint: w("From the related inspection · or the exact revision from Project Documents", "Uit de gekoppelde inspectie · of de exacte revisie uit Projectdocumenten") },
    { key: "detected_during", label: w("Detected during", "Vastgesteld tijdens"), kind: "select", options: catalogue.ncrDetectedDuring, required: true, otherExplanation: true, hint: w("Filled from the related inspection when linked", "Uit de gekoppelde inspectie als die er is") },
    { key: "related_inspection", label: w("Related inspection", "Gekoppelde inspectie"), kind: "record", recordKinds: ["inspection"] },
    { key: "severity", label: w("Severity / classification", "Ernst / classificatie"), kind: "select", options: catalogue.ncrSeverities, required: true },
    { key: "containment", label: w("Immediate containment", "Directe beheersmaatregel"), kind: "multi", options: catalogue.ncrContainment, required: true, otherExplanation: true },
    { key: "containment_justification", label: w("Why no containment applies", "Waarom geen beheersmaatregel nodig is"), kind: "text", required: when(is("containment", "Not applicable (justification required)")), visible: when(is("containment", "Not applicable (justification required)")) },
    {
      key: "containment_details",
      label: w("Containment carried out", "Uitgevoerde beheersmaatregelen"),
      kind: "rows",
      rowsFrom: "containment",
      columns: [
        { key: "person", label: w("Responsible person", "Verantwoordelijke"), kind: "person", required: true },
        { key: "implemented_at", label: w("Implemented at", "Uitgevoerd op"), kind: "datetime", required: true },
        { key: "evidence", label: w("Evidence (photo / document reference)", "Bewijs (foto- / documentreferentie)"), kind: "text" },
      ],
      visible: when(matches("containment", "^(?!not applicable)")),
      required: when(matches("containment", "^(?!not applicable)")),
    },
    { key: "disposition", label: w("Disposition", "Dispositie"), kind: "select", options: catalogue.ncrDispositions, required: true },
    { key: "root_cause_category", label: w("Root cause category", "Categorie grondoorzaak"), kind: "select", options: catalogue.rootCauseCategories, otherExplanation: true },
    { key: "root_cause_analysis", label: w("Root cause analysis", "Grondoorzaakanalyse"), kind: "textarea" },
    { key: "corrective_action", label: w("Corrective action", "Corrigerende maatregel"), kind: "textarea", required: true },
    actionOwner,
    { key: "target_date", label: w("Target completion date", "Streefdatum gereed"), kind: "date", required: true },
    recordStatus,
  ],
  hse: [
    exactLocation,
    { key: "observed_at", label: w("Date/time observed", "Datum/tijd waargenomen"), kind: "datetime", required: true, defaultsToNow: true },
    { key: "hse_type", label: w("Issue type", "Soort melding"), kind: "select", options: catalogue.hseTypes, required: true },
    { key: "hse_category", label: w("Category", "Categorie"), kind: "dependent", groups: catalogue.hseCategories, parent: "hse_type", required: true },
    person("person_involved", w("Person / contractor involved", "Betrokken persoon / aannemer"), { hint: w("No medical details here", "Geen medische gegevens hier") }),
    { key: "potential_consequences", label: w("Potential consequence", "Mogelijk gevolg"), kind: "multi", options: catalogue.potentialConsequences, required: true, otherExplanation: true },
    { key: "risk_likelihood", label: w("Risk likelihood", "Waarschijnlijkheid"), kind: "select", listKey: "risk_likelihoods", required: true },
    { key: "risk_severity", label: w("Potential severity", "Mogelijke ernst"), kind: "select", listKey: "risk_severities", required: true },
    { key: "risk_rating", label: w("Risk rating", "Risicoklasse"), kind: "rating", required: true, visible: when(all(filled("risk_likelihood"), filled("risk_severity"))) },
    { key: "immediate_action", label: w("Immediate action taken", "Directe maatregel"), kind: "textarea" },
    { key: "corrective_action", label: w("Corrective / preventive action", "Corrigerende / preventieve maatregel"), kind: "textarea", required: true },
    // Mockup 07: "DEFAULT · = Person / contractor involved" and "DEFAULT · From Risk rating"; both stay editable.
    { ...actionOwner, defaultTag: true, hint: w("Change if someone else must fix it", "Wijzig als iemand anders het moet oplossen") },
    { key: "due_date", label: w("Due date", "Uiterste datum"), kind: "date", required: true, defaultTag: true, hint: w("From Risk rating (Low +14 · Medium +7 · High +3 days · Critical today) · change if needed", "Uit de risicoklasse (Laag +14 · Middel +7 · Hoog +3 dagen · Kritiek vandaag) · wijzig zo nodig") },
    relatedRecord(w("Related incident", "Gekoppeld incident"), ["hse"]),
    recordStatus,
    closureNote(w("Verification / closure note", "Verificatie / afsluitnotitie")),
  ],
  hse_incident: [
    exactLocation,
    { key: "incident_at", label: w("Incident date/time", "Datum/tijd incident"), kind: "datetime", required: true, defaultsToNow: true, hint: w("When it happened, not when it is reported", "Wanneer het gebeurde, niet wanneer het gemeld wordt") },
    { key: "incident_type", label: w("Incident type", "Soort incident"), kind: "select", options: catalogue.incidentTypes, required: true },
    { key: "incident_category", label: w("Incident category", "Categorie incident"), kind: "dependent", groups: catalogue.incidentCategories, parent: "incident_type", required: true },
    { key: "people_involved", label: w("People involved / affected", "Betrokken personen"), kind: "people", sensitive: true, hint: w("Name and role only; only HSE managers see this", "Alleen naam en functie; alleen HSE-beheerders zien dit") },
    { key: "injury_classification", label: w("Injury classification", "Classificatie letsel"), kind: "select", sensitive: true, options: catalogue.injuryClassifications, required: when(is("incident_type", "Injury / Illness")), visible: when(is("incident_type", "Injury / Illness")) },
    { key: "injury_nature", label: w("Nature of injury / illness", "Aard letsel / ziekte"), kind: "select", sensitive: true, options: catalogue.injuryNatures, otherExplanation: true, required: when(is("incident_type", "Injury / Illness")), visible: when(is("incident_type", "Injury / Illness")) },
    { key: "body_part", label: w("Body part affected", "Getroffen lichaamsdeel"), kind: "select", sensitive: true, options: catalogue.bodyParts, otherExplanation: true, required: when(is("incident_type", "Injury / Illness")), visible: when(is("incident_type", "Injury / Illness")) },
    { key: "environmental_impact", label: w("Environmental impact", "Milieu-impact"), kind: "select", options: catalogue.environmentalImpacts, otherExplanation: true, required: when(is("incident_type", "Environmental Incident")), visible: when(is("incident_type", "Environmental Incident")) },
    { key: "property_damage", label: w("Property / equipment damage", "Schade eigendom / materieel"), kind: "select", options: catalogue.propertyDamage, required: when(is("incident_type", "Property / Equipment Damage")), visible: when(is("incident_type", "Property / Equipment Damage", "Fire / Explosion", "Vehicle / Traffic Incident")) },
    { key: "property_damage_detail", label: w("Affected asset and estimated impact", "Getroffen object en geschatte impact"), kind: "text", visible: when(all(filled("property_damage"), not(is("property_damage", "None")))) },
    { key: "immediate_response", label: w("Immediate response", "Directe reactie"), kind: "textarea", required: true, hint: w("First aid, isolation, evacuation, spill control, area made safe", "Eerste hulp, afzetten, evacuatie, lekbestrijding, gebied veilig gemaakt") },
    { key: "authorities_notified", label: w("Authorities / client notified", "Autoriteiten / opdrachtgever gemeld"), kind: "select", options: catalogue.notificationStates },
    {
      key: "notification_log",
      label: w("Notification log", "Meldingslog"),
      kind: "rows",
      columns: [
        { key: "authority", label: w("Authority / party", "Instantie / partij"), kind: "text", required: true },
        { key: "notified_at", label: w("Notified at", "Gemeld op"), kind: "datetime", required: true },
        { key: "reference", label: w("Reference / contact", "Referentie / contactpersoon"), kind: "text" },
      ],
      visible: when(is("authorities_notified", "Notified", "Pending")),
      required: when(is("authorities_notified", "Notified")),
    },
    { key: "witnesses", label: w("Witnesses", "Getuigen"), kind: "people", sensitive: true },
    // HSE Incident row 21 (v5.0): the incident's own Level 1-5 scale (Risk & Severity Scales rows 22-26), suggested
    // from the injury classification and the damage; editable. Older values of the observation scale stay shown.
    { key: "incident_severity", label: w("Potential / actual severity", "Mogelijke / werkelijke ernst"), kind: "select", options: catalogue.incidentSeverities, required: true, hint: w("Suggested from Injury classification · Risk & Severity Scales", "Voorgesteld uit de letselclassificatie · Risk & Severity Scales") },
    // Risk & Severity Scales row 24: Level 3 and up "Investigation required" (mockup 14: "Set to Yes automatically when severity is 3 or higher").
    { key: "investigation_required", label: w("Investigation required", "Onderzoek nodig"), kind: "select", options: catalogue.investigationRequired, required: true, hint: w("Set to Yes automatically when severity is 3 or higher", "Automatisch Ja bij ernst 3 of hoger") },
    { key: "investigation_findings", label: w("Investigation findings / root cause", "Onderzoeksbevindingen / grondoorzaak"), kind: "textarea", visible: when(is("investigation_required", "Yes")), required: when(is("investigation_required", "Yes")) },
    {
      key: "corrective_actions",
      label: w("Corrective / preventive actions", "Corrigerende / preventieve maatregelen"),
      kind: "rows",
      columns: followUpColumns,
      followUp: true,
      required: true,
      hint: w("Each action becomes its own action record with its owner and due date.", "Elke maatregel wordt een eigen actie met eigenaar en uiterste datum."),
    },
    { key: "related_observation", label: w("Related HSE observation", "Gekoppelde HSE-observatie"), kind: "record", recordKinds: ["hse"] },
    // Not a row of Excel v5.0 HSE Incident Registration: Word v2.0 has no reviewer (the HSE Officer closes in the sign-off
    // log, and a critical incident alerts everyone with HSE management). Kept only so an older record still shows it.
    person("hse_reviewer", w("HSE reviewer", "HSE-beoordelaar"), { visible: when(filled("hse_reviewer")), people: { users: true, partyTypes: [] } }),
    recordStatus,
    closureNote(w("Closure note", "Afsluitnotitie")),
  ],
  delivery: [
    { key: "delivery_at", label: w("Delivery date/time", "Datum/tijd levering"), kind: "datetime", required: true, defaultsToNow: true, hint: w("Actual arrival time", "Werkelijke aankomsttijd") },
    { key: "planned_delivery_at", label: w("Planned delivery date/time", "Geplande datum/tijd levering"), kind: "datetime", visible: when({ any: [is("delivery_status", "Scheduled"), filled("planned_delivery_at")] }), required: when(is("delivery_status", "Scheduled")) },
    person("supplier", w("Supplier", "Leverancier"), { required: true, lockedBy: "purchase_order_ref", people: { users: false, partyTypes: ["supplier"] }, hint: w("From the project's supplier register (Management · Project setup)", "Uit het leveranciersregister van het project (Beheer · Projectinrichting)") }),
    // Row 5 (v5.0): pick the purchase order first; one from the project register fills supplier, material group and
    // category, description, the remaining ordered quantity and the unit, which then follow the order. A PO that is
    // not in the register is typed, and those fields are entered by hand.
    { key: "purchase_order", label: w("Purchase order / requisition", "Inkooporder / aanvraag"), kind: "record", recordKinds: ["register:purchase_order"], freeText: true, required: true, hint: w("Select the PO first · fills supplier, material and ordered quantity", "Kies eerst de inkooporder · vult leverancier, materiaal en bestelde hoeveelheid") },
    { key: "delivery_note_number", label: w("Delivery note number", "Pakbonnummer"), kind: "text" },
    { key: "material_group", lockedBy: "purchase_order_ref", label: w("Material group", "Materiaalgroep"), kind: "select", options: catalogue.materialGroups, required: true, dropdown: true },
    { key: "material_category", lockedBy: "purchase_order_ref", label: w("Material category", "Materiaalcategorie"), kind: "dependent", groups: catalogue.materialCategories, parent: "material_group", required: true, otherExplanation: true, dropdown: true },
    { key: "batch_number", label: w("Batch / lot / heat number", "Batch- / partij- / smeltnummer"), kind: "text", visible: traceableMaterial, required: traceableMaterial, hint: w("Required for cement, reinforcement, structural steel, precast and piles (traceability)", "Verplicht voor cement, wapening, constructiestaal, prefab en palen (traceerbaarheid)") },
    { key: "ticket_number", label: w("Delivery ticket no.", "Leverbonnummer"), kind: "text", visible: readyMixConcrete, required: readyMixConcrete },
    { key: "truck_number", label: w("Truck no.", "Truck nr."), kind: "text", visible: readyMixConcrete },
    { key: "concrete_class", label: w("Concrete class", "Betonklasse"), kind: "text", visible: readyMixConcrete, required: readyMixConcrete },
    { key: "batching_time", label: w("Batching time", "Tijdstip van mengen"), kind: "time", visible: readyMixConcrete, required: readyMixConcrete },
    { key: "arrival_time", label: w("Arrival time", "Aankomsttijd"), kind: "time", visible: readyMixConcrete, required: readyMixConcrete,
      warn: (values) => {
        const batched = minutesOf(one(values, "batching_time")); const arrived = minutesOf(one(values, "arrival_time"));
        const gap = arrived >= batched ? arrived - batched : arrived + 1440 - batched;
        return Number.isFinite(gap) && gap > readyMixLimits.minutes ? w(`${gap} minutes between batching and arrival; the project limit is ${readyMixLimits.minutes}. Supervision decides acceptance.`, `${gap} minuten tussen mengen en aankomst; de limiet van het project is ${readyMixLimits.minutes}. Toezicht beslist over acceptatie.`) : null;
      } },
    { key: "discharge_end_time", label: w("Discharge end time", "Eindtijd lossen"), kind: "time", visible: readyMixConcrete },
    { key: "slump_mm", label: w("Slump at site (mm)", "Zetmaat op de bouwplaats (mm)"), kind: "number", min: 0, max: 300, visible: readyMixConcrete },
    { key: "concrete_temperature", label: w("Concrete temperature (°C)", "Betontemperatuur (°C)"), kind: "number", min: 0, max: 60, visible: readyMixConcrete,
      warn: (values) => Number(one(values, "concrete_temperature")) > readyMixLimits.celsius ? w(`Above ${readyMixLimits.celsius} °C. Supervision decides acceptance.`, `Boven ${readyMixLimits.celsius} °C. Toezicht beslist over acceptatie.`) : null },
    { key: "water_added", label: w("Water added on site", "Water toegevoegd op de bouwplaats"), kind: "select", options: ["Yes", "No"], visible: readyMixConcrete },
    { key: "cubes_taken", label: w("Cubes / cylinders taken (pcs)", "Kubussen / cilinders genomen (stuks)"), kind: "number", min: 0, max: 99, visible: readyMixConcrete },
    { key: "material_specification", lockedBy: "purchase_order_ref", label: w("Material description / specification", "Materiaalomschrijving / specificatie"), kind: "text", required: true },
    { key: "ordered_quantity", lockedBy: "purchase_order_ref", label: w("Ordered quantity", "Bestelde hoeveelheid"), kind: "number", required: true, min: 0 },
    { key: "delivered_quantity", label: w("Delivered quantity", "Geleverde hoeveelheid"), kind: "number", required: true, min: 0, hint: w("Zero when nothing was delivered", "Nul als niets is geleverd") },
    { key: "unit", lockedBy: "purchase_order_ref", label: w("Unit", "Eenheid"), kind: "select", options: catalogue.sharedUnits, required: true, otherExplanation: true },
    // Row 13 "Click buttons (suggested automatically)": from ordered vs delivered quantity; the supervisor may change it.
    { key: "delivery_status", label: w("Delivery status", "Leveringsstatus"), kind: "select", options: catalogue.deliveryStatuses, required: true, hint: w("Suggested automatically from ordered vs delivered quantity", "Automatisch voorgesteld uit bestelde en geleverde hoeveelheid") },
    { key: "revised_delivery_date", label: w("Revised delivery date", "Nieuwe leverdatum"), kind: "date", visible: when(is("delivery_status", "Delayed", "Partial Delivery")), required: when(is("delivery_status", "Delayed", "Partial Delivery")) },
    { key: "arrival_condition", label: w("Condition on arrival", "Staat bij aankomst"), kind: "select", options: catalogue.arrivalConditions, required: true, otherExplanation: true },
    { key: "inspection_result", label: w("Inspection result", "Resultaat keuring"), kind: "select", options: catalogue.deliveryInspectionResults, required: true, decision: ["Accepted", "Accepted with Comments", "Rejected"], hint: w("Accepted only after the required checks; QA / supervision decides.", "Pas geaccepteerd na de vereiste controles; QA / supervisie beslist.") },
    { key: "accepted_by", label: w("Inspection decided by", "Keuring besloten door"), kind: "text", auto: true, visible: when(filled("accepted_by")) },
    // Row 16 "Location dropdown · No · If accepted and stored" (mockup 08: optional, "When accepted and stored").
    { key: "storage_location", label: w("Storage location", "Opslaglocatie"), kind: "select", listKey: "storage_locations", otherExplanation: true, visible: deliveryAccepted, hint: w("When accepted and stored", "Bij acceptatie en opslag") },
    // Not a row of Excel v5.0 nor of mockup 08: kept only so an older record still shows it.
    { key: "stored_on_site", label: w("Stored on site", "Op locatie opgeslagen"), kind: "toggle", visible: when(all(filled("stored_on_site"), is("inspection_result", "Accepted", "Accepted with Comments"))) },
    { key: "discrepancy_type", label: w("Discrepancy type", "Soort afwijking"), kind: "multi", options: catalogue.deliveryDiscrepancies, visible: deliveryException, otherExplanation: true },
    { key: "discrepancy_remarks", label: w("Discrepancy / remarks", "Afwijking / opmerkingen"), kind: "text", required: deliveryException, visible: deliveryException },
    // Row 25 (v5.0): AUTO BAR only; filled with the signed-in user and stored, not asked in the form.
    person("received_by", w("Received by", "Ontvangen door"), { required: true, defaultsToCurrentUser: true, autoBarOnly: true, people: { users: true, partyTypes: [] }, hint: w("Filled with your name; a supervisor confirms receipt in the sign-off.", "Ingevuld met uw naam; een supervisor bevestigt de ontvangst in de ondertekening.") }),
  ],
  technical_instruction: [
    exactLocation,
    { key: "instruction_date", label: w("Instruction date", "Datum instructie"), kind: "date", required: true, defaultsToNow: true },
    { key: "instruction_type", label: w("Instruction type", "Soort instructie"), kind: "select", options: catalogue.instructionTypes, required: true, otherExplanation: true },
    discipline("discipline", true, w("Discipline", "Discipline")),
    { key: "instruction_category", label: w("Category / subject", "Categorie / onderwerp"), kind: "dependent", groups: catalogue.instructionCategories, parent: "discipline", required: true, otherExplanation: true, dropdown: true },
    { key: "drawing_reference", label: w("Drawing / document reference", "Tekening- / documentreferentie"), kind: "document", defaultTag: true, hint: w("Filled from the drawing below", "Uit de tekening hieronder") },
    { key: "reason", label: w("Reason / background", "Reden / achtergrond"), kind: "select", options: catalogue.instructionReasons, otherExplanation: true },
    { key: "reason_detail", label: w("Supporting explanation", "Toelichting"), kind: "text", visible: when(filled("reason")) },
    person("issued_to", w("Issued to", "Uitgegeven aan"), { required: true }),
    // Mockup 10: "DEFAULT · Contact of the Issued to company".
    { ...actionOwner, defaultTag: true, hint: w("Defaults to the contractor the instruction is issued to", "Standaard de aannemer aan wie de instructie is uitgegeven") },
    { key: "response_required_by", label: w("Response required by", "Antwoord vereist voor"), kind: "date" },
    { key: "acknowledged_by", label: w("Acknowledged by / date", "Ontvangst bevestigd door / datum"), kind: "text", auto: true, visible: when(filled("acknowledged_by")), hint: w("Acknowledgement is not acceptance of cost or time impact.", "Ontvangstbevestiging is geen akkoord met kosten- of tijdsimpact.") },
    relatedRecord(),
    recordStatus,
    // Row 21 (v5.0): "HIDDEN – auto, stored (record view / list / PDF only)": written by the Verify / Close action.
    { key: "closed_verified_by", label: w("Closed / verified by", "Gesloten / geverifieerd door"), kind: "text", auto: true, visible: when(filled("closed_verified_by")) },
  ],
  change_order: [
    exactLocation,
    { key: "request_date", label: w("Request date", "Datum aanvraag"), kind: "date", required: true, defaultsToNow: true },
    { key: "change_type", label: w("Change type", "Soort wijziging"), kind: "select", options: catalogue.changeTypes, required: true },
    { key: "change_category", label: w("Change category", "Categorie wijziging"), kind: "dependent", groups: catalogue.changeCategories, parent: "change_type", required: true, dropdown: true },
    // Workbook row 8. The client struck it on 19-11-2026; on 20-11-2026 they asked for every row of the sheet.
    { key: "change_reason", label: w("Reason for change", "Reden voor wijziging"), kind: "select", options: changeReasons, required: true, otherExplanation: true },
    person("originator", w("Originator / requester", "Aanvrager"), { required: true }),
    { key: "drawing_reference", label: w("Drawing / specification reference", "Tekening- / bestekreferentie"), kind: "document", defaultTag: true, hint: w("Filled from the drawing below", "Uit de tekening hieronder") },
    // Row 12 "Quantity / unit · Number + unit dropdown" (mockup 11: Quantity, Unit). Added / omitted only on an older record.
    { key: "quantity", label: w("Quantity", "Hoeveelheid"), kind: "number" },
    { key: "added_quantity", label: w("Added quantity", "Toegevoegde hoeveelheid"), kind: "number", min: 0, visible: when(filled("added_quantity")) },
    { key: "omitted_quantity", label: w("Omitted quantity", "Vervallen hoeveelheid"), kind: "number", min: 0, visible: when(filled("omitted_quantity")) },
    { key: "quantity_unit", label: w("Unit", "Eenheid"), kind: "select", listKey: "units", required: when({ any: [filled("quantity"), filled("added_quantity"), filled("omitted_quantity")] }), otherExplanation: true },
    { key: "cost_currency", label: w("Currency", "Valuta"), kind: "select", options: ["SRD", "USD", "EUR"], required: true },
    { key: "cost_impact", label: w("Cost impact", "Kostenimpact"), kind: "number", required: true, hint: w("Estimated; the approved amount is recorded separately", "Geschat; het goedgekeurde bedrag wordt apart vastgelegd") },
    { key: "time_impact", label: w("Time impact", "Tijdsimpact"), kind: "number", required: true, hint: w("Estimated", "Geschat") },
    // Change Order row 14 (v5.0): Calendar Days / Working Days only; an older "Hours" value stays readable.
    { key: "time_impact_unit", label: w("Time unit", "Tijdseenheid"), kind: "select", options: catalogue.changeTimeUnits, required: true },
    { key: "assessment", label: w("Cost / schedule assessment", "Kosten- / planningsbeoordeling"), kind: "textarea" },
    // Change Order row 16 (v5.0): not chosen in the form. Submitting sets Pending PM Approval; the Project
    // Manager's approval action sets Approved / Rejected / Returned (record_signoff_action).
    { key: "approval_status", label: w("Approval status", "Goedkeuringsstatus"), kind: "select", options: catalogue.changeApprovalStatuses, initial: "Draft", derived: true, decision: decisionStatuses, hint: w("Set by the submission and the Project Manager's approval action.", "Volgt uit de indiening en de goedkeuringsactie van de projectmanager.") },
    { key: "approved_by", label: w("Approved by", "Goedgekeurd door"), kind: "text", auto: true, visible: when(filled("approved_by")) },
    { key: "approved_on", label: w("Approval date", "Datum goedkeuring"), kind: "date", auto: true, visible: when(filled("approved_on")) },
    { key: "instruction_to_proceed", label: w("Instruction to proceed", "Opdracht tot uitvoering"), kind: "select", options: catalogue.instructionToProceed, required: true, initial: "Not Issued" },
    relatedRecord(w("Related records", "Gekoppelde registraties")),
  ],
  // The client's own PDR form already asks for the activity, the cause, the duration in days,
  // the critical-path impact and the recovery plan; only what it lacks is added here.
  delay_report: [
    exactLocation,
    { key: "delay_start_at", label: w("Delay start date/time", "Begin vertraging"), kind: "datetime", required: true },
    { key: "affected_activity", label: w("Affected activity", "Getroffen activiteit"), kind: "record", recordKinds: ["register:works_ongoing", "register:works_completed"], hint: w("The planned or running work record; or write the activity below", "Het geplande of lopende werk; of schrijf de activiteit hieronder") },
    // Mockup 05 shows one control: the typed activity is offered only while no work record is linked.
    { key: "affected_activity_text", label: w("Affected activity (not in the list)", "Getroffen activiteit (niet in de lijst)"), kind: "text", required: when(not(filled("affected_activity"))), visible: when(not(filled("affected_activity"))) },
    { key: "delay_cause_type", label: w("Delay cause type", "Soort oorzaak"), kind: "select", options: catalogue.delayCauseTypes, required: true },
    { key: "delay_cause_category", label: w("Delay cause category", "Categorie oorzaak"), kind: "dependent", groups: catalogue.delayCauseCategories, parent: "delay_cause_type", required: true, otherExplanation: true, dropdown: true },
    { key: "detailed_cause", label: w("Detailed cause", "Gedetailleerde oorzaak"), kind: "text", required: true, hint: w("What happened and why it delayed the activity", "Wat er gebeurde en waarom het de activiteit vertraagde") },
    // Row 10 (v5.0): "Same Project Company Register as Issue (13)", with the sheet's Weather / Shared / Undetermined for a
    // delay nobody is to blame for yet.
    person("responsible_party", w("Responsible party", "Verantwoordelijke partij"), { people: { users: false, closed: true, extra: ["Weather", "Shared", "Undetermined"] }, hint: w("Do not assign blame before responsibility is established", "Wijs geen schuld toe voordat de verantwoordelijkheid vaststaat") }),
    { key: "delay_duration", label: w("Delay duration", "Duur vertraging"), kind: "number", required: true, min: 0 },
    { key: "duration_unit", label: w("Duration unit", "Eenheid duur"), kind: "select", options: catalogue.durationUnits, required: true },
    // Excel v5.0 PDR rows 11-12 F: "Capture actual or estimated duration … Mark as estimated if not confirmed" and "make clear
    // whether the duration is actual or estimated". Starts as Estimated; the supervisor sets Actual once it is confirmed.
    { key: "duration_basis", label: w("Duration is", "Duur is"), kind: "select", options: ["Actual", "Estimated"], required: true, initial: "Estimated" },
    { key: "critical_path", label: w("Critical path impact", "Impact kritiek pad"), kind: "select", options: catalogue.criticalPathImpacts, required: true },
    { key: "milestone_impact", label: w("Schedule / milestone impact", "Impact planning / mijlpaal"), kind: "text" },
    { key: "recovery_action", label: w("Mitigation / recovery action", "Beperkende / herstelmaatregel"), kind: "text", required: true },
    actionOwner,
    { key: "target_recovery_date", label: w("Target recovery date", "Streefdatum herstel"), kind: "date" },
    recordStatus,
    closureNote(w("Closure note and reviewer", "Afsluitnotitie en beoordelaar")),
  ],
  lessons_learned: [
    { key: "recorded_on", label: w("Date recorded", "Datum vastgelegd"), kind: "date", required: true, defaultsToNow: true },
    { key: "project_phase", label: w("Project phase", "Projectfase"), kind: "select", options: catalogue.lessonPhases, required: true },
    { key: "lesson_category", label: w("Lesson category", "Categorie les"), kind: "dependent", groups: catalogue.lessonCategories, parent: "project_phase", required: true, dropdown: true },
    { key: "situation", label: w("Situation / context", "Situatie / context"), kind: "textarea", required: true },
    { key: "what_happened", label: w("What happened?", "Wat is er gebeurd?"), kind: "textarea", required: true },
    { key: "impact_types", label: w("Impact / consequence", "Impact / gevolg"), kind: "multi", options: catalogue.impactTypes, required: true, otherExplanation: true },
    { key: "impact_detail", label: w("Actual consequence", "Werkelijk gevolg"), kind: "text", required: true },
    { key: "root_cause", label: w("Root cause / contributing factors", "Grondoorzaak / bijdragende factoren"), kind: "textarea" },
    { key: "lesson_learned", label: w("Lesson learned", "Geleerde les"), kind: "textarea", required: true },
    { key: "recommendation", label: w("Recommendation / preventive action", "Aanbeveling / preventieve maatregel"), kind: "textarea", required: true },
    { key: "applicability", label: w("Applicability", "Toepasbaarheid"), kind: "select", options: catalogue.lessonApplicability, required: true },
    discipline("discipline", false, w("Discipline", "Discipline")),
    person("action_owner", w("Action owner", "Actiehouder")),
    // Row 17 "Status": AUTO BAR (top of form), read-only; not repeated in the sign-off card.
    { key: "review_status", autoBarOnly: true, label: w("Review status", "Beoordelingsstatus"), kind: "select", options: catalogue.lessonReviewStatuses, initial: "Draft", derived: true, hint: w("Set by the workflow: submitting the lesson shares it with every project of the organisation; there is no review step.", "Volgt uit de werkstroom: een ingediende les wordt direct gedeeld met alle projecten van de organisatie; er is geen beoordelingsstap.") },
    // No review step for a lesson (decision D-21, mockup 13): an older record that holds a reviewer still shows it.
    { key: "reviewed_by", label: w("Reviewed by", "Beoordeeld door"), kind: "text", auto: true, visible: when(filled("reviewed_by")) },
  ],
  agreement: [
    { key: "agreement_at", label: w("Meeting / agreement date", "Datum overleg / afspraak"), kind: "datetime", required: true },
    { key: "meeting_source", label: w("Meeting / source", "Overleg / bron"), kind: "select", options: catalogue.agreementSources, otherExplanation: true },
    // Not a row of Excel v5.0 Agreements Made nor of mockup 15: kept only so an older record still shows its reference.
    { key: "meeting_reference", label: w("Meeting number / reference", "Overlegnummer / referentie"), kind: "text", visible: when(filled("meeting_reference")) },
    { key: "agreement_type", label: w("Agreement type", "Soort afspraak"), kind: "select", options: catalogue.agreementTypes, required: true },
    { key: "agreement_category", label: w("Agreement category", "Categorie afspraak"), kind: "dependent", groups: catalogue.agreementCategories, parent: "agreement_type", required: true, dropdown: true },
    { key: "agreed_by", label: w("Agreed by", "Overeengekomen door"), kind: "people", required: true, hint: w("Every party that explicitly agreed; attendance alone is not agreement", "Elke partij die uitdrukkelijk akkoord ging; aanwezigheid alleen is geen akkoord") },
    { key: "action_required", label: w("Action required", "Actie nodig"), kind: "select", options: ["Yes", "No"], required: true },
    { ...actionOwner, required: actionRequired, visible: actionRequired, hint: w("One accountable owner; the action becomes its own action record.", "Eén verantwoordelijke; de actie wordt een eigen actie.") },
    { key: "due_date", label: w("Due date", "Uiterste datum"), kind: "date", required: actionRequired, visible: actionRequired },
    discipline("discipline", false, w("Related discipline", "Gerelateerde discipline")),
    { key: "related_location", label: w("Related location", "Gerelateerde locatie"), kind: "location" },
    relatedRecord(),
    recordStatus,
  ],
  photo: [
    { key: "photo_purpose", label: w("Photo purpose", "Doel van de foto"), kind: "select", options: catalogue.photoPurposes, required: true, otherExplanation: true },
    // v5.0 (25-11-2026) separates what D05 (21-11-2026) had joined: row 4 is the Photo category, filtered by the
    // purpose; row 5 is the optional Work discipline, for photos of construction work.
    { key: "photo_category", label: w("Photo category", "Fotocategorie"), kind: "dependent", groups: catalogue.photoCategories, parent: "photo_purpose", required: true, dropdown: true, hint: w("Options depend on Photo purpose", "Keuzes hangen af van het doel van de foto") },
    { ...discipline("discipline", false, w("Work discipline", "Werkdiscipline")), defaultTag: true, visible: when(filled("photo_purpose")), hint: w("Taken from the related record when one is linked", "Uit de gekoppelde registratie als er een is") },
    { key: "building_area", label: w("Work location", "Werklocatie"), kind: "location" },
    // Mockup 01 "Exact location / grid / level": stored as location_detail (older photo records and the quick capture use it).
    // G03 / D-59: Work location (row 6/9) is required; the detail text is filled from the pin when the drawing has a grid
    // (L3), copied from a related record, or typed ("otherwise user completes text").
    { key: "location_detail", label: w("Exact location / grid / level", "Exacte locatie / stramien / niveau"), kind: "text", maxLength: 120, required: true, hint: w("Grid / room, e.g. Level 1, grids B-C / 2-3, slab S1", "Stramien / ruimte, bv. Niveau 1, stramien B-C / 2-3, vloer S1") },
    relatedRecord(),
  ],
  works_ongoing: [
    { key: "report_date", label: w("Report date", "Rapportdatum"), kind: "date", required: true, defaultsToNow: true },
    { key: "shift", label: w("Shift", "Dienst"), kind: "select", listKey: "shifts", otherExplanation: true },
    { key: "weather", label: w("Weather", "Weer"), kind: "select", options: catalogue.weatherConditions, required: true, hint: w("One value per shift; the first record of the day sets it for the others", "Eén waarde per dienst; de eerste registratie van de dag vult de andere in") },
    { key: "rainfall", label: w("Rainfall", "Neerslag"), unit: w("mm", "mm"), kind: "number", min: 0, max: 500, visible: rainyWeather, hint: w("From the site rain gauge, if there is one", "Van de regenmeter op de bouwplaats, als die er is") },
    { key: "weather_hours_lost", label: w("Working time lost due to weather", "Werktijd verloren door weer"), unit: w("hours", "uren"), kind: "number", min: 0, max: 24, visible: rainyWeather, hint: w("Hours this crew could not work; supports a delay report", "Uren dat deze ploeg niet kon werken; ondersteunt een vertragingsrapport") },
    discipline("discipline", true),
    // Not a row of Excel v5.0 nor of mockups 02 / 03: kept only so an older record still shows the value it holds.
    { ...discipline("secondary_discipline", false, w("Secondary discipline", "Tweede discipline")), visible: when(filled("secondary_discipline")) },
    { key: "activity", label: w("Activity", "Activiteit"), kind: "activity", parent: "discipline", required: true },
    ...locationFields(),
    // Works Ongoing row 16 (v5.0): click buttons, multi-select, the options of Activity Detail Guide column H for the chosen
    // discipline and activity, with "Other". No separate free-text field: the own description goes in Remarks (row 20),
    // which is required when "Other" is chosen. Records made before v5.0 keep their typed description (work_item).
    { key: "work_items", label: w("What exactly is being worked on?", "Waar wordt precies aan gewerkt?"), kind: "completion", guide: "ongoing", parent: "activity", required: true },
    { key: "work_item", label: w("Work description (before v5.0)", "Werkomschrijving (vóór v5.0)"), kind: "text", visible: when(filled("work_item")) },
    ...quantityFields(w("Quantity completed", "Hoeveelheid gereed")),
    { key: "progress_status", label: w("Progress status", "Voortgangsstatus"), kind: "select", options: catalogue.progressStatuses, required: true },
    { key: "progress_percent", label: w("Progress percentage", "Voortgangspercentage"), kind: "number", min: 0, max: 100, slider: true },
    // Mockup 02 "DEFAULT · Last used for this activity" (Excel row 14: pre-filled, editable).
    { key: "crew", label: w("Crew / contractor", "Ploeg / aannemer"), kind: "people", required: true, defaultTag: true, hint: w("Last used for this activity · change if needed", "Laatst gebruikt voor deze activiteit · wijzig zo nodig"), people: { users: false, partyTypes: ["contractor", "subcontractor"], listKey: "crews" } },
    { key: "start_time", label: w("Start time", "Begintijd"), kind: "time" },
    { key: "finish_time", label: w("Finish time", "Eindtijd"), kind: "time" },
    { key: "crosses_midnight", label: w("Work crosses midnight", "Werk loopt over middernacht"), kind: "toggle", visible: when({ earlier: ["finish_time", "start_time"] }) },
    { key: "element_type", label: w("Element", "Element"), kind: "select", options: ["Slab", "Beam", "Column", "Footing", "Wall", "Other"], visible: concretePouring, required: concretePouring, otherExplanation: true },
    { key: "element_id", label: w("Element ID", "Element-ID"), kind: "text", visible: concretePouring, required: concretePouring },
    { key: "concrete_grade", label: w("Concrete grade / mix", "Betonsterkte / mengsel"), kind: "text", visible: concretePouring, required: concretePouring },
    { key: "concrete_volume", label: w("Volume (m³)", "Volume (m³)"), kind: "number", visible: concretePouring, required: concretePouring, min: 0 },
    { key: "delivery_tickets", label: w("Delivery ticket / batch references", "Leverbon- / batchreferenties"), kind: "text", visible: concretePouring },
    { key: "slump_cube_refs", label: w("Slump and cube sample references", "Referenties zetmaat en kubussen"), kind: "text", visible: concretePouring },
    { ...activityAnswers, visible: when(filled("activity")) },
    // Free-text details of records saved before the activity prompts; shown while they hold text.
    { key: "activity_details", label: w("Details for this activity", "Gegevens voor deze activiteit"), kind: "textarea", visible: when(filled("activity_details")) },
    { key: "inspection_reference", label: w("Inspection / test reference", "Inspectie- / testreferentie"), kind: "record", recordKinds: ["inspection", "register:test", "register:inspection_request"] },
    // Row 19 "Always (optional); required when Progress status = On Hold"; mockup 02: the switch "Is work blocked?", on
    // by itself when the status is On Hold, then the list.
    { key: "work_blocked", label: w("Is work blocked?", "Is het werk belemmerd?"), kind: "toggle", hint: w("Switches on automatically when status = On Hold", "Gaat vanzelf aan bij status On Hold") },
    { key: "blocker", label: w("Blocker / issue", "Belemmering"), kind: "select", options: catalogue.workBlockers, otherExplanation: true, required: when(is("progress_status", "On Hold")), visible: when({ any: [is("work_blocked", "yes"), is("progress_status", "On Hold"), filled("blocker")] }) },
    { key: "blocker_record", label: w("Linked issue or delay report", "Gekoppeld issue of vertragingsrapport"), kind: "record", recordKinds: ["finding", "ncr", "register:delay_report"], visible: when(all(filled("blocker"), not(is("blocker", "None")))) },
    { key: "remarks", label: w("Remarks", "Opmerkingen"), kind: "text", required: when(is("work_items", "Other")), hint: w("Describe the work yourself here; required when \"Other\" is chosen above", "Beschrijf hier zelf het werk; verplicht als hierboven \"Other\" is gekozen") },
    { ...recordStatus, autoBarOnly: false, label: w("Workflow status", "Workflowstatus") },
  ],
  works_completed: [
    // Row 3.1 (v5.0): the Works Ongoing record this completion closes; it fills the fields below so nothing is typed twice.
    { key: "based_on", label: w("Based on Works Ongoing record", "Gebaseerd op de registratie Werkzaamheden gaande"), kind: "record", recordKinds: ["register:works_ongoing"], required: true, hint: w("Copies discipline, activity, location, contractor and unit · nothing has to be typed twice", "Neemt discipline, activiteit, locatie, aannemer en eenheid over · niets hoeft twee keer getypt") },
    { key: "completion_date", label: w("Completion date", "Datum gereed"), kind: "date", required: true, defaultsToNow: true },
    discipline("discipline", true),
    // Not a row of Excel v5.0 nor of mockups 02 / 03: kept only so an older record still shows the value it holds.
    { ...discipline("secondary_discipline", false, w("Secondary discipline", "Tweede discipline")), visible: when(filled("secondary_discipline")) },
    { key: "activity", label: w("Activity", "Activiteit"), kind: "activity", parent: "discipline", required: true },
    ...locationFields(w("The exact completed section, e.g. Level 1, grids A-D/1-4", "Het exacte gereedgekomen deel, bv. Niveau 1, stramien A-D/1-4")),
    { key: "completed_items", label: w("What was completed?", "Wat is gereed?"), kind: "completion", parent: "activity", required: true, otherExplanation: true, hint: w("Photo evidence is recommended: add before/after or completion photos to this record.", "Fotobewijs wordt aanbevolen: voeg voor/na- of opleverfoto's toe aan deze registratie.") },
    // Row 8.1 (v5.0): the technical details of the selected activity; concrete pouring asks for its own set.
    { key: "element_type", label: w("Element", "Element"), kind: "select", options: ["Slab", "Beam", "Column", "Footing", "Wall", "Other"], visible: concretePouring, otherExplanation: true },
    { key: "element_id", label: w("Element ID", "Element-ID"), kind: "text", visible: concretePouring },
    { key: "concrete_grade", label: w("Concrete grade / mix", "Betonsterkte / mengsel"), kind: "text", visible: concretePouring },
    { key: "concrete_volume", label: w("Volume (m³)", "Volume (m³)"), kind: "number", visible: concretePouring, min: 0 },
    { key: "delivery_tickets", label: w("Delivery ticket / batch references", "Leverbon- / batchreferenties"), kind: "text", visible: concretePouring },
    { key: "slump_cube_refs", label: w("Slump and cube sample references", "Referenties zetmaat en kubussen"), kind: "text", visible: concretePouring },
    { ...activityAnswers, visible: when(filled("activity")) },
    ...quantityFields(w("Quantity completed", "Hoeveelheid gereed")),
    { key: "inspection_status", label: w("Completion / inspection status", "Status gereed / keuring"), kind: "select", options: catalogue.completionInspectionStatuses, required: true, decision: ["Inspected - Accepted", "Inspected - Rejected"], hint: w("Set automatically from the linked inspection result", "Automatisch uit het resultaat van de gekoppelde inspectie") },
    { key: "inspected_by", label: w("Inspected by", "Gekeurd door"), kind: "text", auto: true, visible: when(filled("inspected_by")) },
    { key: "inspection_reference", label: w("Inspection reference", "Inspectiereferentie"), kind: "record", recordKinds: ["inspection", "register:test", "register:inspection_request"], visible: when(matches("inspection_status", "^Inspected")) },
    { key: "ncr_reference", label: w("Linked NCR / issue", "Gekoppelde NCR / issue"), kind: "record", recordKinds: ["ncr", "finding"], visible: when({ any: [is("inspection_status", "Inspected - Rejected"), filled("outstanding")] }), required: when(is("inspection_status", "Inspected - Rejected")) },
    { key: "crew", label: w("Contractor / crew", "Aannemer / ploeg"), kind: "people", required: true, people: { users: false, partyTypes: ["contractor", "subcontractor"], listKey: "crews" } },
    { key: "outstanding", label: w("Outstanding work / defects", "Openstaand werk / gebreken"), kind: "text", visible: when(not(is("inspection_status", "Inspected - Accepted"))) },
    { key: "remarks", label: w("Remarks", "Opmerkingen"), kind: "text" },
    { ...recordStatus, autoBarOnly: false, label: w("Workflow status", "Workflowstatus") },
  ],
  // v5.0 removed Shift, Attendance status and Competency / authorization status; the register keeps contractor, discipline and number.
  workforce: [],
  // The workbook has no Inspections sheet; the client confirmed the checklist stays as it is
  // (20-11-2026). These are the workbook's shared classifications, so inspections filter like
  // every other record, and the links to the work they inspect.
  inspection: [
    // Row 8 "Location block: drawing picker + pin → building / level (auto) + detail text" (mockup 09 "Exact location").
    exactLocation,
    // Excel v5.0 Inspections 7-10 and mockup 09: asked when the inspection starts, type, category and discipline required.
    { key: "inspection_type", label: w("Inspection type", "Soort inspectie"), kind: "select", options: catalogue.inspectionTypes, required: true, otherExplanation: true, dropdown: true },
    { key: "inspection_category", label: w("Inspection category", "Inspectiecategorie"), kind: "dependent", groups: catalogue.inspectionCategories, parent: "inspection_type", required: true, otherExplanation: true, dropdown: true },
    // Row 9 (v5.0): "AUTO from the linked work / material record (7)", shown read-only once that record filled it.
    { ...discipline("discipline", true, w("Discipline", "Discipline")), followsLink: "related_record" },
    { key: "related_record", label: w("Work activity / material", "Werkactiviteit / materiaal"), kind: "record", recordKinds: ["register:works_ongoing", "register:works_completed", "register:delivery", "ncr", "finding"], hint: w("Linked work record or material: it fills the discipline", "Gekoppelde werkregistratie of materiaal: die vult de discipline") },
    { key: "drawing_reference", label: w("Drawing / specification reference", "Tekening- / specificatiereferentie"), kind: "document", defaultTag: true, hint: w("Filled from the drawing below · add spec clause if needed", "Uit de tekening hieronder · voeg zo nodig een bestekclausule toe") },
    { key: "checklist_version", label: w("Checklist version", "Checklistversie"), kind: "text", auto: true, visible: when(filled("checklist_version")), hint: w("Revision and upload date of the checklist, kept with the inspection", "Revisie en uploaddatum van de checklist, bewaard bij de inspectie") },
    { key: "inspection_result", label: w("Inspection result", "Inspectieresultaat"), kind: "select", options: catalogue.inspectionResults, required: true, hint: w("Suggested from the checklist: all Pass / N/A is Accepted, any Fail is Re-inspection Required", "Voorgesteld vanuit de checklist: alles Pass / N.v.t. is Accepted, een Fail is Re-inspection Required") },
    { key: "findings", label: w("Findings / observations", "Bevindingen / waarnemingen"), kind: "textarea", visible: needsFindings, required: needsFindings },
    { key: "finding_types", label: w("Finding type", "Soort bevinding"), kind: "multi", options: catalogue.inspectionFindingTypes, visible: needsFindings, required: needsFindings, otherExplanation: true },
    { key: "corrective_action", label: w("Corrective action required", "Vereiste correctieve actie"), kind: "textarea", visible: needsFindings },
    person("responsible_contractor", w("Responsible contractor / person", "Verantwoordelijke aannemer / persoon"), { people: { users: false, partyTypes: ["contractor", "subcontractor"] }, visible: needsFindings }),
    { key: "reinspection_date", label: w("Re-inspection date", "Datum herkeuring"), kind: "date", visible: when(is("inspection_result", "Re-inspection Required", "Rejected")), required: when(is("inspection_result", "Re-inspection Required")) },
    { key: "ncr_reference", label: w("NCR reference", "NCR-referentie"), kind: "record", recordKinds: ["ncr"], visible: needsFindings },
    person("contractor_witness", w("Contractor witness", "Getuige aannemer"), { people: { users: true, partyTypes: ["contractor", "subcontractor"] } }),
  ],
};

// Works Completed rows 4, 5, 10 and 13 (v5.0, column I "auto-filled, read-only", mockup 03 "AUTO · From WO-…"): taken
// from the Works Ongoing record the completion is based on, and read-only while that record gives them.
for (const key of ["discipline", "activity", "quantity_unit", "crew"]) {
  const field = specForms.works_completed.find((item) => item.key === key);
  if (field) field.lockedWhen = { test: (values) => Boolean(one(values, "based_on")) && val(values, key).length > 0, source: w("From the Works ongoing record", "Uit de registratie Werkzaamheden gaande") };
}
// Mockup 03 "Quantity completed · DEFAULT · Sum of the daily Works ongoing quantities · change if needed".
{
  const field = specForms.works_completed.find((item) => item.key === "quantity");
  if (field) Object.assign(field, { defaultTag: true, hint: w("Sum of the daily Works ongoing quantities · change if needed", "Som van de dagelijkse hoeveelheden uit Werkzaamheden gaande · wijzig zo nodig") });
}

/**
 * START HERE: "Use the relevant form sheet to build each screen in the stated field order."
 * Each form is laid out row by row in the order of its sheet. A string is a field of
 * `specForms`; a slot is a row whose control belongs to the screen itself because it is stored
 * on the record (title, description, location, photos, people that own the record). System
 * rows (record ID, project, reported by, the sign-off panel) stand in the form's head or on the
 * saved record and are not repeated here.
 */
export type SheetSlot = { slot: string; label: Words; required?: boolean; hint?: Words };
/**
 * One row of the sheet made of several controls, e.g. "Start / finish time" or a dropdown
 * with its short text. `label` is the sheet's row label; without it the first control's own
 * label (which is the sheet's) heads the row.
 */
export type SheetRow = { row: string; label?: Words; required?: boolean; items: Array<string | SheetSlot> };
export type SheetItem = string | SheetSlot | SheetRow;
const slot = (name: string, en: string, nl: string, required = false, hint?: Words): SheetSlot => ({ slot: name, label: w(en, nl), required, hint });
const row = (name: string, items: Array<string | SheetSlot>, label?: Words, required = false): SheetRow => ({ row: name, items, label, required });

/** The version of the server rule table (app_private.spec_form_rules) this form is written for. */
export const specRulesVersion = "1";

export const sheetLayouts: Partial<Record<SpecFormKey, SheetItem[]>> = {
  issue: [
    "identified_at",
    "issue_type",
    "issue_category",
    slot("title", "Title", "Titel", true),
    slot("description", "Description", "Omschrijving", true),
    slot("location", "Location", "Locatie", true),
    "exact_location",
    "discipline",
    "priority",
    "impact_types",
    "immediate_action",
    row("responsible", ["responsible_party", "responsible_person"]),
    "corrective_action",
    "target_date",
    "related_record",
    slot("attachments", "Attachments", "Bijlagen"),
    "workflow_status",
  ],
  ncr: [
    "raised_at",
    "ncr_type",
    "ncr_category",
    slot("title", "Title", "Titel", true),
    slot("description", "Non-conformance description", "Omschrijving van de afwijking", true),
    "discipline",
    slot("location", "Location / element", "Locatie / element", true),
    "exact_location",
    "requirement_reference",
    "detected_during",
    "related_inspection",
    "severity",
    row("containment", ["containment", "containment_justification", "containment_details"]),
    "disposition",
    "root_cause_category",
    "root_cause_analysis",
    "corrective_action",
    "action_owner",
    "target_date",
    slot("attachments", "Attachments", "Bijlagen"),
    "workflow_status",
  ],
  hse: [
    "observed_at",
    "hse_type",
    "hse_category",
    slot("title", "Title", "Titel", true),
    slot("description", "Observation / hazard description", "Omschrijving observatie / gevaar", true),
    slot("location", "Location", "Locatie", true),
    "exact_location",
    "person_involved",
    "potential_consequences",
    "risk_likelihood",
    "risk_severity",
    "risk_rating",
    "immediate_action",
    "corrective_action",
    "action_owner",
    "due_date",
    slot("photos", "Photo evidence", "Fotobewijs", false, w("Recommended", "Aanbevolen")),
    "related_record",
    row("status", ["workflow_status", "closure_note"]),
  ],
  hse_incident: [
    "incident_at",
    "incident_type",
    "incident_category",
    slot("title", "Incident title", "Titel incident", true),
    slot("description", "Detailed event description", "Gedetailleerde omschrijving van de gebeurtenis", true),
    slot("location", "Exact location", "Exacte locatie", true),
    "exact_location",
    "people_involved",
    "injury_classification",
    "injury_nature",
    "body_part",
    "environmental_impact",
    row("damage", ["property_damage", "property_damage_detail"]),
    "immediate_response",
    row("notified", ["authorities_notified", "notification_log"]),
    "witnesses",
    "incident_severity",
    "investigation_required",
    "investigation_findings",
    "corrective_actions",
    slot("photos", "Photo / document evidence", "Foto- / documentbewijs"),
    "related_observation",
    row("status", ["workflow_status", "closure_note"]),
    row("reviewer", ["hse_reviewer"], w("HSE reviewer", "HSE-beoordelaar"), true),
  ],
  works_ongoing: [
    slot("title", "Title", "Titel", true),
    "report_date",
    "shift",
    "weather",
    row("rain", ["rainfall", "weather_hours_lost"]),
    row("discipline", ["discipline", "secondary_discipline"]),
    "activity",
    slot("location", "Building / area", "Gebouw / gebied", true),
    "exact_location",
    slot("drawing_location", "Drawing location (PDF + pin)", "Tekeninglocatie (PDF + pin)"),
    "work_items",
    "work_item",
    row("quantity", ["quantity", "quantity_na"]),
    "quantity_unit",
    "progress_status",
    "progress_percent",
    "crew",
    row("times", ["start_time", "finish_time", "crosses_midnight"], w("Start / finish time", "Begin- / eindtijd")),
    row("details", ["element_type", "element_id", "concrete_grade", "concrete_volume", "delivery_tickets", "slump_cube_refs", "activity_answers", "activity_details"], w("Activity-specific technical details", "Activiteitspecifieke technische gegevens")),
    "inspection_reference",
    slot("photos", "Photos", "Foto's"),
    row("blocker", ["work_blocked", "blocker", "blocker_record"], w("Blocker / issue", "Belemmering")),
    "remarks",
    "workflow_status",
  ],
  works_completed: [
    slot("title", "Title", "Titel", true),
    "based_on",
    "completion_date",
    "discipline",
    "secondary_discipline",
    "activity",
    slot("location", "Building / area", "Gebouw / gebied", true),
    "exact_location",
    slot("drawing_location", "Drawing location (PDF + pin)", "Tekeninglocatie (PDF + pin)"),
    "completed_items",
    row("details", ["element_type", "element_id", "concrete_grade", "concrete_volume", "delivery_tickets", "slump_cube_refs", "activity_answers"], w("Activity-specific technical details", "Activiteitsspecifieke technische gegevens")),
    row("quantity", ["quantity", "quantity_na"]),
    "quantity_unit",
    row("inspection", ["inspection_status", "inspected_by"]),
    row("reference", ["inspection_reference", "ncr_reference"]),
    "crew",
    slot("photos", "Photo evidence", "Fotobewijs", false, w("Recommended: before/after or the inspected element", "Aanbevolen: voor/na of het gekeurde element")),
    "outstanding",
    "remarks",
    "workflow_status",
  ],
  delivery: [
    slot("title", "Title", "Titel", true),
    row("delivery_at", ["delivery_at", "planned_delivery_at"]),
    "supplier",
    "purchase_order",
    "delivery_note_number",
    "material_group",
    "material_category",
    "material_specification",
    "batch_number",
    slot("certificate", "Certificate / test certificate", "Certificaat / testcertificaat", false, w("Mill certificate, cement test certificate, product or pile certificate. Required for the groups that need a batch number.", "Walscertificaat, cementtestcertificaat, product- of paalcertificaat. Verplicht voor de groepen met een batchnummer.")),
    row("concrete_ticket", ["ticket_number", "truck_number", "concrete_class", "batching_time", "arrival_time", "discharge_end_time", "slump_mm", "concrete_temperature", "water_added", "cubes_taken"], w("Concrete delivery ticket details", "Gegevens leverbon beton")),
    "ordered_quantity",
    "delivered_quantity",
    "unit",
    row("delivery_status", ["delivery_status", "revised_delivery_date"]),
    "arrival_condition",
    row("inspection", ["inspection_result", "accepted_by"]),
    row("storage_location", ["storage_location", "stored_on_site"]),
    row("discrepancy", ["discrepancy_remarks", "discrepancy_type"]),
    slot("photos", "Photos / documents", "Foto's / documenten"),
    "received_by",
  ],
  technical_instruction: [
    slot("title", "Title", "Titel", true),
    "instruction_date",
    "instruction_type",
    "discipline",
    "instruction_category",
    slot("location", "Location / element", "Locatie / element", true),
    "exact_location",
    "drawing_reference",
    slot("description", "Instruction description", "Omschrijving instructie", true),
    row("reason", ["reason", "reason_detail"]),
    "issued_to",
    "action_owner",
    "response_required_by",
    "workflow_status",
    slot("attachments", "Attachments", "Bijlagen"),
    "related_record",
    "acknowledged_by",
    "closed_verified_by",
  ],
  change_order: [
    "request_date",
    "change_type",
    "change_category",
    slot("title", "Change title", "Titel wijziging", true),
    slot("description", "Change description", "Omschrijving wijziging", true),
    "change_reason",
    "originator",
    slot("location", "Location / work package", "Locatie / werkpakket", true),
    "exact_location",
    "drawing_reference",
    row("quantity", ["quantity", "added_quantity", "omitted_quantity", "quantity_unit"], w("Quantity / unit", "Hoeveelheid / eenheid")),
    row("cost", ["cost_impact", "cost_currency"]),
    row("time", ["time_impact", "time_impact_unit"]),
    "assessment",
    // Row 16 "Approval status": AUTO BAR (top of form), read-only (mockup 11), not a field of the Approval card.
    "instruction_to_proceed",
    "related_record",
    slot("attachments", "Attachments", "Bijlagen"),
    row("approvers", ["approved_by", "approved_on"], w("Prepared / reviewed / approved by", "Opgesteld / beoordeeld / goedgekeurd door")),
  ],
  delay_report: [
    slot("title", "Title", "Titel", true),
    "delay_start_at",
    row("activity", ["affected_activity", "affected_activity_text"], undefined, true),
    slot("location", "Location", "Locatie", true),
    "exact_location",
    "delay_cause_type",
    "delay_cause_category",
    "detailed_cause",
    "responsible_party",
    row("duration", ["delay_duration", "duration_basis"]),
    "duration_unit",
    "critical_path",
    "milestone_impact",
    "recovery_action",
    "action_owner",
    "target_recovery_date",
    slot("photos", "Evidence", "Bewijs"),
    row("status", ["workflow_status", "closure_note"]),
  ],
  lessons_learned: [
    "recorded_on",
    "project_phase",
    "lesson_category",
    slot("title", "Title", "Titel", true),
    "situation",
    "what_happened",
    row("impact", ["impact_types", "impact_detail"]),
    "root_cause",
    "lesson_learned",
    "recommendation",
    "applicability",
    "discipline",
    "action_owner",
    slot("photos", "Attachments", "Bijlagen"),
    "review_status",
    row("reviewed", ["reviewed_by"], w("Recorded by / reviewed by", "Vastgelegd door / beoordeeld door")),
  ],
  agreement: [
    "agreement_at",
    row("source", ["meeting_source", "meeting_reference"]),
    "agreement_type",
    "agreement_category",
    slot("title", "Agreement / decision title", "Titel afspraak / besluit", true),
    slot("description", "Agreement details", "Details afspraak", true),
    "agreed_by",
    "action_required",
    "action_owner",
    "due_date",
    row("related", ["discipline", "related_location"], w("Related discipline / location", "Gerelateerde discipline / locatie")),
    "related_record",
    "workflow_status",
    slot("photos", "Evidence / minutes", "Bewijs / notulen"),
  ],
};

export const isSheetRow = (item: SheetItem): item is SheetRow => typeof item !== "string" && "row" in item;
export const isSheetSlot = (item: SheetItem | string): item is SheetSlot => typeof item !== "string" && "slot" in item;
/** The spec fields of a sheet layout, top to bottom (rows flattened). */
/**
 * Numbered sections of a sheet form (mockups v6: "one continuous page, numbered sections"). A section starts at
 * the sheet item named in `from` (a field key, a slot name or a row name) and runs to the next one. The rows keep the
 * order of the workbook; the headings only group them, so the order of the fields never changes.
 */
/** `hint` is the short line at the right of the card heading in the mockups ("What is the problem?"). */
export type SheetSection = { from: string; title: Words; hint?: Words };

/**
 * How many of the 12 columns of a section card a row takes (mockups v6). A row that is not listed takes 12 for a long
 * control (text area, list, tiles, the screen's own slots) and 6 for a short one. On a phone every row takes the width.
 */
export const sheetSpans: Partial<Record<SpecFormKey, Record<string, number>>> = {};

/** Fields the mockups show as a row of pills although their list is long (a dropdown elsewhere). */
// Mockup 01 shows Photo purpose as separate pills, like the other type buttons.
export const chipFields: readonly string[] = ["photo_purpose", "issue_type", "hse_type", "incident_type", "element_type", "delivery_status", "arrival_condition", "delay_cause_type", "detected_during", "root_cause_category", "reason", "meeting_source", "environmental_impact", "property_damage", "injury_classification", "injury_nature", "body_part", "discrepancy_type"];
/** Fields the mockups show as one segmented control although their list has six values. */
export const segmentedFields: readonly string[] = ["disposition", "inspection_status", "inspection_result"];

export function sheetSpan(form: SpecFormKey, name: string, fallback: number): number {
  return sheetSpans[form]?.[name] ?? fallback;
}
export const sheetSections: Partial<Record<SpecFormKey, SheetSection[]>> = {
  works_ongoing: [
    { from: "title", title: w("General", "Algemeen") },
    { from: "discipline", title: w("Work", "Werk") },
    { from: "location", title: w("Location", "Locatie") },
    { from: "work_items", title: w("Progress", "Voortgang") },
    { from: "details", title: w("Technical", "Technisch") },
    { from: "photos", title: w("Blockers and photos", "Belemmeringen en foto's") },
    { from: "workflow_status", title: w("Sign-off", "Ondertekening") },
  ],
  works_completed: [
    { from: "title", title: w("General", "Algemeen") },
    { from: "discipline", title: w("Work", "Werk") },
    { from: "location", title: w("Location", "Locatie") },
    { from: "completed_items", title: w("Progress", "Voortgang") },
    { from: "inspection", title: w("Technical", "Technisch") },
    { from: "crew", title: w("Crew and photos", "Ploeg en foto's") },
    { from: "workflow_status", title: w("Sign-off", "Ondertekening") },
  ],
  // The other sheet forms: the workbook's row order, grouped as General, what the record is about, what happens next,
  // evidence and sign-off (decision D-12: the groups are inferred; the order of the rows is the workbook's).
  issue: [
    { from: "identified_at", title: w("General", "Algemeen") },
    { from: "location", title: w("Location and impact", "Locatie en impact") },
    { from: "immediate_action", title: w("Action", "Actie") },
    { from: "related_record", title: w("Evidence", "Bewijs") },
    { from: "workflow_status", title: w("Sign-off", "Ondertekening") },
  ],
  ncr: [
    { from: "raised_at", title: w("General", "Algemeen") },
    { from: "requirement_reference", title: w("Requirement and detection", "Eis en constatering") },
    { from: "containment", title: w("Containment and cause", "Beheersing en oorzaak") },
    { from: "corrective_action", title: w("Corrective action", "Corrigerende actie") },
    { from: "attachments", title: w("Evidence", "Bewijs") },
    { from: "workflow_status", title: w("Sign-off", "Ondertekening") },
  ],
  hse: [
    { from: "observed_at", title: w("General", "Algemeen") },
    { from: "person_involved", title: w("People and risk", "Personen en risico") },
    { from: "immediate_action", title: w("Action", "Actie") },
    { from: "photos", title: w("Evidence", "Bewijs") },
    { from: "status", title: w("Sign-off", "Ondertekening") },
  ],
  hse_incident: [
    { from: "incident_at", title: w("General", "Algemeen") },
    { from: "people_involved", title: w("People and injury", "Personen en letsel") },
    { from: "environmental_impact", title: w("Impact and response", "Gevolgen en reactie") },
    { from: "incident_severity", title: w("Severity and investigation", "Ernst en onderzoek") },
    { from: "photos", title: w("Evidence", "Bewijs") },
    { from: "status", title: w("Sign-off", "Ondertekening") },
  ],
  delivery: [
    { from: "title", title: w("General", "Algemeen") },
    { from: "supplier", title: w("Supplier and order", "Leverancier en bestelling") },
    { from: "material_group", title: w("Material", "Materiaal") },
    { from: "ordered_quantity", title: w("Quantity", "Hoeveelheid") },
    { from: "delivery_status", title: w("Condition and inspection", "Staat en keuring") },
    { from: "photos", title: w("Evidence", "Bewijs") },
    { from: "received_by", title: w("Sign-off", "Ondertekening") },
  ],
  technical_instruction: [
    { from: "title", title: w("General", "Algemeen") },
    { from: "instruction_type", title: w("Scope", "Reikwijdte") },
    { from: "description", title: w("Instruction", "Instructie") },
    { from: "issued_to", title: w("Issue and response", "Uitgifte en reactie") },
    { from: "attachments", title: w("Evidence", "Bewijs") },
    { from: "acknowledged_by", title: w("Sign-off", "Ondertekening") },
  ],
  change_order: [
    { from: "request_date", title: w("General", "Algemeen") },
    { from: "location", title: w("Location", "Locatie") },
    { from: "quantity", title: w("Impact", "Impact") },
    { from: "approval_status", title: w("Decision", "Besluit") },
    { from: "related_record", title: w("Evidence", "Bewijs") },
    { from: "approvers", title: w("Sign-off", "Ondertekening") },
  ],
  delay_report: [
    { from: "title", title: w("General", "Algemeen") },
    { from: "activity", title: w("Activity and location", "Activiteit en locatie") },
    { from: "delay_cause_type", title: w("Cause", "Oorzaak") },
    { from: "duration", title: w("Impact and recovery", "Impact en herstel") },
    { from: "photos", title: w("Evidence", "Bewijs") },
    { from: "status", title: w("Sign-off", "Ondertekening") },
  ],
  lessons_learned: [
    { from: "recorded_on", title: w("General", "Algemeen") },
    { from: "situation", title: w("Lesson", "Les") },
    { from: "discipline", title: w("Application", "Toepassing") },
    { from: "photos", title: w("Evidence", "Bewijs") },
    { from: "review_status", title: w("Sign-off", "Ondertekening") },
  ],
  agreement: [
    { from: "agreement_at", title: w("General", "Algemeen") },
    { from: "agreed_by", title: w("Agreement", "Afspraak") },
    { from: "action_required", title: w("Action", "Actie") },
    { from: "related", title: w("Links", "Koppelingen") },
    { from: "workflow_status", title: w("Sign-off", "Ondertekening") },
    { from: "photos", title: w("Evidence", "Bewijs") },
  ],
};
/** The name a sheet item goes by in `sheetSections`. */
export const sheetItemName = (item: SheetItem): string => (typeof item === "string" ? item : isSheetRow(item) ? item.row : item.slot);

export const sheetKeys = (form: SpecFormKey): string[] => (sheetLayouts[form] ?? []).flatMap((item) => (isSheetRow(item) ? item.items : [item])).filter((item): item is string => typeof item === "string");


/** Rows of a `rows` field that come from the Activity Detail Guide (F07). */
export const promptSource = "__activity_prompts";

/**
 * Concrete Pouring keeps the form's own fields of mockup 02 (Element ID, grade, delivery ticket, slump and cube refs, all
 * filled from the linked delivery ticket); the sheet's rows for the same values are not asked twice.
 */
const ownConcreteFields: Record<string, string[]> = {
  "Concrete Pouring": ["Element ID", "Concrete grade / mix", "Delivery ticket / batch ref.", "Slump (mm)", "Cube sample ref."],
};

/** The `Technical Prompts` rows of the chosen Work discipline + Activity. */
export function activityTechnicalPrompts(values: SpecValues): TechnicalPrompt[] {
  const activity = one(values, "activity");
  const skip = ownConcreteFields[activity] ?? [];
  return (technicalPrompts[one(values, "discipline")]?.[activity] ?? []).filter((prompt) => !skip.includes(prompt.label));
}

/**
 * The technical fields the sheet marks "Yes", per Work discipline and Activity, as the server checks them
 * (supabase/migrations/202611270013_technical_prompts_required.sql). Calculated and file rows are not typed.
 */
export function technicalRequiredMap(): Record<string, Record<string, string[]>> {
  const out: Record<string, Record<string, string[]>> = {};
  for (const [discipline, activities] of Object.entries(technicalPrompts)) {
    for (const activity of Object.keys(activities)) {
      const required = activityTechnicalPrompts({ discipline, activity }).filter((prompt) => prompt.required === "yes" && prompt.control !== "calculated" && prompt.control !== "file").map((prompt) => prompt.label);
      if (required.length) (out[discipline] ??= {})[activity] = required;
    }
  }
  return out;
}

/** The labels of those rows: one stored answer each. */
export function activityPrompts(values: SpecValues): string[] {
  return activityTechnicalPrompts(values).map((prompt) => prompt.label);
}

/** The activities of one discipline, each with its Activity Detail Guide row. */
export function activitiesFor(disciplineName: string): SpecActivity[] {
  return catalogue.activities[disciplineName] ?? [];
}

export function activityGuide(disciplineName: string, activityName: string): SpecActivity | undefined {
  return activitiesFor(disciplineName).find((activity) => activity.value === activityName);
}

/** The options a field offers given the other values of the form and the project's lists. */
export function fieldOptions(field: SpecField, values: SpecValues, config?: SpecConfiguration | null): SpecOption[] {
  if (field.listKey) return projectList(field.listKey, config);
  if (field.kind === "dependent") return field.groups?.[field.parent === "__all" ? "all" : one(values, field.parent ?? "")] ?? [];
  if (field.kind === "activity") return activitiesFor(one(values, field.parent ?? ""));
  if (field.kind === "completion") {
    const guide = activityGuide(one(values, "discipline"), one(values, "activity"));
    return ((field.guide === "ongoing" ? guide?.ongoingOptions : guide?.completionOptions) ?? []).map((value) => ({ value, description: "" }));
  }
  if (field.kind === "rating") return riskRatings(config).map((value) => ({ value, description: "" }));
  return (field.options ?? []).map((value) => ({ value, description: "" }));
}

/** The controlled ratings: the project's approved list, else the workbook's priority scale. */
export function riskRatings(config?: SpecConfiguration | null) {
  const ratings = config?.risk_matrix?.ratings?.filter((item) => item.trim()) ?? [];
  return ratings.length ? ratings : catalogue.priorities;
}

/** The rating of the project's approved matrix, or "" when no matrix is configured. */
/** Excel v5.0 Risk & Severity Scales rows 5-15: the score of each likelihood and severity. */
const likelihoodScores: Record<string, number> = { Rare: 1, Unlikely: 2, Possible: 3, Likely: 4, "Almost Certain": 5 };
const severityScores: Record<string, number> = { Insignificant: 1, Minor: 2, Moderate: 3, Major: 4, Catastrophic: 5 };

/** HSE field 13: Likelihood × Severity (1-25); 0 until both are chosen. */
export function riskScore(values: SpecValues) {
  return (likelihoodScores[one(values, "risk_likelihood")] ?? 0) * (severityScores[one(values, "risk_severity")] ?? 0);
}

/**
 * HSE field 13 "System-calculated (read-only)" (Risk & Severity Scales rows 16-20): Low 1-4, Medium 5-9, High 10-16,
 * Critical 20-25. A project that approved its own matrix uses that one instead.
 */
export function matrixRating(values: SpecValues, config?: SpecConfiguration | null) {
  if (config?.risk_matrix?.enabled) {
    const cell = config.risk_matrix.cells?.[`${one(values, "risk_likelihood")}|${one(values, "risk_severity")}`];
    if (cell) return cell;
  }
  const score = riskScore(values);
  if (!score) return "";
  return score <= 4 ? "Low" : score <= 9 ? "Medium" : score <= 16 ? "High" : "Critical";
}

const hasParent = (field: SpecField) => field.parent && field.parent !== "__all";

// Mockups 09, 10, 13: a dependent dropdown stands in the form before its parent is chosen ("Filtered by …", disabled);
// the work-item buttons of an activity appear once the activity is chosen.
export const isVisible = (field: SpecField, values: SpecValues) => (field.visible ? field.visible(values) : true)
  && (field.kind !== "completion" ? true : !hasParent(field) || fieldOptions(field, values).length > 0 || has(values, field.parent!));

export const isRequired = (field: SpecField, values: SpecValues) => !field.auto && !field.derived && (typeof field.required === "function" ? field.required(values) : Boolean(field.required));

export const otherKey = (field: SpecField) => `${field.key}_other`;
export const refKey = (field: SpecField | string) => `${typeof field === "string" ? field : field.key}_ref`;
export const refsKey = (field: SpecField | string) => `${typeof field === "string" ? field : field.key}_refs`;

export function needsOtherExplanation(field: SpecField, values: SpecValues) {
  return Boolean(field.otherExplanation) && val(values, field.key).some(isOtherOption);
}

/** The rows a rows field shows: one per chosen value of its source field, else the stored rows. */
export function rowsFor(field: SpecField, values: SpecValues): SpecRow[] {
  const stored = specRows(values, field.key);
  if (!field.rowsFrom) return stored;
  if (field.rowsFrom === promptSource) {
    // The current activity's prompts first; an answer to a prompt the guide no longer lists is kept.
    const prompts = activityPrompts(values);
    return [
      ...prompts.map((prompt) => ({ ...(stored.find((row) => row.step === prompt) ?? {}), step: prompt })),
      ...stored.filter((row) => row.step && !prompts.includes(row.step) && rowFilled(row)),
    ];
  }
  return val(values, field.rowsFrom)
    .filter((item) => !/^not applicable/i.test(item))
    .map((item) => ({ ...(stored.find((row) => row.step === item) ?? {}), step: item }));
}

/**
 * Older records stored a few fields differently: an agreement kept its actions as rows (the
 * sheet asks one Action owner and one Due date, rows 11 and 12) or its due date as
 * `action_due`; the incident's corrective actions ("action — owner — date" per line) become rows.
 */
export function upgradeSpecValues(form: SpecFormKey, values: SpecValues): SpecValues {
  const next: SpecValues = { ...values };
  if (form === "delivery" && !one(next, "material_category")) {
    const legacyCategory = one(next, "material_group");
    // Records made on the v2 workbook kept the category in material_group (the group was "Material Group").
    const group = Object.entries(catalogue.materialCategories).find(([, options]) => options.some((option) => option.value === legacyCategory));
    if (!group && legacyCategory && ["Delivery Status", "Material Group", "Delivery Discrepancy"].includes(legacyCategory)) {
      delete next.material_group;
    }
    if (group && group[0] !== legacyCategory) {
      next.material_group = group[0];
      next.material_category = legacyCategory;
      if (next.material_group_other) next.material_category_other = next.material_group_other;
      delete next.material_group_other;
    }
  }
  if (form === "agreement") {
    const first = specRows(next, "actions")[0];
    if (first && !one(next, "action_owner")) {
      next.action_owner = first.owner ?? "";
      if (first.owner_ref) next.action_owner_ref = first.owner_ref;
    }
    const due = first?.due || one(next, "action_due");
    if (!one(next, "due_date") && due) next.due_date = due;
    delete next.actions;
    delete next.action_due;
  }
  if (form === "hse_incident" && typeof next.corrective_actions === "string") {
    next.corrective_actions = next.corrective_actions.split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const [action, owner = "", due = ""] = line.split(/\s+[—-]\s+/);
      return { action, owner, due: /^\d{4}-\d{2}-\d{2}$/.test(due.trim()) ? due.trim() : "" };
    });
  }
  return next;
}

/**
 * Changing a parent clears every dependent value that no longer belongs to it: a category of
 * another type, an activity of another discipline, completion items and activity prompts.
 */
export function setSpecValue(form: SpecFormKey, rawValues: SpecValues, key: string, value: SpecValue, findingDeadlines?: Record<string, number>): SpecValues {
  const values = withInitial(form, rawValues);
  const next: SpecValues = { ...values, [key]: value };
  const fields = specForms[form];
  let changed = true;
  while (changed) {
    changed = false;
    for (const field of fields) {
      if (!hasParent(field) && field.kind !== "completion") continue;
      const current = val(next, field.key);
      if (!current.length) continue;
      const allowed = new Set(fieldOptions(field, next).map((option) => option.value));
      const kept = current.filter((item) => allowed.has(item));
      if (kept.length !== current.length) {
        next[field.key] = field.kind === "completion" || field.kind === "multi" ? kept : "";
        if (!kept.length) delete next[otherKey(field)];
        changed = true;
      }
    }
  }
  // An activity that changes takes its activity-specific answers with it.
  if (key === "activity" || key === "discipline") {
    for (const field of fields) {
      if (field.visible && !field.visible(next) && field.key !== key) delete next[field.key];
      // Answers belong to the prompts of the activity they were given for (F07).
      if (field.rowsFrom === promptSource) delete next[field.key];
    }
  }
  applyDerivedDefaults(form, values, next, key, findingDeadlines);
  // "Not applicable" is never combined with another selection.
  for (const field of fields) {
    if (field.kind !== "multi") continue;
    const current = val(next, field.key);
    const exclusive = current.find((item) => /^not applicable/i.test(item));
    if (exclusive && current.length > 1) next[field.key] = key === field.key && val(values, field.key).includes(exclusive) ? current.filter((item) => item !== exclusive) : [exclusive];
  }
  return next;
}

/**
 * v5.0 auto-fill: what the system knows is never typed. Issue category fixes the discipline when the
 * workbook gives it one (Issue field 9); priority sets the target date (field 15: Low +14 days,
 * Medium +7, High +3, Critical +1, unless the project set its own days) and an HSE risk rating sets the due date (Risk & Severity Scales).
 * A date the user changed is kept: it is only replaced while it is empty or still the earlier default.
 */
export const issueCategoryDisciplines: Record<string, string> = {
  "Concrete Works": "Concrete & Reinforced Concrete",
  "Reinforcement Works": "Concrete & Reinforced Concrete",
  "Welding & Fabrication": "Structural Steel & Metal Works",
  "Masonry Works": "Masonry & Wall Construction",
  "Waterproofing": "Waterproofing & Roofing",
  "Painting & Finishing": "Architectural & Interior Finishes",
};

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

function applyDerivedDefaults(form: SpecFormKey, before: SpecValues, next: SpecValues, changedKey: string, findingDeadlines?: Record<string, number>) {
  if (form === "delivery" && (changedKey === "ordered_quantity" || changedKey === "delivered_quantity")) {
    // Materials Delivery row 13: the status follows ordered vs delivered quantity while nobody chose another one.
    const suggest = (values: SpecValues) => {
      const ordered = Number(one(values, "ordered_quantity"));
      const deliveredText = one(values, "delivered_quantity");
      if (!deliveredText || !Number.isFinite(Number(deliveredText))) return "";
      const delivered = Number(deliveredText);
      if (delivered === 0) return "Not Delivered";
      if (!Number.isFinite(ordered) || !one(values, "ordered_quantity")) return "";
      return delivered < ordered ? "Partial Delivery" : delivered > ordered ? "Received with Discrepancy" : "Arrived On Time";
    };
    const previous = suggest(before);
    const current = one(next, "delivery_status");
    const suggested = suggest(next);
    if (suggested && (!current || current === previous || current === "Scheduled")) next.delivery_status = suggested;
  }
  if (form === "works_ongoing" && changedKey === "progress_status" && one(next, "progress_status") === "On Hold") next.work_blocked = "yes";
  if (form === "issue") {
    if (changedKey === "issue_category" || changedKey === "issue_type") {
      const fixed = issueCategoryDisciplines[one(next, "issue_category")];
      if (fixed) next.discipline = fixed;
      else if (changedKey === "issue_category" && Object.values(issueCategoryDisciplines).includes(one(before, "discipline"))) next.discipline = "";
    }
    if (changedKey === "priority") {
      const from = one(next, "identified_at").slice(0, 10) || today();
      const previous = targetDateFromPriority(one(before, "priority"), from, findingDeadlines);
      const current = one(next, "target_date");
      if (!current || current === previous) next.target_date = targetDateFromPriority(one(next, "priority"), from, findingDeadlines);
    }
  }
  if (form === "hse_incident" && (changedKey === "injury_classification" || changedKey === "property_damage" || changedKey === "environmental_impact")) {
    const previous = incidentSeveritySuggestion(before);
    const current = one(next, "incident_severity");
    const suggested = incidentSeveritySuggestion(next);
    if (suggested && (!current || current === previous)) next.incident_severity = suggested;
  }
  if (form === "hse_incident" && (changedKey === "incident_severity" || changedKey === "injury_classification" || changedKey === "property_damage" || changedKey === "environmental_impact")) {
    const level = (values: SpecValues) => Number(/Level (\d)/.exec(one(values, "incident_severity"))?.[1] ?? 0);
    if (level(next) >= 3 && !one(next, "investigation_required")) next.investigation_required = "Yes";
  }
  if (form === "technical_instruction" && changedKey === "issued_to") {
    const owner = one(next, "action_owner");
    if (!owner || owner === one(before, "issued_to")) {
      next.action_owner = one(next, "issued_to");
      next.action_owner_ref = one(next, "issued_to_ref");
    }
  }
  if (form === "hse" && changedKey === "person_involved") {
    // The action owner starts as the person / contractor involved while nobody else was chosen.
    const owner = one(next, "action_owner");
    if (!owner || owner === one(before, "person_involved")) {
      next.action_owner = one(next, "person_involved");
      next.action_owner_ref = one(next, "person_involved_ref");
    }
  }
  if (form === "hse" && (changedKey === "risk_likelihood" || changedKey === "risk_severity" || changedKey === "risk_rating")) {
    // Field 13 is calculated: it is stored with the record so the due date, lists and reports read it.
    const calculated = matrixRating(next);
    if (calculated) next.risk_rating = calculated;
    const rating = one(next, "risk_rating");
    const from = one(next, "observed_at").slice(0, 10) || today();
    const previous = dueDateFromRiskRating(one(before, "risk_rating"), from);
    const current = one(next, "due_date");
    if (rating && (!current || current === previous)) next.due_date = dueDateFromRiskRating(rating, from);
  }
}

/**
 * HSE Incident row 21 (v5.0): "No injury or First aid -> 1, Medical treatment or Restricted work -> 2, Lost time -> 3,
 * Fatality -> 5, Major damage or Total loss -> 4". The highest level that applies is suggested. The sheet names no
 * level for an environmental impact, so none is suggested from it.
 */
export function incidentSeveritySuggestion(values: SpecValues): string {
  const injury: Record<string, number> = { "No Injury": 1, "First Aid": 1, "Medical Treatment": 2, "Restricted Work": 2, "Lost Time": 3, Fatality: 5 };
  const damage: Record<string, number> = { Major: 4, "Total Loss": 4 };
  const level = Math.max(injury[one(values, "injury_classification")] ?? 0, damage[one(values, "property_damage")] ?? 0);
  return level ? catalogue.incidentSeverities[level - 1] : "";
}

/** The values with the starting value of every field that was never touched. */
export function withInitial(form: SpecFormKey, values: SpecValues): SpecValues {
  const next: SpecValues = upgradeSpecValues(form, values);
  for (const field of specForms[form]) if (field.initial && next[field.key] === undefined) next[field.key] = field.initial;
  return next;
}

// row_id and action_id are identities (F08), not answers: a row holding only those is empty.
const rowFilled = (row: SpecRow) => Object.entries(row).some(([key, value]) => key !== "step" && key !== "action_id" && key !== "row_id" && !key.endsWith("_ref") && String(value ?? "").trim() !== "");

/** The labels of every visible required field that is still empty, in form order. */
/** Planned, target and deadline dates may lie in the future; every other date or time records something that happened. */
const futureDateKeys = /^(due|due_date|target_date|planned_delivery_at|revised_delivery_date|response_required_by|target_recovery_date|reinspection_date)$/;
export const isEventDateField = (field: SpecField) => (field.kind === "date" || field.kind === "datetime") && !field.derived && !field.auto && !futureDateKeys.test(field.key);

/**
 * The record's own date (Excel v5.0 column I: "AUTO BAR (top of form) – tap to correct"; mockups 01-15): shown and
 * corrected in the auto bar, not repeated as a field in the form. The Delay Report's auto-bar date is the moment it is
 * written; its "Delay start" stays a field.
 */
export const autoBarDateKey: Partial<Record<SpecFormKey, string>> = {
  works_ongoing: "report_date", works_completed: "completion_date", issue: "identified_at", ncr: "raised_at", hse: "observed_at",
  delivery: "delivery_at", technical_instruction: "instruction_date", change_order: "request_date",
  lessons_learned: "recorded_on", agreement: "agreement_at",
};

/** The project-local moment as YYYY-MM-DDTHH:mm, to compare with what a date or date-time box holds. */
export function projectNowLocal(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Paramaribo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now).replace(" ", "T");
}

export function specMissing(form: SpecFormKey, rawValues: SpecValues, language: "en" | "nl" = "en", skip: readonly string[] = []): string[] {
  const values = withInitial(form, rawValues);
  const missing: string[] = [];
  for (const field of specForms[form]) {
    if (skip.includes(field.key) || !isVisible(field, values)) continue;
    const label = field.label[language];
    if (field.kind === "rows") {
      const rows = rowsFor(field, values);
      const filled = field.rowsFrom ? rows : rows.filter(rowFilled);
      if (isRequired(field, values) && !filled.length) missing.push(label);
      // A technical field the sheet marks "Yes" is required; a calculated one follows from the others.
      if (field.rowsFrom === promptSource) {
        const answers = new Map(rows.map((row) => [row.step, String(row.answer ?? "").trim()]));
        for (const prompt of activityTechnicalPrompts(values)) {
          if (prompt.required === "yes" && prompt.control !== "calculated" && prompt.control !== "file" && !answers.get(prompt.label)) missing.push(prompt.label);
        }
        continue;
      }
      filled.forEach((row, index) => {
        for (const column of field.columns ?? []) {
          if (column.required && !String(row[column.key] ?? "").trim()) missing.push(`${label} ${field.rowsFrom ? `· ${row.step}` : index + 1} · ${column.label[language]}`);
        }
      });
      continue;
    }
    const entered = val(values, field.key).filter((item) => String(item).trim() !== "");
    if (isRequired(field, values) && !entered.length) missing.push(label);
    if (needsOtherExplanation(field, values) && !one(values, otherKey(field)).trim()) missing.push(`${label} · ${language === "nl" ? "toelichting bij Overig" : "explanation for Other"}`);
    if (isEventDateField(field) && entered.length && eventDateInFuture(String(entered[0]), projectNowLocal())) missing.push(`${label} · ${language === "nl" ? "datum ligt in de toekomst" : "date is in the future"}`);
    if (field.kind === "number" && entered.length) {
      const number = Number(entered[0]);
      if (!Number.isFinite(number) || (field.min !== undefined && number < field.min) || (field.max !== undefined && number > field.max)) missing.push(`${label} · ${language === "nl" ? "ongeldige waarde" : "invalid value"}`);
    }
  }
  if (form === "works_ongoing") {
    const start = one(values, "start_time");
    const finish = one(values, "finish_time");
    if (start && finish && finish < start && one(values, "crosses_midnight") !== "yes") missing.push(language === "nl" ? "Eindtijd ligt voor begintijd (vink 'loopt over middernacht' aan)" : "Finish time is earlier than start time (tick 'crosses midnight')");
  }
  return missing;
}

const formatRow = (field: SpecField, row: SpecRow) => [row.step, ...(field.columns ?? []).map((column) => {
  const value = String(row[column.key] ?? "").trim();
  return column.kind === "datetime" && value ? value.replace("T", " ") : value;
})].filter(Boolean).join(" — ");

/** A form's own date-time box has no zone: it is site time already, so it is only written out. */
function localDateTime(value: string, language: "en" | "nl") {
  const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? new Date(`${value}:00Z`) : null;
  return date && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat(language === "nl" ? "nl-NL" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(date) : value;
}

/** Label/value pairs of the filled spec fields, for lists, the day overview and exports. */
export function specFacts(
  form: SpecFormKey,
  rawValues: SpecValues | null | undefined,
  language: "en" | "nl" = "en",
  options: { includeSensitive?: boolean; translate?: (value: string) => string } = {},
): Array<[string, string]> {
  if (!rawValues) return [];
  const values = upgradeSpecValues(form, rawValues);
  const show = options.translate ?? ((value: string) => value);
  const facts: Array<[string, string]> = [];
  for (const field of specForms[form]) {
    if (field.sensitive && !options.includeSensitive) continue;
    if (field.key.endsWith("_unit") && specForms[form].some((item) => `${item.key}_unit` === field.key)) continue;
    if (field.kind === "rows") {
      const rows = rowsFor(field, values).filter(rowFilled);
      if (rows.length) facts.push([field.label[language], rows.map((row) => formatRow(field, row)).join("; ")]);
      continue;
    }
    if (field.kind === "toggle") {
      if (one(values, field.key) === "yes") facts.push([field.label[language], language === "nl" ? "Ja" : "Yes"]);
      continue;
    }
    const entered = val(values, field.key).filter((item) => String(item).trim() !== "");
    if (!entered.length) continue;
    let text = entered.map((value) => (field.kind === "datetime" ? localDateTime(String(value), language) : show(value))).join(", ");
    const other = one(values, otherKey(field)).trim();
    if (other) text += ` (${other})`;
    if (field.kind === "number" && values[`${field.key}_unit`]) text += ` ${show(one(values, `${field.key}_unit`))}`;
    facts.push([field.label[language], text]);
  }
  return facts;
}

/** The linked records of a record's spec fields, for the tappable chips in the record viewer. */
export function specLinks(form: SpecFormKey, values: SpecValues | null | undefined, language: "en" | "nl" = "en") {
  if (!values) return [] as Array<{ label: string; number: string; ref: string }>;
  return specForms[form]
    .filter((field) => (field.kind === "record" || (field.kind === "document" && one(values, refKey(field)))) && one(values, field.key))
    .map((field) => ({ label: field.label[language], number: one(values, field.key), ref: one(values, refKey(field)) }));
}

/** The rows of a record that become linked action records. */
export function specFollowUps(form: SpecFormKey, values: SpecValues) {
  return specForms[form]
    .filter((field) => field.followUp && isVisible(field, values))
    .flatMap((field) => specRows(values, field.key).map((row, index) => ({ field: field.key, index, row })))
    .filter(({ row }) => row.action?.trim() && !row.action_id);
}

/** Keeps only the keys a form defines (and their "Other" explanations and references) before it is stored. */
export function cleanSpecValues(form: SpecFormKey, rawValues: SpecValues, config?: SpecConfiguration | null): Record<string, SpecValue> {
  const values = withInitial(form, rawValues);
  const out: Record<string, SpecValue> = {};
  for (const field of specForms[form]) {
    if (!isVisible(field, values)) continue;
    if (field.kind === "rows") {
      const rows = rowsFor(field, values).filter((row) => (field.rowsFrom && field.rowsFrom !== promptSource) || rowFilled(row))
        .map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, String(value ?? "").trim()]).filter(([, value]) => value !== "")));
      if (rows.length) out[field.key] = rows;
      continue;
    }
    if (field.kind === "rating") {
      const computed = matrixRating(values, config);
      const value = computed || one(values, field.key).trim();
      if (value) out[field.key] = value;
      if (computed) out.risk_rating_basis = "matrix";
      continue;
    }
    const value = values[field.key];
    if (Array.isArray(value) ? value.length : typeof value === "string" && value.trim() !== "") out[field.key] = Array.isArray(value) ? value.filter(isString) : String(value).trim();
    else continue;
    const other = one(values, otherKey(field)).trim();
    if (other && needsOtherExplanation(field, values)) out[otherKey(field)] = other;
    if (one(values, refKey(field))) out[refKey(field)] = one(values, refKey(field));
    if (Array.isArray(values[refsKey(field)])) out[refsKey(field)] = val(values, refsKey(field));
    if (field.auto) {
      const by = `${field.key}_user_id`;
      if (one(values, by)) out[by] = one(values, by);
    }
  }
  // Who decided is recorded by the database; it is carried along so an edit keeps it.
  for (const key of ["closure_note", "verification_result", "verified_by", "verified_on", "approved_amount", "approved_days", "approved_by_user_id", "reviewed_by_user_id", "verified_by_user_id", "inspected_by_user_id", "accepted_by_user_id", "corrective_action_reopened", "reviewed_on", "inspected_on", "accepted_on"]) {
    if (one(values, key) && !(key in out)) out[key] = one(values, key);
  }
  // F05: a photo's record of its original file is written once at upload and kept on every edit.
  const original = values._original;
  if (original && typeof original === "object" && !Array.isArray(original)) out._original = original as unknown as SpecValue;
  if (config?.lists_version) out.lists_version = String(config.lists_version);
  // F03: written by the current form, so the server also checks the always-required fields on save
  // (older offline payloads without it are checked at their formal submission instead).
  if (sheetLayouts[form]) out._rules = specRulesVersion;
  return out;
}

/** Workflow profile of the Sign-off Workflow sheet per form. */
export const workflowProfiles: Record<SpecFormKey, string> = {
  works_ongoing: "WO-DAILY",
  works_completed: "WC-COMPLETION",
  workforce: "WF-ATTENDANCE",
  delay_report: "PDR-REVIEW",
  issue: "ISSUE-CLOSEOUT",
  hse: "HSE-OBSERVATION",
  delivery: "MAT-RECEIPT",
  inspection: "INSPECTION-WITNESS",
  technical_instruction: "TECH-INSTRUCTION",
  change_order: "CHANGE-APPROVAL",
  ncr: "NCR-CORRECTIVE",
  agreement: "AGREEMENT-ACK",
  lessons_learned: "LESSON-REVIEW",
  hse_incident: "HSE-INCIDENT",
  photo: "",
};

/** Whether a user may choose this field's reviewer-only values (the database checks the same). */
export function canChooseDecision(field: SpecField, option: string, canDecide: boolean) {
  if (!field.decision || canDecide) return true;
  return field.decision === "any" ? false : !field.decision.includes(option);
}

/** Keys of a form's sensitive fields, with their Other explanations and references. */
export function sensitiveKeys(form: SpecFormKey) {
  return specForms[form].filter((field) => field.sensitive).flatMap((field) => [field.key, otherKey(field), refKey(field), refsKey(field)]);
}

/**
 * Mockups v6 (tablet landscape, one continuous page): the order of the rows, the numbered cards (title and hint) and the
 * columns of each sheet form. The fields are the Excel's; the mockups decide where they stand (the Excel decides what
 * they are). A row not named in `order` stays at the end. `cards` lists the first row of each card with its title and
 * hint; `spans` is the width of a row out of 12 (a row that is not listed takes 12 for a long control, 6 for a short one).
 */
function arrange(form: SpecFormKey, order: string[], cards: Array<[string, string, string, string?, string?]>, spans: Record<string, number>) {
  const layout = sheetLayouts[form];
  if (!layout) return;
  const byName = new Map(layout.map((item) => [sheetItemName(item), item]));
  const placed = order.map((name) => byName.get(name)).filter((item): item is SheetItem => Boolean(item));
  const rest = layout.filter((item) => !order.includes(sheetItemName(item)));
  sheetLayouts[form] = [...placed, ...rest];
  sheetSections[form] = cards.map(([from, en, nl, hintEn, hintNl]) => ({ from, title: w(en, nl), hint: hintEn ? w(hintEn, hintNl ?? hintEn) : undefined }));
  sheetSpans[form] = spans;
}

const locationHint: [string, string] = ["Pick the drawing and tap the spot", "Kies de tekening en tik de plek aan"];
/** The Location card of a form that has no drawing (building and coordinates only). */
const placeHint: [string, string] = ["Where is it?", "Waar is het?"];
const signOff: [string, string] = ["Sign-off / review workflow", "Ondertekening / beoordelingsproces"];

arrange("works_ongoing",
  ["drawing_location", "location", "exact_location", "shift", "weather", "rain", "discipline", "activity", "work_items", "work_item", "crew", "report_date", "progress_status", "progress_percent", "quantity", "quantity_unit", "times", "details", "inspection_reference", "blocker", "photos", "remarks", "workflow_status"],
  [["drawing_location", "Location", "Locatie", ...locationHint], ["shift", "Work", "Werk", "What is being done and by whom?", "Wat gebeurt er en door wie?"], ["progress_status", "Progress", "Voortgang", "How far along is it today?", "Hoe ver is het vandaag?"], ["details", "Technical details", "Technische details", "Only shown for the selected activity", "Alleen getoond bij de gekozen activiteit"], ["blocker", "Blockers & evidence", "Belemmeringen en bewijs"], ["workflow_status", ...signOff]],
  { drawing_location: 7, location: 5, exact_location: 5, report_date: 4, shift: 5, weather: 7, rain: 6, discipline: 6, activity: 6, work_items: 12, work_item: 12, crew: 6, progress_status: 6, progress_percent: 6, quantity: 3, quantity_unit: 3, times: 6, details: 12, inspection_reference: 12, blocker: 12, photos: 6, remarks: 6, workflow_status: 12 });

arrange("works_completed",
  ["based_on", "completion_date", "discipline", "activity", "completed_items", "details", "quantity", "quantity_unit", "crew", "drawing_location", "location", "exact_location", "inspection", "reference", "outstanding", "photos", "remarks", "workflow_status"],
  [["based_on", "Work", "Werk", "What was completed and by whom?", "Wat is afgerond en door wie?"], ["drawing_location", "Location", "Locatie", ...locationHint], ["inspection", "Inspection", "Keuring", "Physical completion and quality acceptance are kept separate", "Fysieke oplevering en kwaliteitsacceptatie blijven gescheiden"], ["photos", "Evidence", "Bewijs"], ["workflow_status", ...signOff]],
  { based_on: 12, completion_date: 4, discipline: 6, secondary_discipline: 6, activity: 6, completed_items: 12, details: 12, quantity: 4, quantity_unit: 4, crew: 4, drawing_location: 7, location: 5, exact_location: 5, inspection: 12, reference: 6, outstanding: 6, photos: 6, remarks: 6, workflow_status: 12 });

arrange("issue",
  ["issue_type", "issue_category", "discipline", "description", "identified_at", "location", "exact_location", "priority", "impact_types", "immediate_action", "responsible", "target_date", "related_record", "corrective_action", "attachments", "workflow_status"],
  [["issue_type", "Issue", "Issue", "What is the problem?", "Wat is het probleem?"], ["location", "Location", "Locatie", ...placeHint], ["priority", "Priority, impact & follow-up", "Prioriteit, impact en opvolging"], ["workflow_status", ...signOff]],
  { issue_type: 12, issue_category: 6, discipline: 6, description: 12, identified_at: 4, location: 12, exact_location: 12, priority: 6, impact_types: 6, immediate_action: 12, responsible: 6, target_date: 3, related_record: 3, corrective_action: 6, attachments: 6, workflow_status: 12 });

arrange("delivery",
  ["purchase_order", "supplier", "delivery_note_number", "delivery_at", "material_group", "material_category", "material_specification", "batch_number", "certificate", "concrete_ticket", "ordered_quantity", "delivered_quantity", "unit", "delivery_status", "arrival_condition", "inspection", "storage_location", "discrepancy", "photos", "received_by"],
  [["purchase_order", "Delivery", "Levering", "Who delivered what?", "Wie leverde wat?"], ["ordered_quantity", "Quantity", "Hoeveelheid", "Ordered vs delivered", "Besteld en geleverd"], ["arrival_condition", "Inspection on arrival", "Keuring bij aankomst"], ["received_by", ...signOff]],
  { purchase_order: 4, supplier: 4, delivery_note_number: 4, delivery_at: 4, material_group: 4, material_category: 4, material_specification: 12, batch_number: 6, certificate: 6, concrete_ticket: 12, ordered_quantity: 4, delivered_quantity: 4, unit: 4, delivery_status: 12, arrival_condition: 12, inspection: 12, storage_location: 6, discrepancy: 12, photos: 12, received_by: 12 });

arrange("delay_report",
  ["delay_start_at", "activity", "location", "exact_location", "delay_cause_type", "delay_cause_category", "responsible_party", "detailed_cause", "duration", "duration_unit", "critical_path", "milestone_impact", "recovery_action", "action_owner", "target_recovery_date", "photos", "status"],
  [["delay_start_at", "Delay", "Vertraging", "What is delayed and since when?", "Wat is vertraagd en sinds wanneer?"], ["location", "Location", "Locatie", ...placeHint], ["delay_cause_type", "Cause", "Oorzaak", "Why is it delayed?", "Waarom is het vertraagd?"], ["duration", "Impact", "Impact", "How big is the delay?", "Hoe groot is de vertraging?"], ["recovery_action", "Recovery", "Herstel", "What will be done?", "Wat gaat er gebeuren?"], ["status", ...signOff]],
  { delay_start_at: 4, activity: 8, location: 12, exact_location: 12, delay_cause_type: 12, delay_cause_category: 6, responsible_party: 6, detailed_cause: 12, duration: 4, duration_unit: 8, critical_path: 12, milestone_impact: 12, recovery_action: 6, action_owner: 3, target_recovery_date: 3, photos: 12, status: 12 });

arrange("hse",
  ["hse_type", "hse_category", "person_involved", "description", "observed_at", "location", "exact_location", "potential_consequences", "risk_likelihood", "risk_severity", "risk_rating", "immediate_action", "corrective_action", "action_owner", "due_date", "photos", "related_record", "status"],
  [["hse_type", "Observation", "Waarneming", "What did you see?", "Wat zag je?"], ["location", "Location", "Locatie", ...placeHint], ["potential_consequences", "Risk", "Risico", "Rating is calculated automatically", "De score wordt automatisch berekend"], ["corrective_action", "Action", "Actie", "Who fixes it and when?", "Wie lost het op en wanneer?"], ["status", ...signOff]],
  { hse_type: 12, hse_category: 6, person_involved: 6, description: 12, observed_at: 4, location: 12, exact_location: 12, potential_consequences: 12, risk_likelihood: 6, risk_severity: 6, risk_rating: 6, immediate_action: 6, corrective_action: 6, action_owner: 3, due_date: 3, photos: 6, related_record: 6, status: 12 });

arrange("ncr",
  ["ncr_type", "ncr_category", "description", "discipline", "requirement_reference", "raised_at", "location", "exact_location", "detected_during", "related_inspection", "severity", "containment", "disposition", "corrective_action", "action_owner", "target_date", "root_cause_category", "root_cause_analysis", "attachments", "workflow_status"],
  [["ncr_type", "Non-conformance", "Afwijking", "What does not conform?", "Wat voldoet niet?"], ["location", "Location", "Locatie", ...placeHint], ["detected_during", "Detection & severity", "Constatering en ernst"], ["corrective_action", "Corrective action", "Corrigerende actie"], ["workflow_status", ...signOff]],
  { ncr_type: 6, ncr_category: 6, description: 12, discipline: 6, requirement_reference: 6, raised_at: 4, location: 12, exact_location: 12, detected_during: 12, related_inspection: 6, severity: 6, containment: 12, disposition: 12, corrective_action: 6, action_owner: 3, target_date: 3, root_cause_category: 12, root_cause_analysis: 6, attachments: 6, workflow_status: 12 });

arrange("technical_instruction",
  ["instruction_type", "discipline", "instruction_category", "reason", "description", "instruction_date", "location", "exact_location", "drawing_reference", "related_record", "attachments", "issued_to", "action_owner", "response_required_by", "workflow_status", "acknowledged_by", "closed_verified_by"],
  [["instruction_type", "Instruction", "Instructie", "What kind of instruction?", "Wat voor instructie?"], ["location", "Location", "Locatie", ...placeHint], ["drawing_reference", "Reference", "Verwijzing"], ["issued_to", "Recipient", "Ontvanger", "Who must act?", "Wie moet handelen?"], ["workflow_status", ...signOff]],
  { instruction_type: 6, discipline: 6, instruction_category: 6, reason: 12, description: 12, instruction_date: 4, location: 12, exact_location: 12, drawing_reference: 6, related_record: 6, attachments: 12, issued_to: 4, action_owner: 4, response_required_by: 4, workflow_status: 12, acknowledged_by: 12, closed_verified_by: 12 });

arrange("change_order",
  ["change_type", "change_category", "description", "change_reason", "originator", "request_date", "location", "exact_location", "quantity", "cost", "time", "drawing_reference", "assessment", "instruction_to_proceed", "related_record", "attachments", "approvers"],
  [["change_type", "Change", "Wijziging", "What changes?", "Wat verandert er?"], ["location", "Location", "Locatie", ...placeHint], ["quantity", "Impact", "Impact", "Cost and time", "Kosten en tijd"], ["instruction_to_proceed", "Approval", "Goedkeuring"], ["approvers", ...signOff]],
  { change_type: 6, change_category: 6, description: 12, change_reason: 6, originator: 6, request_date: 4, location: 12, exact_location: 12, quantity: 12, cost: 6, time: 6, drawing_reference: 6, assessment: 6, instruction_to_proceed: 6, related_record: 6, attachments: 12, approvers: 12 });

arrange("hse_incident",
  ["incident_at", "incident_type", "incident_category", "description", "location", "exact_location", "people_involved", "witnesses", "injury_classification", "injury_nature", "body_part", "environmental_impact", "damage", "immediate_response", "incident_severity", "investigation_required", "notified", "investigation_findings", "corrective_actions", "photos", "related_observation", "status", "reviewer"],
  [["incident_at", "Incident", "Incident", "What happened and when?", "Wat gebeurde er en wanneer?"], ["location", "Location", "Locatie", ...placeHint], ["people_involved", "People & damage", "Personen en schade", "Fields appear only when relevant", "Velden verschijnen alleen als ze relevant zijn"], ["immediate_response", "Response & investigation", "Reactie en onderzoek"], ["corrective_actions", "Actions & evidence", "Acties en bewijs"], ["status", ...signOff]],
  { incident_type: 12, incident_category: 6, description: 12, incident_at: 4, location: 12, exact_location: 12, people_involved: 6, witnesses: 6, injury_classification: 12, injury_nature: 12, body_part: 12, environmental_impact: 12, damage: 12, immediate_response: 12, incident_severity: 6, investigation_required: 6, notified: 6, investigation_findings: 12, corrective_actions: 12, photos: 6, related_observation: 6, status: 12, reviewer: 12 });

arrange("lessons_learned",
  ["project_phase", "lesson_category", "recorded_on", "situation", "what_happened", "impact", "root_cause", "lesson_learned", "recommendation", "applicability", "discipline", "action_owner", "photos", "review_status", "reviewed"],
  [["project_phase", "Classification", "Indeling"], ["situation", "What happened", "Wat gebeurde er"], ["lesson_learned", "Lesson", "Les", "What do we do next time?", "Wat doen we de volgende keer?"], ["review_status", ...signOff]],
  { project_phase: 6, lesson_category: 6, recorded_on: 4, situation: 6, what_happened: 6, impact: 12, root_cause: 12, lesson_learned: 6, recommendation: 6, applicability: 12, discipline: 4, action_owner: 4, photos: 4, review_status: 12, reviewed: 12 });

arrange("agreement",
  ["agreement_at", "source", "agreed_by", "agreement_type", "agreement_category", "description", "action_required", "action_owner", "due_date", "related", "related_record", "photos", "workflow_status"],
  [["agreement_at", "Source", "Bron", "Where was it agreed?", "Waar is het afgesproken?"], ["agreement_type", "Agreement", "Afspraak", "What was agreed?", "Wat is afgesproken?"], ["action_required", "Follow-up", "Opvolging"], ["workflow_status", ...signOff]],
  { agreement_at: 4, source: 12, agreed_by: 12, agreement_type: 6, agreement_category: 6, description: 12, action_required: 12, action_owner: 6, due_date: 6, related: 6, related_record: 6, photos: 12, workflow_status: 12 });

/** The line under "Sign-off / review workflow" (mockups v6): who does what, in order, and the workflow's name. */
export type WorkflowStep = { role: "Supervision" | "Contractor" | "Project Manager" | "Supplier" | "Client"; en: string; nl: string };
export const sheetWorkflow: Partial<Record<SpecFormKey, { code: string; steps: WorkflowStep[] }>> = {
  works_ongoing: { code: "WO-DAILY-SUPERVISION", steps: [{ role: "Supervision", en: "fills in, signs & submits (final)", nl: "vult in, tekent en dient in (definitief)" }] },
  works_completed: { code: "WC-COMPLETION-SUPERVISION", steps: [{ role: "Supervision", en: "records & submits (final) → quality via linked Inspection", nl: "legt vast en dient in (definitief) → kwaliteit via gekoppelde keuring" }] },
  issue: { code: "ISSUE-CLOSEOUT-SUPERVISION", steps: [{ role: "Supervision", en: "fills in & submits", nl: "vult in en dient in" }, { role: "Contractor", en: "reacts", nl: "reageert" }, { role: "Supervision", en: "verifies & closes", nl: "verifieert en sluit" }] },
  delivery: { code: "MAT-RECEIPT-SUPERVISION", steps: [{ role: "Supervision", en: "records receipt & result (final)", nl: "legt ontvangst en resultaat vast (definitief)" }, { role: "Supplier", en: "signs (optional)", nl: "tekent (optioneel)" }] },
  delay_report: { code: "PDR-REVIEW-SUPERVISION", steps: [{ role: "Supervision", en: "fills in & submits", nl: "vult in en dient in" }, { role: "Contractor", en: "reacts", nl: "reageert" }, { role: "Supervision", en: "reviews cause & impact · closes", nl: "beoordeelt oorzaak en impact · sluit" }] },
  hse: { code: "HSE-OBSERVATION-SUPERVISION", steps: [{ role: "Supervision", en: "fills in & submits", nl: "vult in en dient in" }, { role: "Contractor", en: "reacts", nl: "reageert" }, { role: "Supervision", en: "verifies & closes", nl: "verifieert en sluit" }] },
  ncr: { code: "NCR-CORRECTIVE-SUPERVISION", steps: [{ role: "Supervision", en: "raises NCR", nl: "meldt NCR" }, { role: "Contractor", en: "acknowledges · responds with action", nl: "bevestigt · reageert met actie" }, { role: "Supervision", en: "verifies & closes", nl: "verifieert en sluit" }] },
  technical_instruction: { code: "TECH-INSTRUCTION-SUPERVISION", steps: [{ role: "Supervision", en: "issues instruction", nl: "geeft instructie uit" }, { role: "Contractor", en: "acknowledges · responds", nl: "bevestigt · reageert" }, { role: "Supervision", en: "verifies & closes", nl: "verifieert en sluit" }] },
  change_order: { code: "CHANGE-APPROVAL-SUPERVISION", steps: [{ role: "Supervision", en: "prepares & submits", nl: "bereidt voor en dient in" }, { role: "Project Manager", en: "approves / rejects / returns → Instruction to proceed", nl: "keurt goed / af / retourneert → opdracht tot uitvoering" }] },
  hse_incident: { code: "HSE-INCIDENT-SUPERVISION", steps: [{ role: "Supervision", en: "registers incident", nl: "registreert incident" }, { role: "Contractor", en: "reacts · adds action evidence", nl: "reageert · voegt bewijs van acties toe" }, { role: "Supervision", en: "verifies & closes (HSE)", nl: "verifieert en sluit (HSE)" }] },
  lessons_learned: { code: "LESSON-REVIEW-SUPERVISION", steps: [{ role: "Supervision", en: "records & submits (final)", nl: "legt vast en dient in (definitief)" }] },
  agreement: { code: "AGREEMENT-ACK-SUPERVISION", steps: [{ role: "Supervision", en: "records agreement", nl: "legt afspraak vast" }, { role: "Contractor", en: "acknowledges · accepts action", nl: "bevestigt · accepteert actie" }, { role: "Supervision", en: "confirms record", nl: "bevestigt registratie" }] },
};
