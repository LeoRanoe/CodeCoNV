"use client";

import { ArrowRight, Camera, PenLine, X, ArrowLeft, Check, FileText, Replace, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BuildingMultiPicker, resolveDefaultBuildingId, type BuildingOption } from "@/app/building-picker";
import { appendDictation, DictateButton } from "@/app/dictate-button";
import { ModalLayer } from "@/app/forms/modal-layer";
import { RecordFormSection, RecordFormShell } from "@/app/forms/record-form-shell";
import { useSignedSubmit } from "@/app/forms/sign-submit";
import { formIcons } from "@/app/forms/form-icons";
import { PhotoEvidenceList, toPhotoEvidence, type PhotoEvidence } from "@/app/photo-evidence";
import { SignatureField, type HandwrittenSignature } from "@/app/signature-pad";
import { SketchPad } from "@/app/sketch-pad";
import { useLanguage } from "@/lib/i18n";
import type { DailyCloseoutAnswers, ProjectStartAnswers } from "@/lib/forms/daily-report";
import { photoAccept, photoRefusalMessage, prepareCameraPhotos } from "@/lib/images/normalize-image";
import { closeoutFromToday, type DayLogToday } from "@/lib/forms/closeout-from-today";
import { buildingsReplaced, dayCovers, delayCovers } from "@/lib/forms/day-log-rules";
import { clearFormDraft, loadFormDraft, saveFormDraft } from "@/lib/offline/form-drafts";

export type { DayLogToday };
import { signatureFromDetails } from "@/lib/signatures/handwritten-signature.mjs";

/** Everything typed, signed and photographed in the day log, as it is kept on the device. */
type DailyLogDraft = {
  buildingIds: string[];
  /** The building whose saved log the text started from; absent in a draft of an earlier version. */
  loadedBuildingId?: string;
  log: DailyLogFields;
  photos: DailyLogPhoto[];
  daySignature: HandwrittenSignature | null;
  contractorSignature: HandwrittenSignature | null;
};

type DailyLogFields = {
  constructionActivity: string;
  workPerformed: string;
  progressPercent: number | null;
  adviceToContractor: string;
  delayCause: DailyCloseoutAnswers["delayCause"];
  delayHours: number;
  delayReason: string;
  contractorCompany: string;
  tomorrowPlan: string;
  equipmentStatus: string;
  testsMeasurements: string;
  risks: string;
};

type SignedContent = { signature: HandwrittenSignature; covers: string } | null;

export type DayLogFocus = "delay" | "works_ongoing" | "works_completed";

/**
 * A photo plus everything the supervisor said about it. Without those words a day with eight
 * photos ends up in the report as eight numbered files nobody can place afterwards.
 */
export type DailyLogPhoto = PhotoEvidence;

/**
 * The client's own daily log, taken from their weekly report (TELESUR CSC).
 * Each day in that document is exactly these blocks, in this order:
 *
 *   WEATHER CONDITIONS · working hours
 *   CONSTRUCTION IN PROGRESS → CONSTRUCTION ACTIVITY & LOCATION
 *   QC PERFORMED & ADVISE
 *   HEALTH & SAFETY ISSUES
 *   GENERAL ADVICE TO THE CONTRACTOR
 *
 * This is the only form for the day closeout, and it is a workspace page like every other
 * record form, not a pop-up. The workforce, inspections, issues, HSE, materials delivered,
 * agreements and change orders each have their own module; the day log reads them, it does
 * not ask for them a second time.
 */
export function DailyLogForm({
  buildings,
  defaultBuildingId,
  buildingName,
  projectStartAnswers,
  initialCloseout: defaultCloseout,
  closeoutFor,
  locked,
  attendanceTotal,
  todayFor,
  parties,
  busy,
  draftKey,
  close,
  openProjectStart,
  openWorkforce,
  openModule,
  save,
  focus,
}: {
  buildings: BuildingOption[];
  defaultBuildingId: string;
  buildingName: string;
  projectStartAnswers: ProjectStartAnswers | null;
  /** The saved day log of the default building; `closeoutFor` reads the one of any other building. */
  initialCloseout: DailyCloseoutAnswers | null;
  closeoutFor: (buildingId: string) => DailyCloseoutAnswers | null;
  /** The day report is approved, signed or sent: the day changes only through a revision. */
  locked: boolean;
  /** The headcount from the Workforce register, shown here and written there. */
  attendanceTotal: number;
  todayFor: (buildingId: string) => DayLogToday;
  parties: Array<{ id: string; name: string }>;
  busy: boolean;
  /** Where this day's unsaved log is kept on the device. */
  draftKey: string;
  /**
   * Which record the supervisor came here for. The day closeout holds the works and the
   * delay alike, so both open this one form — but on the block they were asked for,
   * instead of a whole day report to read past.
   */
  focus?: "delay" | "works_ongoing" | "works_completed";
  close: () => void;
  openProjectStart: () => void;
  openWorkforce: () => void;
  openModule: (module: "inspections" | "findings" | "ncr" | "hse") => void;
  save: (input: {
    buildingIds: string[];
    answers: DailyCloseoutAnswers;
    photos: DailyLogPhoto[];
  }) => boolean | void | Promise<boolean | void>;
}) {
  const { locale, text } = useLanguage();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  // One day can cover several buildings; the log is written once per chosen building.
  const defaultId = resolveDefaultBuildingId(buildings, defaultBuildingId);
  const [buildingIds, setBuildingIds] = useState<string[]>(() => defaultId ? [defaultId] : []);
  const buildingId = buildingIds[0] ?? defaultId;
  /** The building whose saved log the fields started from. */
  const [loadedBuildingId, setLoadedBuildingId] = useState(defaultId);
  const closeoutOf = (id: string) => id === defaultId ? defaultCloseout : closeoutFor(id);
  const shownBuildingId = buildingIds.length === 1 ? buildingIds[0] : loadedBuildingId;
  const initialCloseout = closeoutOf(shownBuildingId);
  const today = todayFor(shownBuildingId);
  const [photos, setPhotos] = useState<DailyLogPhoto[]>([]);
  // A sketch made on site travels with the day as a picture, next to the photos.
  const [sketching, setSketching] = useState(false);

  const logOf = (closeout: DailyCloseoutAnswers | null): DailyLogFields => ({
    constructionActivity: closeout?.workOngoing ?? "",
    workPerformed: closeout?.workPerformed ?? "",
    progressPercent: closeout?.progressPercent ?? null,
    adviceToContractor: closeout?.communication ?? "",
    delayCause: closeout?.delayCause ?? "none",
    delayHours: closeout?.delayHours ?? 0,
    delayReason: closeout?.delayReason ?? "",
    contractorCompany: closeout?.contractorCompany ?? "",
    tomorrowPlan: closeout?.tomorrowPlan ?? "",
    equipmentStatus: closeout?.equipmentStatus ?? "",
    testsMeasurements: closeout?.testsMeasurements ?? "",
    risks: closeout?.risks ?? projectStartAnswers?.riskNotes ?? "",
  });
  /** What is stored for one building: its log and both signatures, each with the content it was written under. */
  const savedContent = (id: string) => {
    const closeout = closeoutOf(id);
    const saved = logOf(closeout);
    const day = signatureFromDetails(closeout?.signedBy, closeout?.signedAt, closeout?.signatureImage) as HandwrittenSignature | null;
    const contractor = signatureFromDetails(closeout?.contractorSignedBy, closeout?.contractorSignedAt, closeout?.contractorSignatureImage) as HandwrittenSignature | null;
    return {
      log: saved,
      day: day ? { signature: day, covers: dayCovers(saved, [id]) } : null,
      contractor: contractor ? { signature: contractor, covers: delayCovers(saved, [id]) } : null,
    };
  };
  const [log, setLog] = useState<DailyLogFields>(() => savedContent(defaultId).log);
  const [daySigned, setDaySigned] = useState<SignedContent>(() => savedContent(defaultId).day);
  const [contractorSigned, setContractorSigned] = useState<SignedContent>(() => savedContent(defaultId).contractor);
  /** The supervisor who closed the day, signed on the day's own form. A later change asks for a new signature. */
  const daySignature = daySigned?.covers === dayCovers(log, buildingIds) ? daySigned.signature : null;
  const contractorSignature = contractorSigned?.covers === delayCovers(log, buildingIds) ? contractorSigned.signature : null;
  const setDaySignature = (signature: HandwrittenSignature | null) => setDaySigned(signature ? { signature, covers: dayCovers(log, buildingIds) } : null);
  const setContractorSignature = (signature: HandwrittenSignature | null) => setContractorSigned(signature ? { signature, covers: delayCovers(log, buildingIds) } : null);
  const loadBuilding = (id: string) => {
    const saved = savedContent(id);
    setBuildingIds([id]);
    setLoadedBuildingId(id);
    setLog(saved.log);
    setDaySigned(saved.day);
    setContractorSigned(saved.contractor);
  };
  /** One other building opens its own saved log. Typed text or a new signature is never dropped for it: then the save asks. */
  const chooseBuildings = (ids: string[]) => {
    const saved = savedContent(loadedBuildingId);
    const untouched = JSON.stringify(log) === JSON.stringify(saved.log)
      && daySigned?.signature.signedAt === saved.day?.signature.signedAt
      && contractorSigned?.signature.signedAt === saved.contractor?.signature.signedAt;
    if (ids.length === 1 && ids[0] !== loadedBuildingId && untouched) loadBuilding(ids[0]);
    else setBuildingIds(ids);
  };

  const weatherLabel = projectStartAnswers
    ? `${({ sunny: text("Sunny", "Zonnig"), partly_cloudy: text("Partly cloudy", "Licht bewolkt"), cloudy: text("Cloudy", "Bewolkt"), rain: text("Rain", "Regen"), heavy_rain: text("Heavy rain", "Zware regen") } as Record<string, string>)[projectStartAnswers.weatherCondition]} · ${projectStartAnswers.temperatureC}°C`
    : "";
  const shiftLabel = projectStartAnswers ? `${projectStartAnswers.shiftStart}–${projectStartAnswers.shiftEnd}` : "";

  const activityChoices = [
    text("Concrete and rebar", "Beton en wapening"),
    text("Facade cladding", "Gevelbekleding"),
    text("Paving works", "Bestratingswerkzaamheden"),
    text("Electrical installation", "Elektrische installatie"),
    text("Finishing works", "Afwerking"),
  ];
  const adviceChoices = [
    text("Continue as agreed", "Voortzetten zoals afgesproken"),
    text("Correct before continuing", "Corrigeren voor voortzetting"),
    text("Deliver missing documents", "Ontbrekende documenten aanleveren"),
    text("Improve site housekeeping", "Verbeter de orde op de bouwplaats"),
  ];
  const workforceNoteChoices = [
    text("Too few workers for the planned work.", "Onvoldoende arbeiders voor het geplande werk."),
    text("More workers can be deployed on this activity.", "Er kunnen meer arbeiders op deze activiteit worden ingezet."),
    text("Workforce is sufficient for the planned work.", "De bezetting is voldoende voor het geplande werk."),
    text("Key discipline was absent today.", "Een belangrijke discipline was vandaag afwezig."),
    text("Workers arrived late on site.", "Arbeiders zijn te laat op de bouwplaats gekomen."),
    text("Extra shift or overtime is needed to stay on schedule.", "Extra dienst of overwerk nodig om op planning te blijven."),
  ];

  // Judged by the bytes: a camera that labels a JPEG "image/jpg" or not at all still counts,
  // and the photo is stored with the type it really has.
  const [photoError, setPhotoError] = useState("");
  const addPhotos = async (files: FileList | null) => {
    const { photos: captured, refused } = await prepareCameraPhotos(files);
    setPhotoError(refused.length ? photoRefusalMessage(refused, text) : "");
    if (captured.length) setPhotos((current) => [...current, ...captured.map((file) => toPhotoEvidence(file))]);
  };

  /*
   * The safety net. A draft left by an earlier visit is put back once, before anything is
   * written; from then on every change is kept on the device, photos included, until the day
   * log is saved. Back, a reload or a phone that drops the tab behind the camera lose nothing.
   */
  const [draftState, setDraftState] = useState<"loading" | "restored" | "ready">("loading");
  useEffect(() => {
    let cancelled = false;
    void loadFormDraft<DailyLogDraft>(draftKey).then((draft) => {
      if (cancelled) return;
      if (draft) {
        const value = draft.value;
        const known = (value.buildingIds ?? []).filter((id) => buildings.some((building) => building.id === id));
        const chosen = known.length ? known : buildingIds;
        const restored = { ...log, ...value.log };
        setBuildingIds(chosen);
        if (value.loadedBuildingId && buildings.some((building) => building.id === value.loadedBuildingId)) setLoadedBuildingId(value.loadedBuildingId);
        setLog(restored);
        setPhotos(Array.isArray(value.photos) ? value.photos : []);
        setDaySigned(value.daySignature ? { signature: value.daySignature, covers: dayCovers(restored, chosen) } : null);
        setContractorSigned(value.contractorSignature ? { signature: value.contractorSignature, covers: delayCovers(restored, chosen) } : null);
      }
      setDraftState(draft ? "restored" : "ready");
    });
    return () => { cancelled = true; };
    // The draft is read once for the form that was opened; the building list does not reopen it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);
  // Saving is what ends the draft. A write still waiting when the save goes through must not
  // bring the draft back afterwards.
  const savedRef = useRef(false);
  // Only a change made on the form starts a draft; opening it and walking away does not.
  const draftArmed = useRef(false);
  useEffect(() => {
    if (draftState === "loading" || savedRef.current) return;
    if (!draftArmed.current) { draftArmed.current = true; return; }
    const timer = window.setTimeout(() => {
      if (savedRef.current) return;
      void saveFormDraft<DailyLogDraft>(draftKey, { buildingIds, loadedBuildingId, log, photos, daySignature, contractorSignature });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [buildingIds, contractorSignature, daySignature, draftKey, draftState, loadedBuildingId, log, photos]);
  const discardDraft = () => {
    void clearFormDraft(draftKey);
    loadBuilding(defaultId);
    setPhotos([]);
    setDraftState("ready");
  };

  const derived = closeoutFromToday(today);
  // The database requires a full closeout record; these blocks are the ones the client
  // fills in, the rest is read from the other modules or keeps what was recorded earlier.
  const answers: DailyCloseoutAnswers = {
    // A day first opened from Works completed has no running-work line yet; the work that was
    // finished then stands as the day's summary, which the closeout cannot be without.
    daySummary: log.constructionActivity.trim() || initialCloseout?.daySummary || (focus === "works_completed" ? log.workPerformed.trim() : ""),
    weatherSummary: weatherLabel || initialCloseout?.weatherSummary || "",
    workOngoing: log.constructionActivity.trim(),
    workPerformed: log.workPerformed.trim(),
    progressPercent: log.progressPercent,
    ...derived,
    equipmentStatus: log.equipmentStatus.trim(),
    // Materials delivered and change orders have their own registers in the workspace; the
    // day log keeps what an older closeout said and does not ask for them again.
    deliveries: initialCloseout?.deliveries ?? "",
    testsMeasurements: log.testsMeasurements.trim(),
    variationWork: initialCloseout?.variationWork ?? "none",
    delayCause: log.delayCause,
    delayHours: log.delayCause === "none" ? 0 : log.delayHours,
    delayReason: log.delayCause === "none" ? "" : log.delayReason.trim(),
    contractorCompany: log.delayCause === "none" ? "" : log.contractorCompany.trim(),
    contractorSignedBy: log.delayCause === "none" ? "" : contractorSignature?.name ?? "",
    contractorSignedAt: log.delayCause === "none" ? "" : contractorSignature?.signedAt ?? "",
    contractorSignatureImage: log.delayCause === "none" ? "" : contractorSignature?.image ?? "",
    signedBy: daySignature?.name ?? "",
    signedAt: daySignature?.signedAt ?? "",
    signatureImage: daySignature?.image ?? "",
    communication: log.adviceToContractor.trim(),
    risks: log.risks.trim(),
    tomorrowPlan: log.tomorrowPlan.trim(),
    photoCount: (initialCloseout?.photoCount ?? 0) + photos.length,
    attachmentsConfirmed: initialCloseout?.attachmentsConfirmed ?? photos.length > 0,
  };

  const delayOnly = focus === "delay";
  const ongoingOnly = focus === "works_ongoing";
  const completedOnly = focus === "works_completed";
  const workOnly = ongoingOnly || completedOnly;
  // A focused entry lives in the day closeout, so the day still has to say what happened.
  // When the closeout already exists this form only asks about the one thing the button
  // was pressed for; when it does not, the day's own blocks are required too.
  // Works ongoing is one input box plus the buildings it happens in (client, 30-10-2026): it
  // never asks for the rest of the day, not even on the first entry of the day.
  // Works completed is likewise what was finished today and the buildings (client, 01-11-2026
  // and 19-11-2026): the running work belongs to Works ongoing, the plan for tomorrow is gone.
  const dayContextRequired = !(delayOnly || workOnly) || (!initialCloseout && !workOnly);
  // Works ongoing and works completed are the same form; each tile still has to end up
  // with the field it was opened for filled in.
  const summaryRequired = dayContextRequired || ongoingOnly;
  const performedRequired = dayContextRequired || completedOnly;
  const problems: string[] = [];
  if (locked) problems.push(text("This day report is approved. Start a revision under Reports → Versions & history to change the day.", "Dit dagrapport is goedgekeurd. Start een revisie onder Rapporten → Versies & historie om de dag te wijzigen."));
  // The day report stands on the weather of the day; without the project start there is none,
  // and the database refuses the closeout. Saying so here beats a failed save.
  if (!workOnly && answers.weatherSummary.trim().length < 5) problems.push(text("Confirm the project start first: weather and working hours.", "Bevestig eerst de projectstart: weer en werktijden."));
  if (!buildingIds.length && buildings.length > 1) problems.push(text("Choose at least one building.", "Kies minimaal één gebouw."));
  if (delayOnly && answers.delayCause === "none") problems.push(text("Choose what caused the delay.", "Kies waardoor de vertraging is ontstaan."));
  if (summaryRequired && ongoingOnly && answers.daySummary.length < 3) problems.push(text("Describe what is in progress and where.", "Beschrijf wat er gaande is en waar."));
  else if (summaryRequired && !ongoingOnly && answers.daySummary.length < 20) problems.push(text("Describe the construction activity and location in at least one full sentence.", "Beschrijf de bouwactiviteit en locatie in minimaal één volledige zin."));
  if (performedRequired && answers.workPerformed.length < (completedOnly ? 3 : 10)) problems.push(text("Describe the work completed today.", "Beschrijf het werk dat vandaag is afgerond."));
  if (dayContextRequired && answers.tomorrowPlan.length < 3) problems.push(text("Enter the plan for tomorrow.", "Vul de planning voor morgen in."));
  if (answers.delayCause !== "none" && answers.delayHours <= 0) problems.push(text("Enter the hours lost to the delay.", "Vul de uren verlies door de vertraging in."));
  if (answers.delayCause !== "none" && (answers.delayReason?.length ?? 0) < 10) problems.push(text("Describe what actually caused the delay in at least one sentence.", "Beschrijf in minimaal één zin wat de vertraging daadwerkelijk heeft veroorzaakt."));
  if (answers.delayCause !== "none" && (answers.contractorCompany?.length ?? 0) < 2) problems.push(text("Enter the responsible contractor company.", "Vul het verantwoordelijke aannemersbedrijf in."));
  if (answers.delayCause !== "none" && !contractorSignature) problems.push(text("The contractor signature is required because the contractor is responsible for the work affected by this delay.", "De handtekening van de aannemer is verplicht omdat de aannemer verantwoordelijk is voor het werk waarop deze vertraging betrekking heeft."));

  // The list of what is still missing appears once the supervisor tries to save, not while
  // the first word is being typed.
  const [triedSave, setTriedSave] = useState(false);
  const submit = async () => {
    if (problems.length) {
      setTriedSave(true);
      // The list of what is missing stands at the top of the form; on a phone the save button
      // is a long way below it, so the form brings the list into view.
      window.requestAnimationFrame(() => document.querySelector(".daily-log-form .record-form-validation")?.scrollIntoView({ behavior: "smooth", block: "center" }));
      return;
    }
    savedRef.current = true;
    const result = await save({ buildingIds, answers, photos });
    // A save that did not go through keeps the draft alive for the next attempt.
    if (result === false) savedRef.current = false;
    else await clearFormDraft(draftKey);
  };

  const ongoingField = (
    <label className="form-field daily-log-field-ongoing" key="ongoing">
      <span>{text("What is in progress, and where?", "Wat is er gaande, en waar?")}</span>
      <textarea rows={3} value={log.constructionActivity} onChange={(event) => setLog({ ...log, constructionActivity: event.target.value })} />
      <DictateButton onText={(transcript) => setLog((current) => ({ ...current, constructionActivity: appendDictation(current.constructionActivity, transcript) }))} />
    </label>
  );
  const completedField = (
    <label className="form-field daily-log-field-completed" key="completed">
      <span>{text("Work completed today", "Werk vandaag afgerond")}</span>
      <textarea rows={completedOnly ? 3 : 2} value={log.workPerformed} onChange={(event) => setLog({ ...log, workPerformed: event.target.value })} />
      <DictateButton onText={(transcript) => setLog((current) => ({ ...current, workPerformed: appendDictation(current.workPerformed, transcript) }))} />
    </label>
  );
  // The one-field forms have no signature of their own, so they say what a change does to the one that is stored.
  const signatureNote = workOnly && daySigned && JSON.stringify(log) !== JSON.stringify(savedContent(loadedBuildingId).log)
    ? <p className="form-helper" role="status">{text("This day was signed. Saving this change removes that signature; sign again in the Day log.", "Deze dag was ondertekend. Deze wijziging opslaan verwijdert die handtekening; onderteken opnieuw in het Daglog.")}</p>
    : null;
  const progressField = (
    <label className="form-field" key="progress">
      <span>{text("Progress", "Voortgang")} · {log.progressPercent === null ? text("not entered", "niet ingevuld") : `${log.progressPercent}%`}</span>
      <input type="range" min={0} max={100} step={5} value={log.progressPercent ?? 0} onChange={(event) => setLog({ ...log, progressPercent: Number(event.target.value) })} />
    </label>
  );

  const recordedToday = (rows: Array<{ id: string; code: string; title: string }>, module: "inspections" | "findings" | "ncr" | "hse", empty: string, label: string) => (
    <div className="daily-log-today">
      {rows.length ? (
        <ul>{rows.map((row) => <li key={row.id}><strong>{row.code}</strong> {row.title}</li>)}</ul>
      ) : <p>{empty}</p>}
      <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => openModule(module)}>{label} <ArrowRight size={14} /></button>
    </div>
  );

  // Each block is written once and placed in the order the tile asks for: the block that
  // was asked for comes first, and the numbers follow what is on screen.
  const blocks: Array<{ id: string; title: string; className?: string; content: ReactNode }> = [
    {
      id: "day",
      title: text("Buildings and weather", "Gebouwen en weer"),
      className: "daily-log-day",
      content: (
        <>
          <BuildingMultiPicker
            id="daily-log-building"
            buildings={buildings}
            value={buildingIds}
            onChange={chooseBuildings}
            hint={text("Saved once per building.", "Eén keer per gebouw opgeslagen.")}
          />
          {projectStartAnswers ? (
            <p className="daily-log-readout"><span>{text("Weather conditions", "Weersomstandigheden")}</span><strong>{weatherLabel}</strong><span>{shiftLabel}</span></p>
          ) : (
            <div className="daily-log-missing">
              <span>{text("Weather and hours are not confirmed yet (Project start).", "Weer en uren zijn nog niet bevestigd (Projectstart).")}</span>
              <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={openProjectStart}><Check size={15} aria-hidden="true" /> {text("Confirm project start", "Bevestig projectstart")}</button>
            </div>
          )}
        </>
      ),
    },
    {
      id: "works",
      title: ongoingOnly
        ? text("What is running right now", "Wat er op dit moment loopt")
        : completedOnly
          ? text("What was finished today", "Wat vandaag is afgerond")
          : text("Construction activity & location", "Bouwactiviteit & locatie"),
      className: "daily-log-works",
      content: (
        <>
          {/* These write into the works-ongoing field, so they only belong beside it. */}
          {completedOnly ? null : <div className="quick-issue-presets" aria-label={text("Common activities", "Veelvoorkomende activiteiten")}>
            {activityChoices.map((choice) => (
              <button type="button" onClick={() => setLog((current) => {
                const phrase = `${choice} · ${buildings.find((building) => building.id === buildingId)?.name ?? buildingName}`;
                // A second tap on the same chip must not write the same words twice.
                return current.constructionActivity.includes(phrase) ? current : { ...current, constructionActivity: appendDictation(current.constructionActivity, phrase) };
              })} key={choice}>{choice}</button>
            ))}
          </div>}
          {/* Works ongoing and works completed are two fields of one record. The field the
              tile was opened for is open; the other is folded, not faded, because a dimmed
              field beside an identical one reads as the same form twice — unless the day has
              no closeout yet, in which case both are asked for and both stand open. */}
          {ongoingOnly && !performedRequired ? (
            <>
              {ongoingField}
              {progressField}
              <details className="daily-log-secondary">
                <summary>{text("Also finished something today?", "Vandaag ook iets afgerond?")}</summary>
                {completedField}
              </details>
            </>
          ) : completedOnly && !summaryRequired ? (
            <>
              {completedField}
              {progressField}
              <details className="daily-log-secondary">
                <summary>{text("Also work still running?", "Ook werk dat nog loopt?")}</summary>
                {ongoingField}
              </details>
            </>
          ) : (
            <>
              {ongoingField}
              <div className="form-grid-2">{completedField}{progressField}</div>
            </>
          )}
        </>
      ),
    },
    {
      id: "quality",
      title: text("QC performed & advice", "QC uitgevoerd & advies"),
      content: (
        <>
          {recordedToday(today.inspections, "inspections", text("No inspection recorded today.", "Vandaag geen inspectie vastgelegd."), text("Open inspections", "Open inspecties"))}
          {today.findings.length ? recordedToday(today.findings, today.findings.every((finding) => finding.type === "ncr") ? "ncr" : "findings", "", text("Open issues", "Open issues")) : null}
        </>
      ),
    },
    {
      id: "hse",
      title: text("Health & safety issues", "Gezondheid & veiligheid"),
      content: recordedToday(today.hse, "hse", text("No HSE record today.", "Vandaag geen HSE-registratie."), text("Open HSE", "Open HSE")),
    },
    {
      id: "advice",
      title: text("General advice to the contractor", "Algemeen advies aan de aannemer"),
      content: (
        <>
          <div className="quick-issue-presets" aria-label={text("Standard advice", "Standaardadvies")}>
            {adviceChoices.map((choice) => (
              <button className={log.adviceToContractor === choice ? "active" : ""} type="button" onClick={() => setLog({ ...log, adviceToContractor: choice })} key={choice}>{choice}</button>
            ))}
          </div>
          <label className="form-field">
            <span>{text("Advice recorded for the contractor", "Vastgelegd advies voor de aannemer")}</span>
            <textarea rows={2} value={log.adviceToContractor} onChange={(event) => setLog({ ...log, adviceToContractor: event.target.value })} />
            <DictateButton onText={(transcript) => setLog((current) => ({ ...current, adviceToContractor: appendDictation(current.adviceToContractor, transcript) }))} />
          </label>
        </>
      ),
    },
    {
      id: "workforce",
      title: text("Workforce", "Bezetting"),
      className: "daily-log-workforce",
      content: (
        <>
          {/* The crew is counted in the Workforce register, once. The day log shows the
              count and judges the manning level; it does not count a second time. */}
          <p className="daily-log-readout">
            <strong>{attendanceTotal === 1 ? text("1 person recorded today", "1 persoon vandaag vastgelegd") : text(`${attendanceTotal} people recorded today`, `${attendanceTotal} personen vandaag vastgelegd`)}</strong>
            <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={openWorkforce}>{text("Open workforce", "Open bezetting")} <ArrowRight size={14} /></button>
          </p>
          {/* Counting people is not the same as judging the manning level. These notes are
              the sentences the client wants in the report about the workforce. */}
          <div className="quick-issue-presets" aria-label={text("Standard notes about the workforce", "Standaardnotities over de bezetting")}>
            {workforceNoteChoices.map((choice) => (
              <button
                className={log.adviceToContractor.includes(choice) ? "active" : ""}
                type="button"
                onClick={() => setLog((current) => ({
                  ...current,
                  adviceToContractor: current.adviceToContractor.includes(choice)
                    ? current.adviceToContractor.replace(choice, "").replace(/\s{2,}/g, " ").trim()
                    : appendDictation(current.adviceToContractor, choice),
                }))}
                key={choice}
              >{choice}</button>
            ))}
          </div>
        </>
      ),
    },
    {
      id: "delay",
      title: text("Delay and plan for tomorrow", "Vertraging en planning morgen"),
      className: "daily-log-delay",
      content: (
        <>
          <div className="form-grid-2">
            <label className="form-field">
              <span>{text("Delay cause", "Oorzaak vertraging")}</span>
              <select value={log.delayCause} onChange={(event) => setLog({ ...log, delayCause: event.target.value as typeof log.delayCause })}>
                <option value="none">{text("No delay", "Geen vertraging")}</option>
                <option value="weather">{text("Weather", "Weer")}</option>
                <option value="delivery">{text("Delivery", "Levering")}</option>
                <option value="material">{text("Material", "Materiaal")}</option>
                <option value="equipment">{text("Equipment", "Materieel")}</option>
                <option value="other">{text("Other", "Overig")}</option>
              </select>
            </label>
            {log.delayCause !== "none" ? (
              <label className="form-field">
                <span>{text("Hours lost", "Uren verlies")}</span>
                <input type="number" min={0} max={24} step={0.5} value={log.delayHours} onChange={(event) => setLog({ ...log, delayHours: Number(event.target.value) })} />
              </label>
            ) : null}
          </div>
          {log.delayCause !== "none" ? <div className="delay-responsibility-block">
            <label className="form-field">
              <span>{text("Reason for delay", "Reden van vertraging")}</span>
              <textarea rows={3} value={log.delayReason} onChange={(event) => setLog({ ...log, delayReason: event.target.value })} />
              <DictateButton onText={(transcript) => setLog((current) => ({ ...current, delayReason: appendDictation(current.delayReason, transcript) }))} />
            </label>
            <label className="form-field">
              <span>{text("Responsible contractor company", "Verantwoordelijk aannemersbedrijf")}</span>
              <input value={log.contractorCompany} onChange={(event) => setLog({ ...log, contractorCompany: event.target.value })} />
            </label>
            <SignatureField
              label={text("Required contractor signature", "Verplichte handtekening aannemer")}
              declaration={text("I acknowledge this delay and my responsibility for the affected work.", "Ik erken deze vertraging en mijn verantwoordelijkheid voor het betreffende werk.")}
              hint={text("Required because the contractor is responsible for the affected work.", "Verplicht omdat de aannemer verantwoordelijk is voor het betreffende werk.")}
              value={contractorSignature}
              onChange={setContractorSignature}
            />
          </div> : null}
          <label className="form-field">
            <span>{text("Plan for tomorrow", "Planning voor morgen")}</span>
            <textarea rows={2} value={log.tomorrowPlan} onChange={(event) => setLog({ ...log, tomorrowPlan: event.target.value })} />
            <DictateButton onText={(transcript) => setLog((current) => ({ ...current, tomorrowPlan: appendDictation(current.tomorrowPlan, transcript) }))} />
          </label>
        </>
      ),
    },
    {
      id: "photos",
      title: text("Photos", "Foto's"),
      className: "daily-log-photos",
      content: (
        <>
          <input ref={cameraInputRef} hidden type="file" accept={photoAccept} capture="environment" multiple onChange={(event) => { const files = event.target.files; void addPhotos(files).finally(() => { event.target.value = ""; }); }} />
          <div className="button-row">
            <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => cameraInputRef.current?.click()}><Camera size={15} /> {text("Add photo", "Foto toevoegen")}</button>
            <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setSketching(true)}><PenLine size={15} /> {text("Make a sketch", "Schets maken")}</button>
          </div>
          {photoError ? <p className="field-error" role="alert">{photoError}</p> : null}
          {sketching ? <SketchPad close={() => setSketching(false)} save={(file) => { setPhotos((current) => [...current, toPhotoEvidence(file, { category: "overview" })]); setSketching(false); }} /> : null}
          {/* One photo block, the same as everywhere else: the picture, the way into
              marking, and the words that belong to it. */}
          <PhotoEvidenceList
            photos={photos}
            setPhotos={setPhotos}
            markupContext={{
              buildings: buildings.map((building) => ({ id: building.id, label: building.name })),
              defaultBuildingId: buildingId,
              parties: parties.map((party) => ({ id: party.id, label: party.name })),
            }}
          />
        </>
      ),
    },
    {
      id: "extra",
      title: text("Equipment, tests and open risks", "Materieel, testen en open risico's"),
      content: (
        // The report has three lines nobody else in the app asks for. They stay folded:
        // most days they say "nothing to report".
        <details className="daily-log-secondary">
          <summary>{log.equipmentStatus || log.testsMeasurements || log.risks ? text("Filled in", "Ingevuld") : text("Nothing to report", "Niets te melden")}</summary>
          <label className="form-field">
            <span>{text("Equipment and status", "Materieel en status")}</span>
            <textarea rows={2} value={log.equipmentStatus} onChange={(event) => setLog({ ...log, equipmentStatus: event.target.value })} />
          </label>
          <label className="form-field">
            <span>{text("Tests and measurements", "Testen en meetwaarden")}</span>
            <textarea rows={2} value={log.testsMeasurements} onChange={(event) => setLog({ ...log, testsMeasurements: event.target.value })} />
          </label>
          <label className="form-field">
            <span>{text("Open risks", "Open risico's")}</span>
            <textarea rows={2} value={log.risks} onChange={(event) => setLog({ ...log, risks: event.target.value })} />
          </label>
        </details>
      ),
    },
    {
      id: "signature",
      title: text("Signature", "Handtekening"),
      className: "daily-log-signature",
      content: (
        // The day is signed by the person who closed it, the way every other record in the
        // app is signed. Optional, so an unfinished day can still be saved.
        <SignatureField
          label={text("Sign this day", "Onderteken deze dag")}
          declaration={text(
            "I confirm that this record reflects what I saw and recorded on site today.",
            "Ik bevestig dat deze registratie weergeeft wat ik vandaag op de bouwplaats heb gezien en vastgelegd.",
          )}
          hint={text("The name and the moment are stored with the day.", "De naam en het moment worden bij de dag opgeslagen.")}
          value={daySignature}
          onChange={setDaySignature}
        />
      ),
    },
  ];
  const leading = delayOnly ? "delay" : workOnly ? "works" : "";
  // Works ongoing: the one text box and the buildings it happens in, nothing else.
  const ongoingBlock = {
    id: "ongoing",
    title: text("What is running right now", "Wat er op dit moment loopt"),
    className: "daily-log-works",
    content: (
      <>
        {ongoingField}
        {signatureNote}
        <BuildingMultiPicker
          id="daily-log-building"
          buildings={buildings}
          value={buildingIds}
          onChange={chooseBuildings}
          hint={text("Saved once per building.", "Eén keer per gebouw opgeslagen.")}
        />
      </>
    ),
  };
  // Works completed: what was finished and where, with its photos. The client struck the
  // plan for tomorrow off this form (19-11-2026).
  const completedBlocks = [
    {
      id: "completed",
      title: text("What was finished today", "Wat vandaag is afgerond"),
      className: "daily-log-works",
      content: (
        <>
          {completedField}
          {signatureNote}
          <BuildingMultiPicker
            id="daily-log-building"
            buildings={buildings}
            value={buildingIds}
            onChange={chooseBuildings}
            hint={text("Saved once per building.", "Eén keer per gebouw opgeslagen.")}
          />
        </>
      ),
    },
    ...blocks.filter((block) => block.id === "photos"),
  ];
  const ordered = ongoingOnly
    ? [ongoingBlock]
    : completedOnly ? completedBlocks
    : leading ? [...blocks.filter((block) => block.id === leading), ...blocks.filter((block) => block.id !== leading)] : blocks;

  const todayLabel = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(new Date());

  const signing = useSignedSubmit({
    value: daySignature,
    onChange: setDaySignature,
    submit: () => void submit(),
    title: text("Sign and save this day", "Onderteken en sla deze dag op"),
    declaration: text("I confirm that this record reflects what I saw and recorded on site today.", "Ik bevestig dat deze registratie weergeeft wat ik vandaag op de bouwplaats heb gezien en vastgelegd."),
    // The popup is for the forms that show the day signature; the focused forms have none.
    enabled: problems.length === 0 && ordered.some((block) => block.id === "signature"),
  });

  const replaced = buildingsReplaced(buildingIds, loadedBuildingId, closeoutOf, answers, focus);
  const replacedNames = replaced.map((id) => buildings.find((building) => building.id === id)?.name ?? "").join(", ");
  const [confirmReplace, setConfirmReplace] = useState(false);

  return (
    <RecordFormShell
      code={`${text("Day log", "Daglog")} · ${todayLabel}`}
      icon={delayOnly ? formIcons.delays : ongoingOnly ? formIcons.works_ongoing : completedOnly ? formIcons.works_completed : undefined}
      title={delayOnly
        ? text("Record a delay", "Vertraging vastleggen")
        : ongoingOnly ? text("Record works ongoing", "Werkzaamheden gaande vastleggen")
          : completedOnly ? text("Record works completed", "Werkzaamheden afgerond vastleggen")
            : text("Today on site", "Vandaag op de bouwplaats")}
      status={initialCloseout ? text("Saved earlier today", "Eerder vandaag opgeslagen") : text("Draft", "Concept")}
      validation={locked ? problems.slice(0, 1) : triedSave ? problems : []}
      busy={busy}
      saveLabel={text("Save daily log", "Daglog opslaan")}
      onSave={() => replaced.length && !problems.length ? setConfirmReplace(true) : signing.request()}
      overlay={confirmReplace ? (
        <ModalLayer>
          <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setConfirmReplace(false)}>
            <section className="modal sign-out-modal" role="alertdialog" aria-modal="true" aria-labelledby="replace-day-log-title" aria-describedby="replace-day-log-copy">
              <header className="modal-header">
                <div>
                  <h2 id="replace-day-log-title">{text("Replace the saved day log?", "Opgeslagen daglog vervangen?")}</h2>
                  <p id="replace-day-log-copy">{workOnly
                    ? text(`${replacedNames}: this text was already recorded today. Saving replaces it with the text on this form.`, `${replacedNames}: deze tekst is vandaag al vastgelegd. Opslaan vervangt die door de tekst op dit formulier.`)
                    : text(`${replacedNames}: a day log was already saved today. Saving replaces all of it, signatures included, with this form.`, `${replacedNames}: er is vandaag al een daglog opgeslagen. Opslaan vervangt alles daarvan, ook de handtekeningen, door dit formulier.`)}</p>
                </div>
                <button className="modal-close" type="button" onClick={() => setConfirmReplace(false)} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
              </header>
              <footer className="modal-actions">
                <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => setConfirmReplace(false)}><ArrowLeft size={15} aria-hidden="true" /> {text("Back to the form", "Terug naar het formulier")}</button>
                {buildingIds.length === 1 ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => { setConfirmReplace(false); loadBuilding(buildingIds[0]); }}><FileText size={15} aria-hidden="true" /> {text("Open the saved day log", "Opgeslagen daglog openen")}</button> : null}
                <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => { setConfirmReplace(false); signing.request(); }}><Replace size={15} aria-hidden="true" /> {text("Replace", "Vervangen")}</button>
              </footer>
            </section>
          </div>
        </ModalLayer>
      ) : signing.dialog}
      onCancel={close}
      className="wide sectioned-record-form daily-log-form"
      headerAside={draftState === "restored" ? (
        <span className="daily-log-draft" role="status">
          {text("Unsaved draft restored", "Niet-opgeslagen concept hersteld")}
          <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={discardDraft}><Trash2 size={15} aria-hidden="true" /> {text("Discard draft", "Concept weggooien")}</button>
        </span>
      ) : null}
    >
      <div className={`daily-log-body${delayOnly ? " focus-delay" : ongoingOnly ? " focus-works focus-ongoing" : completedOnly ? " focus-works focus-completed" : ""}`}>
        {ordered.map((block, index) => (
          <RecordFormSection number={index + 1} title={block.title} className={block.className} key={block.id}>
            {block.content}
          </RecordFormSection>
        ))}
      </div>
    </RecordFormShell>
  );
}
