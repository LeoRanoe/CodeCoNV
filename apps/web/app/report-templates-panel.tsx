"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { Download, Eye, FileArchive, FileText, Loader2, Send, Upload, ClipboardCheck, FileCheck2, Paperclip, RefreshCw, Save, Ban, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent } from "react";
import JSZip from "jszip";
import { askConfirm, askText } from "@/app/ask-dialog";
import type { ReportBuilderSettings } from "@/app/report-builder-tools";
import { DocumentPreview } from "@/app/document-preview";
import { useLanguage } from "@/lib/i18n";
import { validAccessToken } from "@/lib/supabase/access-token";
import { reportTypes, reportTypeById, reportTypeName, sectionWords, defaultPeriodFor } from "@/lib/reports/v12/report-types.mjs";
import { reportPresetRange, reportPresets } from "@/lib/reports/report-builder.mjs";
import { selectableForms } from "@/lib/reports/v12/form-selection.mjs";
import { enqueueReport, flushReportQueue, queueKey, queuedOutputs, readQueue, type QueuedReport } from "@/lib/reports/v12/offline-queue.mjs";
import { userFacingError } from "@/lib/user-facing-error";

/**
 * Rapportsjablonen v1.2 §2: the report builder for the fixed Word/PDF templates. Type → default period, sections and
 * photos; quick periods or a free range, or one record for a per-record report; filters come from the Reports tab;
 * supervisor remarks per section; own Executive Summary and Narrative (§12.3) with the key figures beside them; and
 * the buttons Preview, Download Word / PDF / Excel, Export data for summary, Save as template and Publish to Client
 * Portal. Everything is made on the server from the same authorised selection (/api/reports/v12).
 */
export type ReportRecordOption = { id: string; code: string; title: string; form: string };
type Filters = Record<string, string | string[]>;
type Issue = { id: string; report_type: string; title: string; version: number; status: string; issued_at: string; issued_by_name: string | null; docx_file_id: string; pdf_file_id: string; docx_sha256: string; pdf_sha256: string; edited_word: { file_id: string; original_name: string } | null; portal_share_id: string | null };
type Summary = { title: string; fileName: string; sections: Array<{ id: string; number: number; title: string }>; ruleBasedText: Array<{ code: string; letter: string; text: string }>; keyFigures: Array<[string, string]> };

const presetLabels: Record<string, [string, string]> = { today: ["Today", "Vandaag"], yesterday: ["Yesterday", "Gisteren"], this_week: ["This week", "Deze week"], last_week: ["Last week", "Vorige week"], this_month: ["This month", "Deze maand"], last_month: ["Last month", "Vorige maand"] };

/** Pasted HTML (Word, a browser, a chat) as plain text that keeps paragraphs, bullets and bold (**…**). */
export function htmlToOwnText(html: string) {
  const document = new DOMParser().parseFromString(html, "text/html");
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").replace(/\s+/g, " ");
    if (!(node instanceof HTMLElement)) return "";
    const inner = [...node.childNodes].map(walk).join("");
    const tag = node.tagName.toLowerCase();
    if (tag === "b" || tag === "strong" || (node.style.fontWeight && Number(node.style.fontWeight) >= 600)) return inner.trim() ? `**${inner.trim()}**` : "";
    if (tag === "li") return `\n- ${inner.trim()}`;
    if (["p", "div", "h1", "h2", "h3", "h4", "ul", "ol", "br"].includes(tag)) return `\n${inner.trim()}\n`;
    return inner;
  };
  return walk(document.body).replace(/\n{3,}/g, "\n\n").replace(/\*\*\s*\*\*/g, "").trim();
}

/** An uploaded .docx or .txt as own text (paragraphs, bullets, bold). */
async function fileToOwnText(file: File) {
  if (/\.txt$/i.test(file.name)) return (await file.text()).replace(/\r\n/g, "\n");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new Error("This is not a Word file.");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  return [...doc.getElementsByTagNameNS(ns, "p")].map((paragraph) => {
    const bullet = paragraph.getElementsByTagNameNS(ns, "numPr").length > 0;
    const text = [...paragraph.getElementsByTagNameNS(ns, "r")].map((run) => {
      const value = [...run.getElementsByTagNameNS(ns, "t")].map((node) => node.textContent ?? "").join("");
      const bold = run.getElementsByTagNameNS(ns, "b").length > 0;
      return bold && value.trim() ? `**${value}**` : value;
    }).join("");
    return text.trim() ? `${bullet ? "- " : ""}${text}` : "";
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function ReportTemplatesPanel({ client, projectId, today, filters, filterText, onTemplateSaved, forms, records, clientParties, canEdit, canPublish, menuType, applied }: {
  client: SupabaseClient;
  projectId: string;
  today: string;
  filters: Filters;
  /** The filters in words, for the line above the download buttons; empty means nothing is filtered. */
  filterText: string;
  onTemplateSaved: () => void;
  /** G07: the forms ticked under "Include in this report"; absent means every form. */
  forms?: string[];
  records: ReportRecordOption[];
  clientParties: Array<{ id: string; name: string }>;
  /** Issuing a version and saving a template write to the project; making and downloading a report does not. */
  canEdit: boolean;
  canPublish: boolean;
  /** Daily, Weekly or Monthly report in the menu; a new choice there switches the type and keeps what was typed. */
  menuType: string;
  /** The template that was chosen last; what belongs to this report comes back with it. */
  applied: { settings: ReportBuilderSettings } | null;
}) {
  const { text, locale } = useLanguage();
  const [typeId, setTypeId] = useState(menuType);
  const type = reportTypeById(typeId) ?? reportTypes[0];
  const [period, setPeriod] = useState(() => defaultPeriodFor(type, today));
  const [recordId, setRecordId] = useState("");
  const [sections, setSections] = useState<string[]>(type.sections.map((section) => section.id));
  const [photoMode, setPhotoMode] = useState<string>(type.photoLimit.mode === "large" ? "large" : type.photoLimit.mode === "none" ? "none" : "thumbnails");
  const [maxPhotosPerRecord, setMaxPhotosPerRecord] = useState<number>(type.photoLimit.perRecord || 6);
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  const [ownSummary, setOwnSummary] = useState("");
  const [ownNarrative, setOwnNarrative] = useState("");
  const [anonymize, setAnonymize] = useState(false);
  const [withoutPhotos, setWithoutPhotos] = useState(false);
  const [publishParty, setPublishParty] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  /** The button row the error belongs to, so it is shown there. */
  const [errorAt, setErrorAt] = useState<"main" | "own" | "data" | "issue" | "issued">("main");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [online, setOnline] = useState(true);
  const [projectLanguage, setProjectLanguage] = useState<"en" | "nl">("en");
  const [chosenLanguage, setLanguage] = useState<"en" | "nl" | null>(null);
  const language = chosenLanguage ?? projectLanguage;
  // The project's own setting is where the choice starts; a choice made here meanwhile stays.
  useEffect(() => {
    let alive = true;
    void client.from("project_settings").select("language:report_template_settings->>language").eq("project_id", projectId).maybeSingle().then((result) => {
      if (alive && (result.data as { language?: string | null } | null)?.language === "nl") setProjectLanguage("nl");
    });
    return () => { alive = false; };
  }, [client, projectId]);
  /** The issue an edited Word file is being sent for. */
  const [attaching, setAttaching] = useState("");
  const previewRef = useRef<HTMLDivElement>(null);
  const [retryBody, setRetryBody] = useState<Record<string, unknown> | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  useEffect(() => { if (previewUrl) previewRef.current?.scrollIntoView({ block: "start" }); }, [previewUrl]);
  // G06: the account the queue belongs to (read from the stored session, so it is known offline too).
  const [userId, setUserId] = useState("");
  const [queued, setQueued] = useState<QueuedReport[]>([]);
  useEffect(() => {
    let alive = true;
    void client.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const id = data.session?.user.id ?? "";
      setUserId(id);
      setQueued(id ? readQueue(localStorage, queueKey(id, projectId)) : []);
    });
    return () => { alive = false; };
  }, [client, projectId]);

  const chooseType = (id: string) => {
    const next = reportTypeById(id) ?? reportTypes[0];
    setTypeId(next.id);
    setPeriod(defaultPeriodFor(next, today));
    setSections(next.sections.map((section) => section.id));
    setPhotoMode(next.photoLimit.mode === "large" ? "large" : next.photoLimit.mode === "none" ? "none" : "thumbnails");
    setMaxPhotosPerRecord(next.photoLimit.perRecord || 6);
    setRecordId("");
    setSummary(null);
  };
  const [shownMenuType, setShownMenuType] = useState(menuType);
  if (shownMenuType !== menuType) {
    setShownMenuType(menuType);
    if (typeId !== menuType) chooseType(menuType);
  }
  const [shownTemplate, setShownTemplate] = useState<typeof applied>(null);
  if (shownTemplate !== applied) {
    setShownTemplate(applied);
    const saved = applied?.settings;
    if (saved?.v12 && reportTypeById(saved.reportChoice)) {
      chooseType(saved.reportChoice);
      setSections(saved.v12.sections);
      setMaxPhotosPerRecord(saved.v12.maxPhotosPerRecord);
      setLanguage(saved.v12.language);
      setAnonymize(saved.v12.anonymize);
      if (saved.photoMode) setPhotoMode(saved.photoMode);
    } else if (!applied && (shownTemplate?.settings.v12 || typeId !== menuType)) {
      // The menu let go of the template: the type, period and sections it brought go with it.
      chooseType(menuType);
    }
  }
  const typeRecords = useMemo(() => records.filter((record) => type.record && (type.form === "any" || record.form === type.form)), [records, type]);

  const request = useCallback((output: string, extra: Record<string, unknown> = {}) => ({
    projectId, type: type.id, output,
    ...(type.record ? { recordId } : { period }),
    options: {
      sections, photoMode, maxPhotosPerRecord, remarks: Object.fromEntries(Object.entries(remarks).filter(([, value]) => value.trim())),
      ownText: { executiveSummary: ownSummary, narrative: ownNarrative }, filters, anonymize, includePhotos: !withoutPhotos, language,
      ...(forms ? { forms } : {}),
    },
    ...extra,
  }), [projectId, type, recordId, period, sections, photoMode, maxPhotosPerRecord, remarks, ownSummary, ownNarrative, filters, forms, anonymize, withoutPhotos, language]);

  const call = useCallback(async (body: Record<string, unknown>) => {
    const token = await validAccessToken(client);
    const response = await fetch("/api/reports/v12", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error ?? text("The report could not be made.", "Het rapport kon niet worden gemaakt."));
    }
    return response;
  }, [client, text]);

  const save = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const fileName = (response: Response, fallback: string) => /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? fallback;

  const fetchIssues = useCallback(() => client.from("report_issues").select("id,report_type,title,version,status,issued_at,issued_by_name,docx_file_id,pdf_file_id,docx_sha256,pdf_sha256,edited_word,portal_share_id").eq("project_id", projectId).order("issued_at", { ascending: false }).limit(20), [client, projectId]);
  const applyIssues = useCallback((result: Awaited<ReturnType<typeof fetchIssues>>) => { if (!result.error) setIssues((result.data ?? []) as Issue[]); }, []);
  const loadIssues = useCallback(async () => applyIssues(await fetchIssues()), [fetchIssues, applyIssues]);
  useEffect(() => { let alive = true; void fetchIssues().then((result) => { if (alive) applyIssues(result); }); return () => { alive = false; }; }, [fetchIssues, applyIssues]);

  /** A stored file (frozen issue or background result) through the normal file route, with the user's rights. */
  const downloadStored = useCallback(async (fileId: string, name: string) => {
    const token = await validAccessToken(client);
    const response = await fetch(`/api/storage/files/${fileId}?download=1`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(text("The file could not be downloaded.", "Het bestand kon niet worden gedownload."));
    save(await response.blob(), name);
  }, [client, text]);
  const downloadIssued = (fileId: string, name: string) => {
    setError("");
    setErrorAt("issued");
    void downloadStored(fileId, name).catch((failure) => setError(userFacingError(failure, text)));
  };

  /** §10 Wachtrij: follow a background job until it is ready (or failed), then hand over its files. */
  const follow = useCallback(async (jobId: string, body: Record<string, unknown>): Promise<{ status: "done" | "failed"; error?: string }> => {
    const started = Date.now();
    let misses = 0;
    for (;;) {
      const row = await client.from("report_generation_jobs").select("status,result,failure_reason").eq("id", jobId).maybeSingle();
      const job = row.data as { status: string; result: { files?: Array<{ id: string; name: string }>; issue?: { version: number }; warning?: string } | null; failure_reason: string | null } | null;
      if (job?.status === "done") {
        for (const file of job.result?.files ?? []) await downloadStored(file.id, file.name);
        if (job.result?.issue) { setMessage(text(`Ready: issued as version ${job.result.issue.version}${body.publishToPartyId ? " and published to the client portal" : ""}.`, `Klaar: uitgegeven als versie ${job.result.issue.version}${body.publishToPartyId ? " en gepubliceerd in het opdrachtgeversportaal" : ""}.`)); await loadIssues(); }
        else setMessage(job.result?.warning || text("Ready.", "Klaar."));
        setRetryBody(null);
        return { status: "done" };
      }
      if (job?.status === "failed") { const reason = job.failure_reason ? userFacingError(new Error(job.failure_reason), text) : text("The report failed.", "Het rapport is mislukt."); setError(reason); setRetryBody(body); setMessage(""); return { status: "failed", error: reason }; }
      // Trying again asks for the same job, so a report that is ready by then is handed over and never made twice.
      misses = job ? 0 : misses + 1;
      if (misses >= 5) {
        setRetryBody(body);
        throw new Error(text("The status of the report could not be read. Try again.", "De status van het rapport kon niet worden gelezen. Probeer het opnieuw."));
      }
      // The server stops a job after 5 minutes; from then on the same request may be claimed again.
      if (Date.now() - started > 330_000) {
        const reason = text("The report was not ready after 5 minutes. Try again.", "Het rapport was na 5 minuten niet klaar. Probeer het opnieuw.");
        setError(reason);
        setRetryBody(body);
        setMessage("");
        return { status: "failed", error: reason };
      }
      setMessage(text(`The report is being made in the background (${Math.round((Date.now() - started) / 1000)} s). You can keep working.`, `Het rapport wordt op de achtergrond gemaakt (${Math.round((Date.now() - started) / 1000)} s). Je kunt doorwerken.`));
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }, [client, downloadStored, loadIssues, text]);

  /** §3 Offline: without a connection the request waits; it is made as soon as the tablet is online again. */
  const perform = useCallback(async (label: string, output: string, extra: Record<string, unknown> = {}, queued = false) => {
    // Heavy work (a monthly report file, any issue or publication) runs as a background job with a visible status.
    const background = output === "issue" || (type.id === "monthly" && ["pdf", "docx", "xlsx", "zip"].includes(output));
    const body = request(output, background ? { idempotencyKey: crypto.randomUUID(), ...extra, background: true } : extra);
    setErrorAt(label === "summary" ? "own" : label === "zip" ? "data" : label === "issue" ? "issue" : "main");
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      // G06: a file or an issue waits on this device, for this account and project, as a background job with its key.
      if (!queuedOutputs.includes(output) || !userId) { setError(text("A preview needs a connection.", "Een voorbeeld heeft verbinding nodig.")); return; }
      enqueueReport(localStorage, { userId, projectId, label, body: { ...body, ...extra } });
      setQueued(readQueue(localStorage, queueKey(userId, projectId)));
      setError("");
      setMessage(text("The report is made as soon as there is a connection", "Rapport wordt gemaakt zodra er verbinding is"));
      return;
    }
    setBusy(label);
    setError("");
    setMessage(text("The report is being made on the server…", "Het rapport wordt op de server gemaakt…"));
    try {
      const response = await call(body);
      if (background) { const payload = await response.json(); setBusy(""); await follow(payload.job.id, body); return; }
      const warning = response.headers.get("x-report-warning");
      if (output === "summary") setSummary(await response.json());
      else if (output === "preview") { const url = URL.createObjectURL(await response.blob()); setPreviewUrl((old) => { if (old) URL.revokeObjectURL(old); return url; }); }
      else if (output === "issue") { const payload = await response.json(); setMessage(text(`Issued as version ${payload.issue.version}${extra.publishToPartyId ? " and published to the client portal" : ""}.`, `Uitgegeven als versie ${payload.issue.version}${extra.publishToPartyId ? " en gepubliceerd in het opdrachtgeversportaal" : ""}.`)); return; }
      else save(await response.blob(), fileName(response, `report.${output}`));
      setMessage(warning ? warning : queued ? text("The queued report is ready.", "Het wachtende rapport is klaar.") : text("Ready.", "Klaar."));
    } catch (failure) {
      setError(userFacingError(failure, text));
      setMessage("");
    } finally {
      setBusy("");
    }
  }, [request, call, text, type.id, follow, userId, projectId]);

  const retry = async () => {
    if (!retryBody) return;
    setError("");
    try { const response = await call(retryBody); const payload = await response.json(); await follow(payload.job.id, retryBody); } catch (failure) { setError(userFacingError(failure, text)); setMessage(""); }
  };
  const attachEdited = async (issue: Issue, file: File | undefined) => {
    if (!file) return;
    setErrorAt("issued");
    setError("");
    setMessage("");
    setAttaching(issue.id);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";
      for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
      const result = await client.rpc("attach_edited_word", { p_issue_id: issue.id, p_file_name: file.name, p_docx_base64: btoa(binary), p_note: null });
      if (result.error) throw result.error;
      setMessage(text("The edited Word file is attached to this issue (not the official version).", "Het aangepaste Word-bestand is bij deze uitgave gevoegd (niet de officiële versie)."));
      await loadIssues();
    } catch (failure) {
      setError(userFacingError(failure, text));
    } finally {
      setAttaching("");
    }
  };
  /** The chosen file; the field is emptied, so choosing the same file again counts as a choice. */
  const takeFile = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = "";
    return file;
  };
  const publishToClient = async () => {
    const party = clientParties.find((item) => item.id === publishParty);
    if (!party || !await askConfirm({ title: text(`Publish to ${party.name}?`, `Publiceren voor ${party.name}?`), note: text("The client can open this report straight away.", "De opdrachtgever kan dit rapport meteen openen."), action: text("Publish", "Publiceren") })) return;
    await perform("issue", "issue", { publishToPartyId: party.id });
  };
  const withdraw = async (issue: Issue) => {
    const [reason] = await askText({ title: text("Withdraw this report issue?", "Deze rapportuitgave intrekken?"), action: text("Withdraw", "Intrekken"), danger: true, fields: [{ label: text("Reason for withdrawing this issue", "Reden om deze uitgave in te trekken"), minimum: 3 }] }) ?? [];
    if (!reason) return;
    setErrorAt("issued");
    const result = await client.rpc("withdraw_report_issue", { p_issue_id: issue.id, p_reason: reason });
    if (result.error) setError(userFacingError(result.error, text)); else await loadIssues();
  };

  /** G06: works through this account's queue for this project; an item leaves it only once its file was handed over. */
  const flushQueue = useCallback(async () => {
    if (!userId || !navigator.onLine) return;
    setErrorAt("main");
    const result = await flushReportQueue({
      storage: localStorage, userId, projectId,
      submit: async (body) => {
        const response = await call(body);
        const payload = await response.json();
        return { jobId: String(payload.job.id) };
      },
      followJob: (jobId, item) => follow(jobId, item.body),
      onChange: setQueued,
    });
    if (result.done) setMessage(text("The queued report is ready.", "Het wachtende rapport is klaar."));
  }, [userId, projectId, call, follow, text]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    const flush = () => { update(); void flushQueue(); };
    window.addEventListener("online", flush);
    window.addEventListener("offline", update);
    // On start too: a request queued before a reload is resumed (after the first render).
    const start = window.setTimeout(flush, 0);
    return () => { window.clearTimeout(start); window.removeEventListener("online", flush); window.removeEventListener("offline", update); };
  }, [flushQueue]);

  const pasteInto = (setter: (value: string) => void, current: string) => (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const html = event.clipboardData.getData("text/html");
    if (!html) return;
    event.preventDefault();
    const target = event.currentTarget;
    const pasted = htmlToOwnText(html);
    setter(`${current.slice(0, target.selectionStart)}${pasted}${current.slice(target.selectionEnd)}`.slice(0, 10_000));
  };
  const upload = (setter: (value: string) => void) => async (file: File | undefined) => {
    if (!file) return;
    setErrorAt("own");
    setError("");
    try { setter((await fileToOwnText(file)).slice(0, 10_000)); } catch (failure) { setError(userFacingError(failure, text)); }
  };

  const saveTemplate = async () => {
    const [name] = await askText({ title: text("Save as template", "Opslaan als sjabloon"), action: text("Save", "Opslaan"), fields: [{ label: text("Template name", "Naam van het sjabloon"), value: reportTypeName(type, text("en", "nl")), minimum: 2 }] }) ?? [];
    if (!name) return;
    setErrorAt("main");
    setError("");
    setMessage("");
    const saved = await client.from("report_templates").select("id,name").eq("project_id", projectId);
    if (saved.error) { setError(userFacingError(saved.error, text)); return; }
    const existing = saved.data.find((template) => template.name.toLowerCase() === name.toLowerCase());
    if (existing && !await askConfirm({ title: text(`Replace the template ${existing.name}?`, `Sjabloon ${existing.name} vervangen?`), action: text("Replace", "Vervangen"), danger: true })) return;
    // G05/G07: the template keeps everything the scheduled report needs to be the same report as this one.
    const settings = { reportChoice: type.id, forms: forms ?? [], preset: type.period ?? "custom", label: type.label, filter: filters, photoMode, v12: { sections, maxPhotosPerRecord, language, anonymize, ...(forms ? { forms } : {}) } };
    const result = existing
      ? await client.from("report_templates").update({ settings }).eq("id", existing.id).select("id").single()
      : await client.from("report_templates").insert({ project_id: projectId, name, settings });
    if (result.error) { setError(userFacingError(result.error, text)); return; }
    setMessage(text("Template saved. You can choose it under Schedules.", "Sjabloon opgeslagen. Je kunt het kiezen onder Planning."));
    onTemplateSaved();
  };

  const issueStatus: Record<string, string> = { issued: text("Issued", "Uitgegeven"), superseded: text("Superseded", "Vervangen"), withdrawn: text("Withdrawn", "Ingetrokken") };
  const issueTone: Record<string, string> = { issued: "ui-status-badge ui-status-badge--green", superseded: "ui-status-badge portal-badge-neutral", withdrawn: "ui-status-badge ui-status-badge--red" };
  const ready = type.record ? Boolean(recordId) : Boolean(period.start && period.end && period.end >= period.start);
  const disabled = Boolean(busy) || !ready;
  // One record is a report of its own: the filters and the chosen forms do not apply to it.
  const formCount = selectableForms.length;
  const canSendToClient = canEdit && canPublish && clientParties.length > 0;
  const limited = !type.record && Boolean(filterText || (forms && forms.length < formCount));
  const errorFor = (at: typeof errorAt) => error && errorAt === at ? <p className="operation-alert error" role="alert">{error}</p> : null;
  return (
    <section className="ui-panel report-templates-v12" data-report-templates-v12 aria-label={text("Report templates", "Rapportsjablonen")}>
      <div className="period-report-copy"><h2>{text("Ready-made report", "Kant-en-klaar rapport")}</h2></div>
      {!online ? <p className="form-helper" role="status">{text("No connection. Choose a download and the report is made once you are online.", "Geen verbinding. Kies een download en het rapport wordt gemaakt zodra je online bent.")}</p> : null}
      {queued.length ? (
        <div className="report-offline-queue" data-report-queue={queued.length}>
          <strong>{text(`${queued.length} report request(s) waiting on this device`, `${queued.length} rapportverzoek(en) wachten op dit apparaat`)}</strong>
          <ul>
            {queued.map((item) => (
              <li key={item.id} data-report-queued={item.body.output}>
                <span>{reportTypeById(String(item.body.type)) ? reportTypeName(reportTypeById(String(item.body.type)), text("en", "nl")) : String(item.body.type)} · {String(item.body.output).toUpperCase()} · {new Date(item.queuedAt).toLocaleString(locale, { timeZone: "America/Paramaribo", dateStyle: "short", timeStyle: "short" })}{item.jobId ? ` · ${text("being made", "wordt gemaakt")}` : ""}</span>
                {item.lastError ? <small>{item.lastError}</small> : null}
              </li>
            ))}
          </ul>
          {online ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => void flushQueue()} data-report-queue-retry><RefreshCw size={15} aria-hidden="true" /> {text("Try again now", "Nu opnieuw proberen")}</button> : null}
        </div>
      ) : null}
      <h3>{type.record ? text("1. Which record?", "1. Welke registratie?") : text("1. Which period?", "1. Welke periode?")}</h3>
      <strong>{reportTypeName(type, text("en", "nl"))}</strong>
      {type.record ? (
        <label className="form-field"><span>{text("Record", "Registratie")}</span>
          <select value={recordId} onChange={(event) => setRecordId(event.target.value)} data-report-record>
            <option value="">{typeRecords.length ? text("Choose a record", "Kies een registratie") : text("No records of this form", "Geen registraties van dit formulier")}</option>
            {typeRecords.map((record) => <option key={record.id} value={record.id}>{record.code} · {record.title}</option>)}
          </select>
        </label>
      ) : (
        <>
          <div className="form-grid-2">
            <label className="form-field"><span>{text("From", "Van")}</span><input type="date" value={period.start} max={period.end} onChange={(event) => setPeriod({ ...period, start: event.target.value })} /></label>
            <label className="form-field"><span>{text("Through", "Tot en met")}</span><input type="date" value={period.end} min={period.start} onChange={(event) => setPeriod({ ...period, end: event.target.value })} /></label>
          </div>
        </>
      )}
      <h3>{canSendToClient ? text("2. For whom?", "2. Voor wie?") : text("2. In which language?", "2. In welke taal?")}</h3>
      <div className="form-grid-2">
        {canSendToClient ? (
          <label className="form-field"><span>{text("Client", "Opdrachtgever")}</span>
            <select value={publishParty} onChange={(event) => setPublishParty(event.target.value)}>
              <option value="">{text("Only for myself", "Alleen voor mijzelf")}</option>
              {clientParties.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
            </select>
          </label>
        ) : null}
        <label className="form-field"><span>{text("Report language", "Rapporttaal")}</span>
          <select value={language} onChange={(event) => { setLanguage(event.target.value as "en" | "nl"); }} data-report-language>
            <option value="en">English</option><option value="nl">Nederlands</option>
          </select>
        </label>
      </div>
      <h3>{text("3. Make the report", "3. Rapport maken")}</h3>
      {limited ? (
        <p className="form-helper report-limited" data-report-limited>
          <span>{text("Limited to", "Beperkt tot")}: {filterText ? `${filterText}. ` : ""}{forms ? text(`${forms.length} of ${formCount} forms.`, `${forms.length} van ${formCount} formulieren.`) : ""}</span>
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => {
            const own = document.querySelector<HTMLDetailsElement>(".period-report-own");
            if (!own) return;
            own.open = true;
            own.scrollIntoView({ block: "start" });
          }}><SlidersHorizontal size={15} aria-hidden="true" /> {text("Change", "Wijzigen")}</button>
        </p>
      ) : null}
      <div className="report-templates-actions">
        <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled} onClick={() => void perform("preview", "preview")} data-report-preview-pdf><Eye size={15} />{text("Preview", "Voorbeeld")}</button>
        <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={disabled} onClick={() => void perform("docx", "docx")} data-report-word><Download size={15} />{text("Download Word", "Word downloaden")}</button>
        <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled} onClick={() => void perform("pdf", "pdf")} data-report-pdf><Download size={15} />{text("Download PDF", "PDF downloaden")}</button>
      </div>
      {canSendToClient && publishParty ? (
        <div className="report-templates-actions">
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled} onClick={() => void publishToClient()} data-report-publish><Send size={15} />{text("Publish to client portal", "Publiceren naar opdrachtgeversportaal")}</button>
        </div>
      ) : null}
      {errorFor("main")}
      {errorFor("issue")}
      {busy ? <p className="form-helper" role="status"><Loader2 size={14} className="spin" /> {message}</p> : message ? <p className="form-helper" role="status">{message}</p> : null}
      {retryBody ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => void retry()} data-report-retry><RefreshCw size={15} aria-hidden="true" /> {text("Try again", "Opnieuw proberen")}</button> : null}
      {/* The preview draws the PDF's own pages with pdf.js: a PDF in an iframe stays blank on Android Chrome, shows part of
          the first page on an iPad and is blocked by the CSP's object-src. */}
      {previewUrl ? (
        <div className="report-preview-open" ref={previewRef}>
          <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => setPreviewUrl((old) => { URL.revokeObjectURL(old); return ""; })}><X size={15} aria-hidden="true" /> {text("Close preview", "Voorbeeld sluiten")}</button>
          <section className="report-preview-pdf" aria-label={text("Report preview (PDF)", "Voorbeeld van het rapport (PDF)")} data-report-preview><DocumentPreview key={previewUrl} url={previewUrl} mimeType="application/pdf" title="report-preview.pdf" /></section>
        </div>
      ) : null}
      <details className="report-fold" data-report-fold>
        <summary><SlidersHorizontal size={16} aria-hidden="true" /> {text("More choices", "Meer keuzes")}</summary>
        <div className="report-fold-body">
      <label className="form-field"><span>{text("Report type", "Rapporttype")}</span>
        <select value={type.id} onChange={(event) => chooseType(event.target.value)} data-report-type>
          {reportTypes.map((item) => <option key={item.id} value={item.id}>{reportTypeName(item, text("en", "nl"))}</option>)}
        </select>
      </label>
      {type.record ? null : (
        <div className="report-presets" role="group" aria-label={text("Quick periods", "Snelle periodes")}>
          {(reportPresets as string[]).map((preset) => <button key={preset} className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setPeriod(reportPresetRange(preset, today))}>{text(...presetLabels[preset])}</button>)}
        </div>
      )}
      {forms && !type.record ? (
        <p className="form-helper" data-report-forms={forms.length}>{forms.length
          ? text(`Forms in this report: ${forms.length} of ${formCount}, as ticked under "Include in this report". Sections without a ticked form are left out.`, `Formulieren in dit rapport: ${forms.length} van ${formCount}, zoals aangevinkt onder "Opnemen in dit rapport". Onderdelen zonder aangevinkt formulier vervallen.`)
          : text("No forms are ticked under \"Include in this report\": the report holds only the summary, the weather and the sign-off.", "Er zijn geen formulieren aangevinkt onder \"Opnemen in dit rapport\": het rapport bevat alleen de samenvatting, het weer en de ondertekening.")}</p>
      ) : null}
      <fieldset className="report-source-checklist" data-report-sections>
        <legend>{text("Sections", "Onderdelen")}</legend>
        {type.sections.filter((section) => section.id !== "signature").map((section) => (
          <label key={section.id}><input type="checkbox" checked={sections.includes(section.id)} onChange={() => setSections((current) => current.includes(section.id) ? current.filter((id) => id !== section.id) : type.sections.map((item) => item.id).filter((id) => id === section.id || current.includes(id)))} /><span>{sectionWords(type, section, text("en", "nl")).title}</span></label>
        ))}
      </fieldset>
      <div className="form-grid-2">
        <label className="form-field"><span>{text("Photos", "Foto's")}</span>
          <select value={photoMode} onChange={(event) => setPhotoMode(event.target.value)}>
            <option value="none">{text("None", "Geen")}</option><option value="thumbnails">{text("Thumbnails", "Miniaturen")}</option><option value="large">{text("Large", "Groot")}</option>
          </select>
        </label>
        <label className="form-field"><span>{text("Max. photos per record", "Max. foto's per registratie")}</span><input type="number" min={0} max={type.photoLimit.perRecord || 50} value={maxPhotosPerRecord} onChange={(event) => setMaxPhotosPerRecord(Number(event.target.value))} /></label>
      </div>
      <details className="report-remarks">
        <summary>{text("Supervisor remark per section (max. 1,000 characters)", "Opmerking supervisor per sectie (max. 1.000 tekens)")}</summary>
        {type.sections.filter((section) => section.id !== "signature" && sections.includes(section.id)).map((section) => (
          <label key={section.id} className="form-field"><span>{sectionWords(type, section, text("en", "nl")).title}</span><textarea maxLength={1000} rows={2} value={remarks[section.id] ?? ""} onChange={(event) => setRemarks({ ...remarks, [section.id]: event.target.value })} /></label>
        ))}
      </details>
      {type.ownText ? (
        <div className="report-own-text" data-report-own-text>
          <label className="form-field"><span>{text("Executive Summary (own text)", "Samenvatting (eigen tekst)")} · {ownSummary.length}/{text("10,000", "10.000")}</span>
            <textarea rows={6} maxLength={10_000} value={ownSummary} onChange={(event) => setOwnSummary(event.target.value)} onPaste={pasteInto(setOwnSummary, ownSummary)} placeholder={text("Empty = the standard text", "Leeg = de standaardtekst")} data-own-summary />
          </label>
          <label className="ui-button ui-button--quiet ui-button--md"><Upload size={15} />{text("Upload .docx or .txt", ".docx of .txt uploaden")}<input type="file" accept=".docx,.txt" className="sr-only" onChange={(event) => void upload(setOwnSummary)(takeFile(event.target))} /></label>
          <label className="form-field"><span>{text("Narrative (own text)", "Toelichting (eigen tekst)")} · {ownNarrative.length}/{text("10,000", "10.000")}</span>
            <textarea rows={4} maxLength={10_000} value={ownNarrative} onChange={(event) => setOwnNarrative(event.target.value)} onPaste={pasteInto(setOwnNarrative, ownNarrative)} placeholder={text("Empty = not shown", "Leeg = niet getoond")} data-own-narrative />
          </label>
          <label className="ui-button ui-button--quiet ui-button--md"><Upload size={15} />{text("Upload .docx or .txt", ".docx of .txt uploaden")}<input type="file" accept=".docx,.txt" className="sr-only" onChange={(event) => void upload(setOwnNarrative)(takeFile(event.target))} /></label>
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled} onClick={() => void perform("summary", "summary")}><ClipboardCheck size={15} aria-hidden="true" /> {text("Check figures and default text", "Cijfers en standaardtekst nalopen")}</button>
          {errorFor("own")}
          {summary ? (
            <div className="report-own-text-check" data-report-check>
              <table><tbody>{summary.keyFigures.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody></table>
              <div>
                <p className="form-helper">{text("Rule-based text (used when the own text is empty)", "Standaardtekst (gebruikt als de eigen tekst leeg is)")}</p>
                <p>{summary.ruleBasedText.map((sentence) => sentence.text).join(" ")}</p>
                {ownSummary.trim() ? <><p className="form-helper">{text("Own text (replaces the default)", "Eigen tekst (vervangt de standaard)")}</p><p style={{ whiteSpace: "pre-wrap" }}>{ownSummary}</p></> : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="report-templates-actions">
        <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled} onClick={() => void perform("xlsx", "xlsx")} data-report-excel><Download size={15} />{text("Download Excel", "Excel downloaden")}</button>
        {canEdit ? <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={Boolean(busy)} onClick={() => void saveTemplate()}><Save size={15} aria-hidden="true" /> {text("Save as template", "Opslaan als sjabloon")}</button> : null}
        {canEdit ? (
          <span data-report-issue>
            <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled} onClick={() => void perform("issue", "issue")}><FileCheck2 size={15} aria-hidden="true" /> {text("Issue version (Word + PDF)", "Definitieve versie maken (Word + PDF)")}</button>
          </span>
        ) : null}
      </div>
      <div className="report-templates-actions report-data-package">
        <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled} onClick={() => void perform("zip", "zip")} data-report-zip><FileArchive size={15} />{text("Export data for summary", "Gegevens exporteren voor samenvatting")}</button>
        <label><input type="checkbox" checked={withoutPhotos} onChange={(event) => setWithoutPhotos(event.target.checked)} /> {text("Data package without photos", "Datapakket zonder foto's")}</label>
        <label><input type="checkbox" checked={anonymize} onChange={(event) => setAnonymize(event.target.checked)} /> {text("Anonymise names (role + number)", "Namen anonimiseren (rol + nummer)")}</label>
      </div>
      {errorFor("data")}
        </div>
      </details>
      {issues.length ? (
        <details className="report-issues" data-report-issues>
          <summary>{text("Issued versions", "Uitgegeven versies")}</summary>
          {errorFor("issued")}
          <table>
            <thead><tr><th>{text("Report", "Rapport")}</th><th>{text("Version", "Versie")}</th><th>{text("Status", "Status")}</th><th>{text("Issued", "Uitgegeven")}</th><th>{text("Files", "Bestanden")}</th></tr></thead>
            <tbody>{issues.map((issue) => (
              <tr key={issue.id} data-issue-version={issue.version}>
                <td>{issue.title}</td><td>v{issue.version}</td><td><span className={issueTone[issue.status] ?? issueTone.superseded}>{issueStatus[issue.status] ?? issue.status}</span>{issue.portal_share_id ? ` · ${text("Client portal", "Opdrachtgeversportaal")}` : ""}</td>
                <td>{new Date(issue.issued_at).toLocaleString(locale, { timeZone: "America/Paramaribo", dateStyle: "short", timeStyle: "short" })} · {issue.issued_by_name ?? ""}</td>
                <td>
                  <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => downloadIssued(issue.pdf_file_id, `v${issue.version}.pdf`)} title={`SHA-256 ${issue.pdf_sha256}`}><Download size={15} aria-hidden="true" /> PDF</button>
                  <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => downloadIssued(issue.docx_file_id, `v${issue.version}.docx`)} title={`SHA-256 ${issue.docx_sha256}`}><Download size={15} aria-hidden="true" /> Word</button>
                  {issue.edited_word ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => downloadIssued(issue.edited_word!.file_id, issue.edited_word!.original_name)}><FileText size={15} aria-hidden="true" /> {text("Edited Word (not official)", "Aangepast Word (niet officieel)")}</button> : null}
                  {canEdit && issue.status !== "withdrawn" ? <label className="ui-button ui-button--quiet ui-button--md" aria-busy={attaching === issue.id}>{attaching === issue.id ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Paperclip size={15} aria-hidden="true" />} {attaching === issue.id ? text("Sending…", "Versturen…") : text("Attach edited Word", "Aangepast Word bijvoegen")}<input type="file" accept=".docx" className="sr-only" disabled={Boolean(attaching)} onChange={(event) => void attachEdited(issue, takeFile(event.target))} /></label> : null}
                  {canEdit && issue.status !== "withdrawn" ? <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => void withdraw(issue)}><Ban size={15} aria-hidden="true" /> {text("Withdraw", "Intrekken")}</button> : null}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </details>
      ) : null}
    </section>
  );
}
