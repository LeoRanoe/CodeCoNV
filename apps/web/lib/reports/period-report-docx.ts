import { isOnSiteWorkforce } from "../forms/workforce.mjs";
import { Document, ImageRun, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { periodDetailKeys, periodDetailsLine, periodHours, periodProjectHead, periodSignatureRoles, periodToken } from "@/lib/reports/period-report-text";
import { reportDelayCause, reportWeather, reportWind } from "@/lib/reports/report-vocabulary";
import {
  brandHeader,
  documentFooter,
  downloadDocxBlob,
  loadLogoImageBytes,
  metadataTable,
  sectionHeading,
  signatureBlock,
} from "@/lib/reports/docx-shared";
import { allPeriodReportSections, allPeriodReportTopics, groupLineText, hseIncidentTypes, immediateActionText, structureText, withoutSignatures, type PeriodReportOptions } from "@/lib/reports/period-report-pdf";
import { dataUrlBytes } from "@/lib/reports/report-photos";
import type { PeriodReportSnapshot } from "@/lib/supabase/operations";

function value(record: Record<string, unknown>, key: string, fallback = "") {
  const result = record[key];
  if (result === null || result === undefined) return fallback;
  if (typeof result === "string" || typeof result === "number") return String(result);
  return fallback;
}

function formatDate(dateValue: string) {
  if (!dateValue) return "Geen datum";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateValue) ? new Date(`${dateValue}T12:00:00-03:00`) : new Date(dateValue);
  return new Intl.DateTimeFormat("nl-SR", { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(date);
}

const humanizeToken = periodToken;

function nested(record: Record<string, unknown>, key: string) {
  const result = record[key];
  return result && typeof result === "object" && !Array.isArray(result) ? result as Record<string, unknown> : {};
}

function detailsText(record: Record<string, unknown>) {
  return periodDetailsLine(record, periodDetailKeys, formatDate);
}

function heading(title: string): Paragraph {
  return sectionHeading(title);
}

function recordRows(rows: Array<Record<string, unknown>>, empty = "Geen registraties in deze periode."): Array<Paragraph | Table> {
  if (!rows.length) return [new Paragraph({ children: [new TextRun({ text: empty, italics: true, color: "74848D", size: 16 })], spacing: { after: 120 } })];
  return rows.flatMap((row, index) => {
    const number = value(row, "entry_number", value(row, "finding_number", value(row, "inspection_number", value(row, "event_number", value(row, "capture_number", `#${index + 1}`)))));
    const title = value(row, "title", value(row, "day_summary", "Registratie"));
    const meta = [humanizeToken(value(row, "status")), humanizeToken(value(row, "severity")), value(row, "occurred_at") ? formatDate(value(row, "occurred_at")) : "", detailsText(row), value(row, "signed_by") ? `Ondertekend door ${value(row, "signed_by")} · ${formatDate(value(row, "signed_at"))}` : ""].filter(Boolean).join(" | ");
    const paragraph = new Paragraph({
      children: [
        new TextRun({ text: `${number} · `, bold: true, color: "A52B24", size: 16 }),
        new TextRun({ text: title, bold: true, size: 16 }),
        ...(meta ? [new TextRun({ text: `\n${meta}`, color: "65747D", size: 15 })] : []),
      ],
      spacing: { after: 100 },
    });
    return value(row, "signed_by")
      ? [paragraph, signatureBlock([["Handtekening", `${value(row, "signed_by")} · ${formatDate(value(row, "signed_at"))}`, value(row, "signature_image")]])]
      : [paragraph];
  });
}

function statTable(stats: Array<[number | string, string]>): Table {
  const perRow = 4;
  const rows: TableRow[] = [];
  for (let index = 0; index < stats.length; index += perRow) {
    const chunk = stats.slice(index, index + perRow);
    const cells = chunk.map(([number, label]) => new TableCell({
      width: { size: 100 / perRow, type: WidthType.PERCENTAGE },
      margins: { top: 80, bottom: 80, left: 100, right: 100 },
      children: [
        new Paragraph({ children: [new TextRun({ text: String(number), bold: true, color: "14755D", size: 26 })] }),
        new Paragraph({ children: [new TextRun({ text: label, color: "5E707B", size: 14 })] }),
      ],
    }));
    while (cells.length < perRow) cells.push(new TableCell({ width: { size: 100 / perRow, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [] })] }));
    rows.push(new TableRow({ children: cells }));
  }
  return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
}

/** Pictures of the visual captures (Word 11.1): small ones three across in a table, large ones one per paragraph. */
function capturePhotos(captures: Array<Record<string, unknown>>, options: PeriodReportOptions): Array<Paragraph | Table> {
  const photos = options.photos ?? {};
  const large = options.photoMode === "large";
  const edge = large ? 450 : 150;
  const shown = captures.filter((capture) => photos[value(capture, "id")]);
  const rest = captures.filter((capture) => !photos[value(capture, "id")]);
  const picture = (capture: Record<string, unknown>) => {
    const photo = photos[value(capture, "id")];
    const fit = Math.min(edge / photo.width, (large ? 300 : 112) / photo.height);
    const caption = [value(capture, "capture_number"), value(capture, "title"), value(capture, "captured_at") ? formatDate(value(capture, "captured_at")) : "", value(capture, "location_label")].filter(Boolean).join(" · ");
    return [
      new Paragraph({ children: [new ImageRun({ type: "jpg", data: dataUrlBytes(photo.dataUrl), transformation: { width: Math.round(photo.width * fit), height: Math.round(photo.height * fit) } })], spacing: { before: 60 } }),
      new Paragraph({ children: [new TextRun({ text: caption, color: "44525A", size: 14 })], spacing: { after: 100 } }),
    ];
  };
  const blocks: Array<Paragraph | Table> = [];
  if (large) shown.forEach((capture) => blocks.push(...picture(capture)));
  else if (shown.length) {
    const perRow = 3;
    const rows: TableRow[] = [];
    for (let index = 0; index < shown.length; index += perRow) {
      const chunk = shown.slice(index, index + perRow);
      const cells = chunk.map((capture) => new TableCell({ width: { size: 100 / perRow, type: WidthType.PERCENTAGE }, margins: { top: 60, bottom: 60, left: 80, right: 80 }, children: picture(capture) }));
      while (cells.length < perRow) cells.push(new TableCell({ width: { size: 100 / perRow, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [] })] }));
      rows.push(new TableRow({ children: cells }));
    }
    blocks.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }));
  }
  if (rest.length || !shown.length) blocks.push(...recordRows(rest));
  if (options.photosOmitted) blocks.push(new Paragraph({ children: [new TextRun({ text: `${options.photosOmitted} foto's zijn niet afgedrukt (limiet of niet leesbaar); ze staan wel in het register.`, italics: true, color: "74848D", size: 16 })] }));
  return blocks;
}

export function buildPeriodReportDocxDocument(source: PeriodReportSnapshot, options: PeriodReportOptions, logoBytes: ArrayBuffer): Document {
  const snapshot = options.signatures === false ? withoutSignatures(source) : source;
  const projectName = value(snapshot.project, "name", "CODECO-project");
  const sections = new Set(options.sections?.length ? options.sections : allPeriodReportSections);
  const topics = new Set(options.topics?.length ? options.topics : allPeriodReportTopics);
  const register = (type: string) => snapshot.register_entries.filter((entry) => value(entry, "register_type") === type);
  const findings = snapshot.findings.map((entry) => {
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
  const openFindings = findings.filter((entry) => !["closed", "cancelled"].includes(value(entry, "status")));
  const issueFindings = findings.filter((entry) => value(entry, "finding_type") !== "ncr");
  const ncrFindings = findings.filter((entry) => value(entry, "finding_type") === "ncr");
  // What the client fills in on the HSE and issue screens has to read back in the report.
  const hseEvents = snapshot.hse_events.map((entry) => ({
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
  const buildings = snapshot.buildings ?? [];
  const parties = snapshot.parties ?? [];
  const files = snapshot.files ?? [];
  const findingProgressUpdates = snapshot.finding_progress_updates ?? [];
  const controlledDocuments = snapshot.register_entries.filter((entry) => ["rfi", "rfa", "inspection_request", "technical_instruction", "change_order", "environmental_report"].includes(value(entry, "register_type")));
  const lessonsLearned = snapshot.findings.flatMap((finding) => {
    const issue = nested(finding, "issue_management");
    const action = value(issue, "action_steps");
    return action ? [{ id: value(finding, "id"), entry_number: value(issue, "source_catalog_subject", value(finding, "finding_number")), title: value(finding, "title"), status: value(finding, "status"), details: { corrective_action: action } }] : [];
  });
  const progressByFinding = new Map<string, Record<string, unknown>>();
  findingProgressUpdates.forEach((progress) => progressByFinding.set(value(progress, "finding_id"), progress));
  const averageProgress = findingProgressUpdates.length
    ? Math.round(findingProgressUpdates.reduce((total, progress) => total + Number(progress.progress_percent ?? 0), 0) / findingProgressUpdates.length)
    : 0;

  const children: Array<Paragraph | Table> = [
    ...brandHeader(logoBytes, options.reportTitle ?? "Perioderapport", options.headerText || "Dagelijks, wekelijks, maandelijks of vrij gekozen periode met zelfgekozen rapportonderdelen uit hetzelfde gecontroleerde projectdossier."),
    metadataTable([
      ["Project", projectName],
      ["Periode", `${formatDate(snapshot.period.start_date)} t/m ${formatDate(snapshot.period.end_date)}`],
      ["Gegenereerd", formatDate(snapshot.generated_at)],
      ...periodProjectHead(snapshot),
    ], 3),
  ];

  if (sections.has("management")) {
    children.push(
      heading("Projectachtergrond en rapportbasis"),
      new Paragraph({ children: [new TextRun({ text: `${value(snapshot.project, "code")} · ${projectName}`, bold: true, size: 18 })], spacing: { after: 40 } }),
      new Paragraph({ children: [new TextRun({ text: `${value(snapshot.project, "location")} · opdrachtgever: ${value(snapshot.project, "client_name", "niet geregistreerd")} · ${buildings.length} gebouwen · ${parties.length} projectpartijen.`, color: "5E583D", size: 15 })], spacing: { after: 120 } }),
      heading("Managementsamenvatting"),
      statTable([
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
      ]),
    );
  }

  if (sections.has("workforce") && topics.has("workforce")) {
    children.push(heading("Bezetting per discipline"));
    if (workforce.length) {
      workforce.slice(0, 6).forEach(([discipline, count]) => children.push(new Paragraph({ children: [new TextRun({ text: `${count} · ${discipline}`, size: 16 })], spacing: { after: 40 } })));
    } else {
      children.push(new Paragraph({ children: [new TextRun({ text: "Geen bezetting geregistreerd.", italics: true, size: 16 })] }));
    }
  }

  const structure = options.structure;
  const summary = structure?.detail === "summary";
  if (structure && (summary || structure.groupBy !== "none")) {
    children.push(heading(structureText.overview(summary, structure.groupLabel)));
    for (const group of structure.groups) {
      if (group.label) children.push(new Paragraph({ children: [new TextRun({ text: `${group.label} (${group.lines.length})`, bold: true, size: 16 })], spacing: { before: 100 } }));
      if (summary) {
        const counts = new Map<string, number>();
        for (const line of group.lines) counts.set(line.form, (counts.get(line.form) ?? 0) + 1);
        counts.forEach((count, form) => children.push(new Paragraph({ children: [new TextRun({ text: `${count} · ${form}`, size: 16 })], spacing: { after: 40 } })));
      } else {
        for (const line of group.lines) children.push(new Paragraph({ children: [new TextRun({ text: groupLineText(line), size: 15 })], spacing: { after: 30 } }));
      }
    }
    if (structure.groups.every((group) => group.lines.length === 0)) children.push(new Paragraph({ children: [new TextRun({ text: "Geen records in deze periode.", italics: true, size: 16 })] }));
    if (summary && sections.has("actions") && topics.has("deadlines")) children.push(heading("Open deadlines en acties"), ...recordRows(snapshot.open_actions));
  }

  if (sections.has("work") && !summary) {
    children.push(heading("Dagverloop, werkzaamheden en voortgang"));
    if (snapshot.day_reports.length) {
      snapshot.day_reports.forEach((report) => {
        const start = startsByReport.get(value(report, "id"));
        const closeout = closeoutsByReport.get(value(report, "id"));
        children.push(new Paragraph({
          children: [new TextRun({ text: `${formatDate(value(report, "report_date"))} · ${value(report, "report_number")} · ${humanizeToken(value(report, "status"))}`, bold: true, color: "A52B24", size: 16 })],
          spacing: { before: 100 },
        }));
        children.push(new Paragraph({ children: [new TextRun({ text: closeout ? value(closeout, "day_summary", "Geen dagsamenvatting") : "Dagafsluiting nog niet bevestigd", size: 16 })] }));
        if (start) children.push(new Paragraph({ children: [new TextRun({ text: `Weer: ${reportWeather(value(start, "weather_condition"))} · ${value(start, "temperature_c")} °C · wind ${reportWind(value(start, "wind_condition"))} | Werkuren: ${periodHours(value(start, "shift_start"), value(start, "shift_end"))} | Gepland: ${value(start, "planned_work")}`, color: "5E707B", size: 14 })] }));
        if (closeout && topics.has("works_ongoing")) children.push(new Paragraph({ children: [new TextRun({ text: `Lopend: ${value(closeout, "work_ongoing", "-")} | Morgen: ${value(closeout, "tomorrow_plan", "-")}`, color: "5E707B", size: 14 })] }));
        if (closeout && topics.has("works_completed")) children.push(new Paragraph({ children: [new TextRun({ text: `Afgerond: ${value(closeout, "work_performed", "-")} | Voortgang: ${value(closeout, "progress_percent") ? `${value(closeout, "progress_percent")}%` : "niet geregistreerd"}`, color: "5E707B", size: 14 })], spacing: { after: 100 } }));
        if (closeout && value(closeout, "delay_cause", "none") !== "none") {
          children.push(new Paragraph({ children: [new TextRun({ text: `Vertraging: ${reportDelayCause(value(closeout, "delay_cause"))} · ${value(closeout, "delay_hours", "0")} uur | Reden: ${value(closeout, "delay_reason", "niet geregistreerd")}`, color: "A52B24", size: 14 })] }));
          children.push(signatureBlock([["Aannemer", `${value(closeout, "contractor_signed_by", "oude registratie zonder handtekening")} · ${value(closeout, "contractor_company")} · ${formatDate(value(closeout, "contractor_signed_at"))}`, value(closeout, "contractor_signature_image") || null]]));
        }
      });
    } else {
      children.push(new Paragraph({ children: [new TextRun({ text: "Geen dagrapporten in deze periode.", italics: true, size: 16 })] }));
    }
    children.push(heading("Dagregistraties, activiteiten en locatie"), ...recordRows(snapshot.registrations));
    if (topics.has("works_ongoing") || topics.has("works_completed")) children.push(heading("Werkzaamheden"), ...recordRows([...(topics.has("works_ongoing") ? register("works_ongoing") : []), ...(topics.has("works_completed") ? register("works_completed") : [])]));
  }

  if (sections.has("quality") && !summary) {
    const withProgress = (rows: Array<Record<string, unknown>>) => rows.map((finding) => {
      const progress = progressByFinding.get(value(finding, "id"));
      return { ...finding, details: { disposition: progress ? value(progress, "disposition") : "", progress_percent: progress ? value(progress, "progress_percent") : "0", inspected_at: progress ? value(progress, "inspected_at") : "" } };
    });
    if (topics.has("issues") || topics.has("ncr")) children.push(heading("Lessons learned / corrigerende standaard"), ...recordRows(lessonsLearned, "Nog geen issuegebonden lessons learned in deze periode."));
    if (topics.has("inspections")) children.push(heading("Inspecties"), ...recordRows(snapshot.inspections));
    if (topics.has("issues")) children.push(heading("Issue control en bevindingen"), ...recordRows(withProgress(issueFindings), "Geen issues in deze periode."));
    if (topics.has("ncr")) children.push(heading("NCR - formele afwijkingen"), ...recordRows(withProgress(ncrFindings), "Geen NCR in deze periode."));
  }
  if (!summary && sections.has("hse") && topics.has("hse")) children.push(heading("HSE-observaties en maatregelen"), ...recordRows(hseObservations, "Geen HSE-observatie in deze periode."));
  if (!summary && sections.has("hse") && topics.has("hse_incident")) children.push(heading("HSE-incidenten, near misses en werkstops"), ...recordRows(hseIncidents, "Geen HSE-incident in deze periode."));
  if (!summary && sections.has("environment")) children.push(heading("Milieu, social en housekeeping"), ...recordRows(register("environmental_report"), "Geen milieurapport of housekeepingobservatie in deze periode."));
  if (!summary && sections.has("actions") && topics.has("deadlines")) children.push(heading("Open deadlines en acties"), ...recordRows(snapshot.open_actions));
  if (!summary && sections.has("logistics") && topics.has("materials_delivery")) children.push(heading("Materialen en leveringen"), ...recordRows(register("delivery")));
  if (!summary && sections.has("logistics") && topics.has("delays")) children.push(heading("Vertragingen"), ...recordRows([...register("delay"), ...register("delay_report")]));
  if (!summary && sections.has("instructions") && topics.has("technical_instructions")) children.push(heading("Technische instructies"), ...recordRows([...register("technical_instruction"), ...register("site_instruction")]));
  if (!summary && sections.has("commercial") && topics.has("change_order")) children.push(heading("Change orders en meer-/minderwerk"), ...recordRows([...register("change_order"), ...register("variation")]));
  if (!summary && sections.has("communications") && topics.has("lessons_learned")) children.push(heading("Lessons learned"), ...recordRows(register("lessons_learned"), "Geen lessons learned in deze periode."));
  if (!summary && sections.has("communications") && topics.has("agreements_made")) children.push(heading("Afspraken, communicatie en besluiten"), ...recordRows([...register("agreement"), ...register("communication"), ...register("meeting")]));
  if (!summary && sections.has("requests")) children.push(heading("RFA, RFI en inspectieverzoeken"), ...recordRows([...register("rfa"), ...register("rfi"), ...register("inspection_request")]));
  if (!summary && sections.has("documents")) children.push(heading("Document control matrix"), ...recordRows(controlledDocuments, "Geen beheerde klantdocumenten in deze periode."));
  if (!summary && sections.has("boq")) children.push(heading("BOQ, voortgang en declaraties"), ...recordRows([...register("boq"), ...register("declaration"), ...register("cost")]));
  if (!summary && sections.has("visual") && topics.has("photos")) children.push(heading("Foto's en 360°-camerabeelden"), ...(options.photoMode && options.photoMode !== "none" && options.photos ? capturePhotos(snapshot.visual_captures, options) : recordRows(snapshot.visual_captures)));

  if (sections.has("buildings") && !summary) {
    buildings.forEach((building) => {
      const buildingId = value(building, "id");
      const buildingFindings = snapshot.findings.filter((item) => value(item, "building_id") === buildingId);
      const buildingInspections = snapshot.inspections.filter((item) => value(item, "building_id") === buildingId);
      const buildingRegisters = snapshot.register_entries.filter((item) => value(item, "building_id") === buildingId);
      const buildingVisuals = snapshot.visual_captures.filter((item) => value(item, "building_id") === buildingId);
      children.push(
        heading(`${value(building, "code")} · ${value(building, "name")}`),
        statTable([
          [buildingInspections.length, "Inspecties"],
          [buildingFindings.filter((item) => !["closed", "cancelled"].includes(value(item, "status"))).length, "Open issues"],
          [buildingRegisters.length, "Registerregels"],
          [buildingVisuals.length, "Visuele registraties"],
        ]),
        new Paragraph({ children: [new TextRun({ text: "Actuele inspecties en issuevoortgang", bold: true, size: 16 })], spacing: { before: 100 } }),
        ...recordRows([...buildingInspections, ...buildingFindings]),
        new Paragraph({ children: [new TextRun({ text: "Documenten, instructies en verzoeken", bold: true, size: 16 })], spacing: { before: 100 } }),
        ...recordRows(buildingRegisters),
      );
    });
  }

  if (structure?.responses && !summary) {
    children.push(heading(structureText.responses));
    if (!structure.responses.length) children.push(new Paragraph({ children: [new TextRun({ text: structureText.noResponses, italics: true, size: 16 })] }));
    for (const record of structure.responses) {
      children.push(new Paragraph({ children: [new TextRun({ text: `${record.code} · ${record.title}`, bold: true, size: 16 })], spacing: { before: 100 } }));
      for (const item of record.responses) {
        children.push(new Paragraph({ children: [new TextRun({ text: [item.at, structureText.action(item.action), item.by, item.organization].filter(Boolean).join(" · "), size: 15 }), ...(item.comments ? [new TextRun({ text: `\n${item.comments}`, color: "5A646C", size: 15 })] : [])], spacing: { after: 40 } }));
      }
    }
  }

  if (options.signoffLog?.length && !summary) {
    children.push(heading("Ondertekeningslog"));
    for (const entry of options.signoffLog) {
      children.push(new Paragraph({ children: [new TextRun({ text: `${entry.code} · ${entry.title}`, bold: true, size: 16 })], spacing: { before: 100 } }));
      for (const step of entry.history) {
        children.push(new Paragraph({ children: [new TextRun({ text: step.line, size: 15 }), ...(step.comments ? [new TextRun({ text: `
${step.comments}`, color: "5A646C", size: 15 })] : [])], spacing: { after: 40 } }));
      }
    }
  }

  children.push(
    heading("Ondertekening"),
    signatureBlock(periodSignatureRoles.map((role): [string, string, (string | null)?] => [role, "Nog niet ondertekend", null])),
  );

  return new Document({
    title: `${options.reportTitle ?? "Perioderapport"} ${projectName}`,
    creator: "CODECO N.V.",
    sections: [{ footers: { default: documentFooter("CODECO Supervisie · bron: centraal, rechten-gefilterd periodsnapshot") }, children }],
  });
}

export async function downloadPeriodReportDocx(snapshot: PeriodReportSnapshot, options: PeriodReportOptions = {}): Promise<void> {
  const logoBytes = await loadLogoImageBytes();
  const doc = buildPeriodReportDocxDocument(snapshot, options, logoBytes);
  const filename = `CODECO-${(options.reportTitle ?? "perioderapport").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${snapshot.period.start_date}-${snapshot.period.end_date}.docx`;
  await downloadDocxBlob(doc, filename);
}
