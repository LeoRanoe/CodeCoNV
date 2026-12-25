import { isOnSiteWorkforce } from "../forms/workforce.mjs";
import { downloadBlob } from "@/lib/browser/download";
/* eslint-disable jsx-a11y/alt-text -- @react-pdf/renderer Image has no HTML alt prop. */
import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  pdf,
} from "@react-pdf/renderer";
import type { PeriodReportSnapshot } from "@/lib/supabase/operations";
import { periodDetailKeys, periodDetailsLine, periodHours, periodProjectHead, periodSignatureRoles, periodToken } from "@/lib/reports/period-report-text";
import { reportDelayCause, reportWeather, reportWind } from "@/lib/reports/report-vocabulary";
import type { ReportPhoto, ReportPhotoMode } from "@/lib/reports/report-photos";
import type { SignoffHistoryEntry } from "@/lib/forms/signoff";
import { SignoffHistoryPdf } from "@/lib/reports/signoff-history-pdf";

/** The day closeout's HSE answer in words: the stored value is a code such as near_miss. */
const closeoutHseEvents: Record<string, string> = { none: "geen", near_miss: "bijna-ongeval", incident: "incident", observation: "observatie", unsafe_act: "onveilige handeling", unsafe_condition: "onveilige situatie" };
function closeoutHseEvent(code: string) {
  return closeoutHseEvents[code] ?? code.replaceAll("_", " ");
}

export type PeriodReportSection = "management" | "workforce" | "work" | "quality" | "hse" | "actions" | "logistics" | "instructions" | "commercial" | "communications" | "requests" | "boq" | "visual" | "documents" | "environment" | "buildings";
export const allPeriodReportSections: PeriodReportSection[] = ["management", "workforce", "work", "quality", "hse", "actions", "logistics", "instructions", "commercial", "communications", "requests", "boq", "visual", "documents", "environment", "buildings"];

/**
 * The fifteen client-facing report subjects. Sections decide which pages exist;
 * topics decide which individual blocks appear, so every checkbox in "Include in
 * this report" changes the output on its own.
 */
export type PeriodReportTopic =
  | "photos" | "works_ongoing" | "works_completed" | "workforce" | "delays"
  | "issues" | "hse" | "materials_delivery" | "inspections" | "technical_instructions"
  | "change_order" | "ncr" | "deadlines" | "hse_incident" | "agreements_made" | "lessons_learned";
export const allPeriodReportTopics: PeriodReportTopic[] = ["photos", "works_ongoing", "works_completed", "workforce", "delays", "issues", "hse", "materials_delivery", "inspections", "technical_instructions", "change_order", "ncr", "deadlines", "hse_incident", "agreements_made", "lessons_learned"];

/** HSE event types that count as an incident rather than a routine observation. */
export const hseIncidentTypes = ["incident", "near_miss", "stop_work"];

/** A record of the period with the sign-off steps it went through (Word 11.1, "signatures and sign-off log"). */
export type PeriodSignoffLogEntry = { code: string; title: string; history: SignoffHistoryEntry[] };

/** One printed record in the grouped overview (lib/reports/report-structure.mjs). */
export type PeriodReportLine = { id: string; kind: string; form: string; code: string; title: string; status: string; date: string; building: string; contractor: string; carriedOver: boolean };
export type PeriodReportGroup = { label: string; lines: PeriodReportLine[] };
export type PeriodContractorResponses = Array<{ code: string; title: string; responses: Array<{ action: string; by: string; organization: string; at: string; comments: string }> }>;

/**
 * Word 11.1 "group by", "summary versus full" and "contractor responses": the records in groups, how much of the report is
 * printed, and what the contractors answered. Prepared once (report-structure.mjs) so the PDF, the Word file and the Excel
 * workbook group and count the same records.
 */
export type PeriodReportStructure = {
  groupBy: string;
  groupLabel: string;
  detail: "full" | "summary";
  groups: PeriodReportGroup[];
  responses?: PeriodContractorResponses;
};

/** The words of the overview and the responses sections, shared by the PDF and the Word file. */
export const structureText = {
  overview: (summary: boolean, groupLabel: string) => `${summary ? "Samenvatting" : "Overzicht"}${groupLabel ? ` per ${groupLabel.toLowerCase()}` : ""}`,
  responses: "Reacties van aannemers",
  noResponses: "Geen reacties van aannemers op de afgedrukte records.",
  action: (action: string) => ({ acknowledge: "Bevestigd", respond: "Gereageerd", resubmit: "Opnieuw ingediend", witness: "Getuige" })[action] ?? action,
};

export const groupLineText = (line: PeriodReportLine) => [line.code, line.title, line.status && periodToken(line.status), line.date, line.building, line.contractor, line.carriedOver ? "Eerder geopend" : ""].filter(Boolean).join(" · ");

/**
 * Word 11.1 options of the builder beyond the period and the forms: how photos are printed (none, small or large;
 * `photos` holds the pictures made in the browser by report-photos.ts and `photosOmitted` how many were left out),
 * whether signatures are printed, and the sign-off log of the records in the report.
 */
export type PeriodReportOptions = {
  sections?: PeriodReportSection[]; topics?: PeriodReportTopic[]; reportTitle?: string; headerText?: string | null; footerText?: string | null;
  photoMode?: ReportPhotoMode; photos?: Record<string, ReportPhoto>; photosOmitted?: number;
  signatures?: boolean; signoffLog?: PeriodSignoffLogEntry[];
  structure?: PeriodReportStructure;
  /** Word §11: the filters of the report, printed in the head. */
  filtersText?: string;
};

/**
 * The snapshot for a report built with signatures switched off: no ink and no signed-by line on the records, and no
 * ink on the day closeouts (their contractor attestation keeps its words).
 */
export function withoutSignatures(snapshot: PeriodReportSnapshot): PeriodReportSnapshot {
  const without = (rows: Array<Record<string, unknown>> | undefined, keys: string[]) => (rows ?? []).map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key))));
  const record = ["signature_image", "signed_by", "signed_at"];
  return {
    ...snapshot,
    day_closeouts: without(snapshot.day_closeouts, ["contractor_signature_image", "signature_image"]),
    inspections: without(snapshot.inspections, record),
    findings: without(snapshot.findings, record),
    hse_events: without(snapshot.hse_events, record),
    register_entries: without(snapshot.register_entries, record),
    registrations: without(snapshot.registrations, record),
  };
}

const styles = StyleSheet.create({
  page: { backgroundColor: "#ffffff", color: "#20252b", fontFamily: "Helvetica", fontSize: 9, paddingBottom: 42, paddingHorizontal: 34, paddingTop: 88 },
  brand: { alignItems: "center", backgroundColor: "#f6cf31", flexDirection: "row", left: 34, minHeight: 34, padding: 4, position: "absolute", right: 34, top: 34 },
  brandLogoPlate: { alignItems: "center", backgroundColor: "#ffffff", justifyContent: "center", padding: 2, width: 73 },
  brandLogo: { height: 26, objectFit: "contain", width: 58 },
  brandText: { color: "#171717", flex: 1, fontSize: 9, fontWeight: 700, letterSpacing: 1.5, marginLeft: 10 },
  title: { color: "#16242c", fontSize: 23, fontWeight: 700, lineHeight: 1.15, marginBottom: 5 },
  subtitle: { color: "#5e707b", fontSize: 10, marginBottom: 18 },
  meta: { backgroundColor: "#f3f6f7", borderLeftColor: "#178064", borderLeftWidth: 4, display: "flex", gap: 5, marginBottom: 18, padding: 12 },
  metaLabel: { color: "#60727d", fontSize: 7, letterSpacing: .7, textTransform: "uppercase" },
  metaValue: { color: "#172c37", fontSize: 10, fontWeight: 700 },
  heading: { borderBottomColor: "#dce4e7", borderBottomWidth: 1, color: "#162c37", fontSize: 14, fontWeight: 700, marginBottom: 9, marginTop: 17, paddingBottom: 5 },
  statGrid: { display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 7 },
  stat: { backgroundColor: "#f5f8f8", borderColor: "#dce4e7", borderRadius: 4, borderWidth: 1, minHeight: 44, padding: 8, width: "23.5%" },
  statNumber: { color: "#14755d", fontSize: 16, fontWeight: 700 },
  statLabel: { color: "#5e707b", fontSize: 7.5, marginTop: 3 },
  row: { borderBottomColor: "#e4eaec", borderBottomWidth: 1, display: "flex", flexDirection: "row", gap: 8, paddingBottom: 6, paddingTop: 6 },
  rowNumber: { color: "#a52b24", fontSize: 7.5, fontWeight: 700, width: "17%" },
  rowBody: { flex: 1 },
  rowTitle: { color: "#1c303a", fontSize: 9, fontWeight: 700, lineHeight: 1.25 },
  rowMeta: { color: "#65747d", fontSize: 7.5, lineHeight: 1.3, marginTop: 2 },
  recordSignature: { height: 24, marginTop: 4, objectFit: "contain", width: 90 },
  empty: { color: "#74848d", fontStyle: "italic", paddingBottom: 8, paddingTop: 4 },
  dailyCard: { borderColor: "#dce4e7", borderRadius: 4, borderWidth: 1, marginBottom: 7, padding: 9 },
  dailyDate: { color: "#a52b24", fontSize: 8, fontWeight: 700, marginBottom: 4 },
  dailySummary: { color: "#1c303a", fontSize: 9, fontWeight: 700, lineHeight: 1.35 },
  dailyDetail: { color: "#5e707b", fontSize: 8, lineHeight: 1.35, marginTop: 3 },
  callout: { backgroundColor: "#fff9db", borderColor: "#e2bd25", borderWidth: 1, marginBottom: 8, padding: 8 },
  calloutTitle: { color: "#5b4a00", fontSize: 9, fontWeight: 700 },
  calloutText: { color: "#5e583d", fontSize: 7.5, lineHeight: 1.35, marginTop: 3 },
  photoGrid: { display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 6 },
  photoCard: { borderColor: "#dce4e7", borderWidth: 1, padding: 4 },
  photoImage: { objectFit: "contain" },
  photoCaption: { color: "#44525a", fontSize: 7, lineHeight: 1.3, marginTop: 3 },
  footer: { bottom: 18, color: "#7a8991", fontSize: 7, left: 34, position: "absolute", right: 34 },
});

function value(record: Record<string, unknown>, key: string, fallback = "") {
  const result = record[key];
  if (result === null || result === undefined) return fallback;
  if (typeof result === "string" || typeof result === "number") return String(result);
  return fallback;
}

function formatDate(value: string) {
  if (!value) return "Geen datum";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00-03:00`) : new Date(value);
  return new Intl.DateTimeFormat("nl-SR", { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(date);
}

const humanizeToken = periodToken;

/** Section 7 of the client's screens: the measures that were ticked, as one sentence. */
export function immediateActionText(issue: Record<string, unknown>) {
  const taken = Array.isArray(issue.immediate_actions) ? issue.immediate_actions.map((action) => humanizeToken(String(action))) : [];
  const other = typeof issue.immediate_action_other === "string" ? issue.immediate_action_other.trim() : "";
  return [...taken, other].filter(Boolean).join(" · ");
}

function detailsText(record: Record<string, unknown>) {
  return periodDetailsLine(record, periodDetailKeys, formatDate);
}

function nested(record: Record<string, unknown>, key: string) {
  const result = record[key];
  return result && typeof result === "object" && !Array.isArray(result)
    ? result as Record<string, unknown>
    : {};
}

function RecordRows({ rows, empty = "Geen registraties in deze periode." }: { rows: Array<Record<string, unknown>>; empty?: string }) {
  if (!rows.length) return <Text style={styles.empty}>{empty}</Text>;
  return <View>{rows.map((row, index) => (
    <View style={styles.row} wrap={false} key={`${value(row, "id", String(index))}:${index}`}>
      <Text style={styles.rowNumber}>{value(row, "entry_number", value(row, "finding_number", value(row, "inspection_number", value(row, "event_number", value(row, "capture_number", `#${index + 1}`)))))}</Text>
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle}>{value(row, "title", value(row, "day_summary", "Registratie"))}</Text>
        <Text style={styles.rowMeta}>{[humanizeToken(value(row, "status")), humanizeToken(value(row, "severity")), value(row, "occurred_at") ? formatDate(value(row, "occurred_at")) : "", detailsText(row), value(row, "signed_by") ? `Ondertekend door ${value(row, "signed_by")} · ${formatDate(value(row, "signed_at"))}` : ""].filter(Boolean).join(" | ")}</Text>
        {value(row, "signature_image") ? <Image src={value(row, "signature_image")} style={styles.recordSignature} /> : null}
      </View>
    </View>
  ))}</View>;
}

/** Pictures of the visual captures: small ones four across, large ones one per row. Captures without a picture stay a row. */
function CapturePhotos({ captures, photos, mode }: { captures: Array<Record<string, unknown>>; photos: Record<string, ReportPhoto>; mode: ReportPhotoMode }) {
  const shown = captures.filter((capture) => photos[value(capture, "id")]);
  const rest = captures.filter((capture) => !photos[value(capture, "id")]);
  const frame = mode === "large" ? { width: 500, height: 330 } : { width: 118, height: 90 };
  return <View>
    <View style={styles.photoGrid}>{shown.map((capture) => {
      const photo = photos[value(capture, "id")];
      const fit = Math.min(frame.width / photo.width, frame.height / photo.height);
      return <View style={[styles.photoCard, { width: frame.width + 10 }]} wrap={false} key={value(capture, "id")}>
        <Image src={photo.dataUrl} style={[styles.photoImage, { height: Math.round(photo.height * fit), width: Math.round(photo.width * fit) }]} />
        <Text style={styles.photoCaption}>{[value(capture, "capture_number"), value(capture, "title"), value(capture, "captured_at") ? formatDate(value(capture, "captured_at")) : "", value(capture, "location_label")].filter(Boolean).join(" · ")}</Text>
      </View>;
    })}</View>
    {rest.length ? <RecordRows rows={rest} /> : null}
  </View>;
}

function ReportBrand({ label, logoSource }: { label: string; logoSource: string }) {
  return <View style={styles.brand} fixed>
    <View style={styles.brandLogoPlate}><Image src={logoSource} style={styles.brandLogo} /></View>
    <Text style={styles.brandText}>{label}</Text>
  </View>;
}

export function PeriodReportDocument({ snapshot: source, options = {}, logoSource = "/codeco-logo-pdf.png" }: { snapshot: PeriodReportSnapshot; options?: PeriodReportOptions; logoSource?: string }) {
  const snapshot = options.signatures === false ? withoutSignatures(source) : source;
  const projectName = value(snapshot.project, "name", "CODECO-project");
  const sections = new Set(options.sections?.length ? options.sections : allPeriodReportSections);
  const topics = new Set(options.topics?.length ? options.topics : allPeriodReportTopics);
  const structure = options.structure;
  /** A summary prints the management page, the counts per group and the open actions; the record pages are left out. */
  const summary = structure?.detail === "summary";
  const buildings = snapshot.buildings ?? [];
  const locationNodes = snapshot.location_nodes ?? [];
  const buildingById = new Map(buildings.map((building) => [value(building, "id"), value(building, "name")]));
  const locationById = new Map(locationNodes.map((location) => [value(location, "id"), location]));
  const locationPath = (locationNodeId: string) => {
    const labels: string[] = [];
    const visited = new Set<string>();
    let location = locationById.get(locationNodeId);
    while (location && !visited.has(value(location, "id"))) {
      visited.add(value(location, "id"));
      labels.unshift(`${value(location, "code")} ${value(location, "name")}`);
      location = locationById.get(value(location, "parent_id"));
    }
    return labels.join(" → ");
  };
  const withContext = (rows: Array<Record<string, unknown>>) => rows.map((row) => ({
    ...row,
    details: {
      ...nested(row, "details"),
      building_name: buildingById.get(value(row, "building_id")) ?? "",
      location_path: locationPath(value(row, "location_node_id")),
    },
  }));
  const registerEntries = withContext(snapshot.register_entries);
  const inspections = withContext(snapshot.inspections);
  // The same for an issue: the category, the measure taken and the cause travel with it.
  const findings = withContext(snapshot.findings).map((entry) => {
    const issue = nested(entry, "issue_management");
    return {
      ...entry,
      details: {
        ...nested(entry, "details"),
        issue_category: value(issue, "issue_category"),
        responsible_person: value(issue, "responsible_person"),
        immediate_measure: immediateActionText(issue),
        root_cause: humanizeToken(value(issue, "root_cause")),
        due_date: value(entry, "due_at"),
      },
    };
  });
  // What the client fills in on the HSE screen has to read back in the report: the
  // heading, what was already done, who has to act, why it happened and what must change.
  const hseEvents = withContext(snapshot.hse_events).map((entry) => ({
    ...entry,
    details: {
      ...nested(entry, "details"),
      hse_category: humanizeToken(value(entry, "hse_category")),
      responsible_person: value(entry, "responsible_person"),
      immediate_measure: value(entry, "immediate_measure"),
      root_cause: humanizeToken(value(entry, "root_cause")),
      corrective_action: value(entry, "corrective_action"),
      due_date: value(entry, "due_at"),
      notes: value(entry, "notes"),
    },
  }));
  const register = (type: string) => registerEntries.filter((entry) => value(entry, "register_type") === type);
  const openFindings = findings.filter((entry) => !["closed", "cancelled"].includes(value(entry, "status")));
  const issueFindings = findings.filter((entry) => value(entry, "finding_type") !== "ncr");
  const ncrFindings = findings.filter((entry) => value(entry, "finding_type") === "ncr");
  const hseIncidents = hseEvents.filter((entry) => hseIncidentTypes.includes(value(entry, "event_type")));
  const hseObservations = hseEvents.filter((entry) => !hseIncidentTypes.includes(value(entry, "event_type")));
  const onSiteAttendance = snapshot.attendance.filter((entry) => Number(entry.headcount) !== 0 && isOnSiteWorkforce(typeof entry.entry_type === "string" ? entry.entry_type : null, entry.spec));
  const attendanceTotal = onSiteAttendance.reduce((total, entry) => total + Number(entry.headcount ?? 0), 0);
  const workforce = Object.entries(onSiteAttendance.reduce<Record<string, number>>((groups, entry) => {
    const discipline = value(entry, "discipline", "Onbekend");
    groups[discipline] = (groups[discipline] ?? 0) + Number(entry.headcount ?? 0);
    return groups;
  }, {})).sort((a, b) => b[1] - a[1]);
  const startsByReport = new Map(snapshot.day_starts.map((item) => [value(item, "day_report_id"), item]));
  const closeoutsByReport = new Map(snapshot.day_closeouts.map((item) => [value(item, "day_report_id"), item]));
  const parties = snapshot.parties ?? [];
  const files = snapshot.files ?? [];
  const findingProgressUpdates = snapshot.finding_progress_updates ?? [];
  const controlledDocuments = registerEntries.filter((entry) => ["rfi", "rfa", "inspection_request", "technical_instruction", "change_order", "environmental_report"].includes(value(entry, "register_type")));
  const lessonsLearned = findings.flatMap((finding) => {
    const issue = nested(finding, "issue_management");
    const action = value(issue, "action_steps");
    return action ? [{
      id: value(finding, "id"),
      entry_number: value(issue, "source_catalog_subject", value(finding, "finding_number")),
      title: value(finding, "title"),
      status: value(finding, "status"),
      details: { corrective_action: action },
    }] : [];
  });
  const progressByFinding = new Map<string, Record<string, unknown>>();
  findingProgressUpdates.forEach((progress) => progressByFinding.set(value(progress, "finding_id"), progress));
  const withProgress = (rows: Array<Record<string, unknown>>) => rows.map((finding) => {
    const progress = progressByFinding.get(value(finding, "id"));
    return { ...finding, details: { ...nested(finding, "details"), disposition: progress ? value(progress, "disposition") : value(nested(finding, "issue_management"), "disposition"), progress_percent: progress ? value(progress, "progress_percent") : "0", inspected_at: progress ? value(progress, "inspected_at") : "" } };
  });
  const averageProgress = findingProgressUpdates.length
    ? Math.round(findingProgressUpdates.reduce((total, progress) => total + Number(progress.progress_percent ?? 0), 0) / findingProgressUpdates.length)
    : 0;
  const coverBuildings = buildings.slice(0, 4).map((building) => ({
    ...building,
    entry_number: value(building, "code"),
    title: value(building, "name"),
    details: { status: value(building, "status") },
  }));
  if (buildings.length > coverBuildings.length) {
    coverBuildings.push({
      entry_number: `+${buildings.length - coverBuildings.length}`,
      title: "Overige gebouwen staan in de gebouwbijlagen",
      details: { status: "" },
    });
  }

  return (
    <Document title={`${options.reportTitle ?? "Perioderapport"} ${projectName}`} author="CODECO N.V." subject={`${snapshot.period.start_date} t/m ${snapshot.period.end_date}`}>
      <Page size="A4" style={styles.page} wrap={false}>
        <ReportBrand label="CONSTRUCTIESUPERVISIE" logoSource={logoSource} />
        <Text style={styles.title}>{options.reportTitle ?? "Perioderapport"}</Text>
        <Text style={styles.subtitle}>{options.headerText || "Dagelijks, wekelijks, maandelijks of vrij gekozen periode met zelfgekozen rapportonderdelen uit hetzelfde gecontroleerde projectdossier."}</Text>
        <View style={styles.meta}>
          <Text style={styles.metaLabel}>Project</Text><Text style={styles.metaValue}>{projectName}</Text>
          <Text style={styles.metaLabel}>Periode</Text><Text style={styles.metaValue}>{formatDate(snapshot.period.start_date)} t/m {formatDate(snapshot.period.end_date)}</Text>
          <Text style={styles.metaLabel}>Gegenereerd</Text><Text style={styles.metaValue}>{formatDate(snapshot.generated_at)}</Text>
          <Text style={styles.metaLabel}>Filters</Text><Text style={styles.metaValue}>{options.filtersText || "geen"}</Text>
          {periodProjectHead(snapshot).map(([label, text]) => <View key={label}><Text style={styles.metaLabel}>{label}</Text><Text style={styles.metaValue}>{text}</Text></View>)}
        </View>

        {sections.has("management") ? <><Text style={styles.heading}>Projectachtergrond en rapportbasis</Text>
        <View style={styles.callout}><Text style={styles.calloutTitle}>{value(snapshot.project, "code")} · {projectName}</Text><Text style={styles.calloutText}>{value(snapshot.project, "location")} · opdrachtgever: {value(snapshot.project, "client_name", "niet geregistreerd")} · {buildings.length} gebouwen · {parties.length} projectpartijen. Dit rapport gebruikt uitsluitend de centrale projectdata binnen de gekozen periode.</Text></View>
        <RecordRows rows={coverBuildings} empty="Geen gebouwen beschikbaar." /></> : null}

        {sections.has("management") ? <><Text style={styles.heading}>Managementsamenvatting</Text>
        <View style={styles.statGrid}>
          {[
            [snapshot.day_reports.length, "Dagrapporten"],
            [attendanceTotal, "Mensen/diensten totaal"],
            [snapshot.inspections.length, "Inspecties"],
            [openFindings.length, "Open bevindingen/NCR"],
            [snapshot.hse_events.length, "HSE-gebeurtenissen"],
            [register("delivery").length, "Leveringen"],
            [register("technical_instruction").length + register("site_instruction").length, "Technische instructies"],
            [register("change_order").length + register("variation").length, "Change orders"],
            [controlledDocuments.length, "Beheerde klantdocumenten"],
            [averageProgress, "Gem. issuevoortgang (%)"],
            [files.length, "Bestanden/foto's"],
            [buildings.length, "Gebouwen"],
          ].map(([number, label]) => <View style={styles.stat} key={String(label)}><Text style={styles.statNumber}>{number}</Text><Text style={styles.statLabel}>{label}</Text></View>)}
        </View></> : null}

        {sections.has("workforce") && topics.has("workforce") ? <><Text style={styles.heading}>Bezetting per discipline</Text>
        {workforce.length ? <>
          {workforce.slice(0, 6).map(([discipline, count]) => <View style={styles.row} key={discipline}><Text style={styles.rowNumber}>{count}</Text><Text style={styles.rowTitle}>{discipline}</Text></View>)}
          {workforce.length > 6 ? <Text style={styles.empty}>Nog {workforce.length - 6} disciplines staan in de bronregistraties.</Text> : null}
        </> : <Text style={styles.empty}>Geen bezetting geregistreerd.</Text>}</> : null}

        <Text style={styles.footer} fixed>{options.footerText || "CODECO Supervisie | bron: centraal, rechten-gefilterd periodsnapshot"}</Text>
      </Page>

      {structure && (summary || structure.groupBy !== "none") ? <Page size="A4" style={styles.page}>
        <ReportBrand label="OVERZICHT" logoSource={logoSource} />
        <Text style={styles.heading}>{structureText.overview(summary, structure.groupLabel)}</Text>
        {structure.groups.map((group, groupIndex) => <View key={`${group.label}-${groupIndex}`} wrap={summary ? false : true}>
          {group.label ? <Text style={[styles.rowTitle, { marginTop: 10 }]} minPresenceAhead={40}>{group.label} ({group.lines.length})</Text> : null}
          {summary
            ? Object.entries(group.lines.reduce<Record<string, number>>((counts, line) => ({ ...counts, [line.form]: (counts[line.form] ?? 0) + 1 }), {})).map(([form, count]) => <View style={styles.row} key={form}><Text style={styles.rowNumber}>{count}</Text><Text style={styles.rowTitle}>{form}</Text></View>)
            : group.lines.map((line) => <Text style={styles.dailyDetail} key={line.id}>{groupLineText(line)}</Text>)}
        </View>)}
        {structure.groups.every((group) => group.lines.length === 0) ? <Text style={styles.empty}>Geen records in deze periode.</Text> : null}
        {summary && sections.has("actions") && topics.has("deadlines") ? <><Text style={styles.heading}>Open deadlines en acties</Text><RecordRows rows={snapshot.open_actions} /></> : null}
        <Text style={styles.footer} fixed>CODECO Supervisie | overzicht</Text>
      </Page> : null}

      {sections.has("work") && !summary ? <Page size="A4" style={styles.page}>
        <ReportBrand label="DAGVERLOOP EN WERKZAAMHEDEN" logoSource={logoSource} />
        <Text style={styles.heading}>Dagverloop, werkzaamheden en voortgang</Text>
        {snapshot.day_reports.length ? snapshot.day_reports.map((report, index) => {
          const start = startsByReport.get(value(report, "id"));
          const closeout = closeoutsByReport.get(value(report, "id"));
          return <View style={styles.dailyCard} wrap={false} key={value(report, "id", String(index))}>
            <Text style={styles.dailyDate}>{formatDate(value(report, "report_date"))} | {value(report, "report_number")} | {humanizeToken(value(report, "status"))}</Text>
            <Text style={styles.dailySummary}>{closeout ? value(closeout, "day_summary", "Geen dagsamenvatting") : "Dagafsluiting nog niet bevestigd"}</Text>
            {start ? <Text style={styles.dailyDetail}>Weer: {reportWeather(value(start, "weather_condition"))} · {value(start, "temperature_c")} °C · wind {reportWind(value(start, "wind_condition"))} | Werkuren: {periodHours(value(start, "shift_start"), value(start, "shift_end"))} | Gepland: {value(start, "planned_work")}</Text> : null}
            {closeout && topics.has("works_ongoing") ? <Text style={styles.dailyDetail}>Lopend: {value(closeout, "work_ongoing", "-")} | Morgen: {value(closeout, "tomorrow_plan", "-")}</Text> : null}
            {closeout && topics.has("works_completed") ? <Text style={styles.dailyDetail}>Afgerond: {value(closeout, "work_performed", "-")} | Voortgang: {value(closeout, "progress_percent") ? `${value(closeout, "progress_percent")}%` : "niet geregistreerd"}</Text> : null}
            {closeout && value(closeout, "delay_cause", "none") !== "none" ? <>
              <Text style={styles.dailyDetail}>Vertraging: {reportDelayCause(value(closeout, "delay_cause"))} · {value(closeout, "delay_hours", "0")} uur | Reden: {value(closeout, "delay_reason", "niet geregistreerd")}</Text>
              <Text style={styles.dailyDetail}>Aannemer: {value(closeout, "contractor_signed_by", "oude registratie zonder handtekening")} · {value(closeout, "contractor_company")} · {formatDate(value(closeout, "contractor_signed_at"))}</Text>
              {value(closeout, "contractor_signature_image") ? <Image src={value(closeout, "contractor_signature_image")} style={styles.recordSignature} /> : null}
            </> : null}
            {closeout ? <Text style={styles.dailyDetail}>QC: {value(closeout, "inspection_result")} · {value(closeout, "quality_details", "geen afwijking")} | HSE: {closeoutHseEvent(value(closeout, "hse_event"))} · {value(closeout, "hse_details", "geen bijzonderheden")} | Advies/besluit: {value(closeout, "communication", "-")}</Text> : null}
          </View>;
        }) : <Text style={styles.empty}>Geen dagrapporten in deze periode.</Text>}
        <Text style={styles.heading} minPresenceAhead={40}>Dagregistraties, activiteiten en locatie</Text><RecordRows rows={snapshot.registrations} />
        {topics.has("works_ongoing") || topics.has("works_completed") ? <><Text style={styles.heading}>Werkzaamheden</Text><RecordRows rows={[...(topics.has("works_ongoing") ? register("works_ongoing") : []), ...(topics.has("works_completed") ? register("works_completed") : [])]} /></> : null}
        <Text style={styles.footer} fixed>CODECO Supervisie | dagverloop</Text>
      </Page> : null}

      {!summary ? <Page size="A4" style={styles.page}>
        <ReportBrand label="KWALITEIT EN VEILIGHEID" logoSource={logoSource} />
        {sections.has("quality") ? <>
          {topics.has("issues") || topics.has("ncr") ? <><Text style={styles.heading}>Lessons learned / corrigerende standaard</Text><RecordRows rows={lessonsLearned} empty="Nog geen issuegebonden lessons learned in deze periode." /></> : null}
          {topics.has("inspections") ? <><Text style={styles.heading}>Inspecties</Text><RecordRows rows={inspections} /></> : null}
          {topics.has("issues") ? <><Text style={styles.heading}>Issue control en bevindingen</Text><RecordRows rows={withProgress(issueFindings)} empty="Geen issues in deze periode." /></> : null}
          {topics.has("ncr") ? <><Text style={styles.heading}>NCR - formele afwijkingen</Text><RecordRows rows={withProgress(ncrFindings)} empty="Geen NCR in deze periode." /></> : null}
        </> : null}
        {sections.has("hse") && topics.has("hse") ? <><Text style={styles.heading}>HSE-observaties en maatregelen</Text><RecordRows rows={hseObservations} empty="Geen HSE-observatie in deze periode." /></> : null}
        {sections.has("hse") && topics.has("hse_incident") ? <><Text style={styles.heading}>HSE-incidenten, near misses en werkstops</Text><RecordRows rows={hseIncidents} empty="Geen HSE-incident in deze periode." /></> : null}
        {sections.has("environment") ? <><Text style={styles.heading}>Milieu, social en housekeeping</Text><RecordRows rows={register("environmental_report")} empty="Geen milieurapport of housekeepingobservatie in deze periode." /></> : null}
        {sections.has("actions") && topics.has("deadlines") ? <><Text style={styles.heading}>Open deadlines en acties</Text><RecordRows rows={snapshot.open_actions} /></> : null}
        <Text style={styles.footer} fixed>CODECO Supervisie | kwaliteit en HSE</Text>
      </Page> : null}

      {!summary ? <Page size="A4" style={styles.page}>
        <ReportBrand label="PROJECTLOGS" logoSource={logoSource} />
        {sections.has("logistics") && topics.has("materials_delivery") ? <><Text style={styles.heading}>Materialen en leveringen</Text><RecordRows rows={register("delivery")} /></> : null}
        {sections.has("logistics") && topics.has("delays") ? <><Text style={styles.heading}>Vertragingen</Text><RecordRows rows={[...register("delay"), ...register("delay_report")]} /></> : null}
        {sections.has("instructions") && topics.has("technical_instructions") ? <><Text style={styles.heading}>Technische instructies</Text><RecordRows rows={[...register("technical_instruction"), ...register("site_instruction")]} /></> : null}
        {sections.has("commercial") && topics.has("change_order") ? <><Text style={styles.heading}>Change orders en meer-/minderwerk</Text><RecordRows rows={[...register("change_order"), ...register("variation")]} /></> : null}
        {sections.has("communications") && topics.has("lessons_learned") ? <><Text style={styles.heading}>Lessons learned</Text><RecordRows rows={register("lessons_learned")} empty="Geen lessons learned in deze periode." /></> : null}
        {sections.has("communications") && topics.has("agreements_made") ? <><Text style={styles.heading}>Afspraken, communicatie en besluiten</Text><RecordRows rows={[...register("agreement"), ...register("communication"), ...register("meeting")]} /></> : null}
        {sections.has("requests") ? <><Text style={styles.heading}>RFA, RFI en inspectieverzoeken</Text><RecordRows rows={[...register("rfa"), ...register("rfi"), ...register("inspection_request")]} /></> : null}
        {sections.has("documents") ? <><Text style={styles.heading}>Document control matrix</Text><RecordRows rows={controlledDocuments} empty="Geen beheerde klantdocumenten in deze periode." /></> : null}
        {sections.has("boq") ? <><Text style={styles.heading}>BOQ, voortgang en declaraties</Text><RecordRows rows={[...register("boq"), ...register("declaration"), ...register("cost")]} /></> : null}
        <Text style={styles.footer} fixed>CODECO Supervisie | projectlogs</Text>
      </Page> : null}

      {sections.has("visual") && topics.has("photos") && !summary ? <Page size="A4" style={styles.page}>
        <ReportBrand label="VISUEEL PROJECTDOSSIER" logoSource={logoSource} />
        <Text style={styles.heading}>Foto&apos;s en 360°-camerabeelden</Text>
        {options.photoMode && options.photoMode !== "none" && options.photos
          ? <CapturePhotos captures={snapshot.visual_captures} photos={options.photos} mode={options.photoMode} />
          : <RecordRows rows={snapshot.visual_captures} />}
        {options.photoMode && options.photoMode !== "none" && options.photosOmitted ? <Text style={styles.empty}>{options.photosOmitted} foto&apos;s zijn niet afgedrukt (limiet of niet leesbaar); ze staan wel in het register.</Text> : null}
        <Text style={styles.footer} fixed>CODECO Supervisie | visueel bewijs</Text>
      </Page> : null}

      {sections.has("buildings") && !summary ? buildings.map((building, buildingIndex) => {
        const buildingId = value(building, "id");
        const buildingFindings = findings.filter((item) => value(item, "building_id") === buildingId);
        const buildingInspections = inspections.filter((item) => value(item, "building_id") === buildingId);
        const buildingRegisters = registerEntries.filter((item) => value(item, "building_id") === buildingId);
        const buildingVisuals = snapshot.visual_captures.filter((item) => value(item, "building_id") === buildingId);
        return <Page size="A4" style={styles.page} key={buildingId || String(buildingIndex)}>
          <ReportBrand label="GEBOUWVOORTGANG" logoSource={logoSource} />
          <Text style={styles.title}>{value(building, "code")} · {value(building, "name")}</Text>
          <Text style={styles.subtitle}>Gecombineerde gebouwstatus uit dagrapporten, inspecties, issues, beheerde documenten en visueel bewijs.</Text>
          <View style={styles.statGrid}>{[
            [buildingInspections.length, "Inspecties"],
            [buildingFindings.filter((item) => !["closed", "cancelled"].includes(value(item, "status"))).length, "Open issues"],
            [buildingRegisters.length, "Registerregels"],
            [buildingVisuals.length, "Visuele registraties"],
          ].map(([number, label]) => <View style={styles.stat} key={String(label)}><Text style={styles.statNumber}>{number}</Text><Text style={styles.statLabel}>{label}</Text></View>)}</View>
          <Text style={styles.heading}>Actuele inspecties en issuevoortgang</Text><RecordRows rows={[...buildingInspections, ...buildingFindings]} />
          <Text style={styles.heading}>Documenten, instructies en verzoeken</Text><RecordRows rows={buildingRegisters} />
          <Text style={styles.heading}>Visueel bewijs</Text><RecordRows rows={buildingVisuals} />
          <Text style={styles.footer} fixed>CODECO Supervisie | gebouwstatus</Text>
        </Page>;
      }) : null}

      {structure?.responses && !summary ? <Page size="A4" style={styles.page}>
        <ReportBrand label="REACTIES AANNEMERS" logoSource={logoSource} />
        <Text style={styles.heading}>{structureText.responses}</Text>
        {structure.responses.length ? structure.responses.map((record) => <View key={record.code} wrap={false}>
          <Text style={styles.rowTitle}>{record.code} · {record.title}</Text>
          {record.responses.map((item, index) => <Text style={styles.dailyDetail} key={index}>{[item.at, structureText.action(item.action), item.by, item.organization].filter(Boolean).join(" · ")}{item.comments ? `\n${item.comments}` : ""}</Text>)}
        </View>) : <Text style={styles.empty}>{structureText.noResponses}</Text>}
        <Text style={styles.footer} fixed>CODECO Supervisie | reacties van aannemers</Text>
      </Page> : null}

      {options.signoffLog?.length && !summary ? <Page size="A4" style={styles.page}>
        <ReportBrand label="ONDERTEKENINGSLOG" logoSource={logoSource} />
        <Text style={styles.heading}>Ondertekeningslog</Text>
        {options.signoffLog.map((entry) => <View key={entry.code} wrap={false}>
          <Text style={styles.rowTitle}>{entry.code} · {entry.title}</Text>
          <SignoffHistoryPdf history={options.signatures === false ? entry.history.map((item) => ({ ...item, signature: null })) : entry.history} title="Stappen" />
        </View>)}
        <Text style={styles.footer} fixed>CODECO Supervisie | ondertekeningslog</Text>
      </Page> : null}

      <Page size="A4" style={styles.page}>
        <ReportBrand label="ONDERTEKENING" logoSource={logoSource} />
        <Text style={styles.heading}>Ondertekening</Text>
        <View style={styles.statGrid}>
          {periodSignatureRoles.map((role) => <View style={styles.stat} key={role}><Text style={styles.statLabel}>{role}</Text><Text style={styles.rowTitle}> </Text><Text style={styles.empty}>Nog niet ondertekend</Text></View>)}
        </View>
        <Text style={styles.footer} fixed>{options.footerText || "CODECO Supervisie | bron: centraal, rechten-gefilterd periodsnapshot"}</Text>
      </Page>
    </Document>
  );
}

/** The report as a PDF file, for download or for publishing to the client portal. */
export async function periodReportPdfFile(snapshot: PeriodReportSnapshot, options: PeriodReportOptions = {}) {
  const blob = await pdf(<PeriodReportDocument snapshot={snapshot} options={options} />).toBlob();
  const name = `CODECO-${(options.reportTitle ?? "perioderapport").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${snapshot.period.start_date}-${snapshot.period.end_date}.pdf`;
  return new File([blob], name, { type: "application/pdf" });
}

export async function downloadPeriodReportPdf(snapshot: PeriodReportSnapshot, options: PeriodReportOptions = {}) {
  const file = await periodReportPdfFile(snapshot, options);
  downloadBlob(file, file.name);
}
