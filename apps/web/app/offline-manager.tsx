"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  HardDrive,
  Loader2,
  Trash2,
  WifiOff,
  X,
  Square,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { askConfirm } from "@/app/ask-dialog";
import { useLanguage } from "@/lib/i18n";
import { userFacingError } from "@/lib/user-facing-error";
import { useBackToClose } from "@/lib/navigation/app-history";
import {
  clearOfflineCopy,
  offlineStorageUsage,
  readOfflineSyncSummary,
  syncEverythingForOffline,
  type OfflineSyncProgress,
  type OfflineSyncSummary,
} from "@/lib/offline/full-sync";
import { downloadBlob } from "@/lib/browser/download";
import { listDrawingPinMutations, type DrawingPinMutation } from "@/lib/offline/drawing-pin-queue";
import { listOfflineRecords, removeOfflineRecord, syncOfflineRecords, type OfflineRecord } from "@/lib/offline/record-queue";
import { isConnectionFailure } from "@/lib/offline/record-rules.mjs";
import { listOfflineUploads, removeOfflineUpload, syncOfflineUploads, type OfflineUpload } from "@/lib/offline/upload-queue";
import { loadWaitingWork } from "@/lib/offline/waiting-work";
import { typedWords, waitingTotal } from "@/lib/offline/waiting-work.mjs";
import { priorityText } from "@/lib/status-labels";

function humanSize(bytes: number) {
  if (!bytes) return "0 MB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

type Words = Array<[string, string]>;

/** Refused by the server. A sending that only lost the connection keeps waiting and is tried again. */
const refused = (item: { lastError: string | null }) => Boolean(item.lastError) && !isConnectionFailure(new Error(item.lastError!));

/** What somebody typed in work that was not accepted, to read and to use again. */
function FilledIn({ words }: { words: Words }) {
  const { text } = useLanguage();
  const [note, setNote] = useState("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(words.map(([label, value]) => `${label}: ${value}`).join("\n"));
      setNote(text("Copied.", "Gekopieerd."));
    } catch {
      setNote(text("Copying did not work. Select the text and copy it yourself.", "Kopiëren is niet gelukt. Selecteer de tekst en kopieer die zelf."));
    }
  };
  return (
    <details className="report-fold offline-filled-in">
      <summary>{text("What was filled in", "Wat er was ingevuld")}</summary>
      <dl>{words.map(([label, value]) => <div key={label + value}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => void copy()}><Copy size={15} aria-hidden="true" /> {text("Copy text", "Tekst kopiëren")}</button>
      <span role="status">{note}</span>
    </details>
  );
}

/**
 * Making the whole project available on the device, on purpose and before leaving. The app
 * already keeps whatever was opened while online; this is the difference between "probably
 * enough" and "everything this account can read is on this phone".
 */
export function OfflineManagerModal({
  client,
  userId,
  projectId,
  projects,
  isOnline,
  close,
}: {
  client: SupabaseClient;
  userId: string;
  /** The open project, whose queue of unsent field records is shown and can be retried. */
  projectId: string;
  /** Every project of this account, to name the ones where work waits too. */
  projects: Array<{ id: string; name: string }>;
  isOnline: boolean;
  close: () => void;
}) {
  const { locale, text } = useLanguage();
  const queryClient = useQueryClient();
  useBackToClose(true, close);
  const [summary, setSummary] = useState<OfflineSyncSummary | null>(null);
  const [usage, setUsage] = useState({ files: 0, snapshots: 0, bytes: 0, quotaBytes: 0, usedBytes: 0 });
  const [progress, setProgress] = useState<OfflineSyncProgress | null>(null);
  const [includeFiles, setIncludeFiles] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  // The app also sends in the background; without this an open window keeps showing the list from before.
  const waitingQuery = useQuery({ queryKey: ["offline-waiting", userId], queryFn: loadWaitingWork, networkMode: "always" });
  const { dataUpdatedAt } = waitingQuery;
  const abortRef = useRef<AbortController | null>(null);

  const [waitingRecords, setWaitingRecords] = useState<OfflineRecord[]>([]);
  const [waitingUploads, setWaitingUploads] = useState<OfflineUpload[]>([]);
  const [waitingPins, setWaitingPins] = useState<DrawingPinMutation[]>([]);
  const [sendingQueue, setSendingQueue] = useState(false);

  // Work of a project that left the list can never be opened there, so it is shown here as well.
  const unreachable = useCallback((item: { projectId: string }) => item.projectId !== projectId && !projects.some((project) => project.id === item.projectId), [projectId, projects]);

  const refresh = useCallback(async () => {
    const shown = (item: { projectId: string }) => item.projectId === projectId || unreachable(item);
    const [stored, used, records, uploads, pins] = await Promise.all([
      readOfflineSyncSummary(),
      offlineStorageUsage(),
      listOfflineRecords(),
      listOfflineUploads().catch(() => [] as OfflineUpload[]),
      listDrawingPinMutations().catch(() => [] as DrawingPinMutation[]),
    ]);
    setSummary(stored);
    setUsage(used);
    setWaitingRecords(records.filter(shown));
    setWaitingUploads(uploads.filter(shown));
    setWaitingPins(pins.filter(shown));
  }, [projectId, unreachable]);

  /** Send what is waiting now, instead of waiting for the connection to return by itself. */
  const sendQueue = async () => {
    setSendingQueue(true);
    setError("");
    setNotice("");
    try {
      const records = await syncOfflineRecords(client, projectId);
      const uploads = await syncOfflineUploads(client, projectId, { force: true });
      const sent = text(
        `${records.synced} record(s) and ${uploads.synced} file(s) sent.`,
        `${records.synced} registratie(s) en ${uploads.synced} bestand(en) verstuurd.`,
      );
      // The queues are the answer: a run that was cut off counts nothing as failed.
      const waiting = (await listOfflineRecords(projectId)).length + (await listOfflineUploads(projectId)).length;
      if (waiting) {
        setError(`${sent} ${text(
          `${waiting} not sent. What is waiting stays safely on this device.`,
          `${waiting} niet verstuurd. Wat wacht blijft veilig op dit apparaat.`,
        )}`);
      } else setNotice(sent);
      if (records.unpinned && !waiting) setError(text(`${records.unpinned} pin(s) could not be placed on the drawing. Open the record and place the pin again.`, `${records.unpinned} pin(s) ${records.unpinned === 1 ? "kon" : "konden"} niet op de tekening worden geplaatst. Open de registratie en plaats de pin opnieuw.`));
    } catch {
      setError(text(
        "Not everything could be sent. What is waiting stays safely on this device.",
        "Niet alles kon worden verstuurd. Wat wacht blijft veilig op dit apparaat.",
      ));
    } finally {
      setSendingQueue(false);
      await refresh();
    }
  };

  /** A record the server keeps refusing would wait forever. Its photos cannot be sent without it, so they go too. */
  const removeRecord = async (record: OfflineRecord) => {
    const photos = waitingUploads.filter((upload) => upload.recordLink?.recordId === record.id || upload.findingGroup?.pendingRecordId === record.id);
    const title = record.preview.title || text("Field record", "Veldregistratie");
    if (!await askConfirm({
      title: text(`Remove "${title}"${photos.length ? ` and its ${photos.length} photo(s)` : ""} from this device?`, `"${title}"${photos.length ? ` en de ${photos.length} bijbehorende foto('s)` : ""} van dit apparaat verwijderen?`),
      note: text("It has not been sent and cannot be restored.", "De registratie is niet verstuurd en kan niet worden hersteld."),
      action: text("Remove", "Verwijderen"),
      danger: true,
    })) return;
    setError("");
    setNotice("");
    try {
      for (const photo of photos) await removeOfflineUpload(photo.id);
      await removeOfflineRecord(record.id);
    } catch {
      setError(text("The record could not be removed. Try again.", "De registratie kon niet worden verwijderd. Probeer het opnieuw."));
    }
    void queryClient.invalidateQueries({ queryKey: ["offline-records"] });
    void queryClient.invalidateQueries({ queryKey: ["offline-waiting"] });
    await refresh();
  };

  const removeUpload = async (upload: OfflineUpload) => {
    if (!await askConfirm({
      title: text(`Remove ${upload.fileName} from this device?`, `${upload.fileName} van dit apparaat verwijderen?`),
      note: text("It has not been sent and cannot be restored.", "Het bestand is niet verstuurd en kan niet worden hersteld."),
      action: text("Remove", "Verwijderen"),
      danger: true,
    })) return;
    setError("");
    setNotice("");
    try {
      await removeOfflineUpload(upload.id);
    } catch {
      setError(text("The file could not be removed. Try again.", "Het bestand kon niet worden verwijderd. Probeer het opnieuw."));
    }
    void queryClient.invalidateQueries({ queryKey: ["offline-waiting"] });
    await refresh();
  };

  /** Says "removed" only after the device storage really is empty. */
  const removeOfflineCopy = async () => {
    setClearing(true);
    setError("");
    setNotice("");
    try {
      await clearOfflineCopy();
      setConfirmingClear(false);
      const waiting = waitingTotal(waitingQuery.data ?? []);
      setNotice(waiting
        ? text(
          `The offline copy has been removed. ${waiting} unsent item(s) kept on this device until everything is sent.`,
          `De offline kopie is verwijderd. ${waiting} niet-verstuurd(e) item(s) op dit apparaat, tot alles is verstuurd.`,
        )
        : text("The offline copy has been removed.", "De offline kopie is verwijderd."));
    } catch {
      setError(text(
        "The offline copy could not be removed completely. Try again, or clear this site's data in the browser settings.",
        "De offline kopie kon niet volledig worden verwijderd. Probeer het opnieuw, of wis de sitegegevens in de browserinstellingen.",
      ));
    } finally {
      setClearing(false);
      await refresh();
    }
  };

  useEffect(() => {
    // Reading the device's own storage is an external system, not React state derived from
    // props; it is started after the first paint so the dialog opens immediately.
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);
  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (!dataUpdatedAt) return;
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [dataUpdatedAt, refresh]);

  const start = async () => {
    setError("");
    setNotice("");
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress({ step: "workspace", projectName: "", completed: 0, total: 1, bytes: 0 });
    try {
      const result = await syncEverythingForOffline(client, {
        userId,
        includeFiles,
        signal: controller.signal,
        onProgress: setProgress,
      });
      setSummary(result);
      setNotice(result.skippedFiles
        ? text(
          `Everything is on this device. ${result.skippedFiles} file(s) could not be fetched; the records are complete.`,
          `Alles staat op dit apparaat. ${result.skippedFiles} bestand(en) niet opgehaald; de registraties zijn wel volledig.`,
        )
        : text("Everything this account can read is now on this device.", "Alles wat dit account mag inzien staat nu op dit apparaat."));
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "";
      setError(message === "offline-sync-cancelled"
        ? text("Stopped. What was already downloaded stays available.", "Gestopt. Wat al is opgehaald blijft beschikbaar.")
        : text(
          "The offline copy is incomplete. Check the connection and start again; what was downloaded stays available.",
          "De offline kopie is niet compleet. Controleer de verbinding en start opnieuw; wat is opgehaald blijft beschikbaar.",
        ));
    } finally {
      abortRef.current = null;
      setProgress(null);
      await refresh();
    }
  };

  const busy = Boolean(progress);
  const stepLabel = (() => {
    if (!progress) return "";
    if (progress.step === "workspace") return text("Reading your projects…", "Je projecten ophalen…");
    if (progress.step === "files") return text(`Photos and drawings · ${progress.projectName} · ${progress.completed}/${progress.total}`, `Foto’s en tekeningen · ${progress.projectName} · ${progress.completed}/${progress.total}`);
    if (progress.step === "code") return text("Storing the parts of the app that load on demand…", "De onderdelen van de app die pas bij gebruik laden opslaan…");
    if (progress.step === "done") return text("Done", "Klaar");
    return text(`Project ${progress.completed + 1} of ${progress.total} · ${progress.projectName}`, `Project ${progress.completed + 1} van ${progress.total} · ${progress.projectName}`);
  })();
  const percent = progress && progress.total > 0 ? Math.min(100, Math.round((progress.completed / progress.total) * 100)) : 0;

  const reason = (item: { projectId: string; lastError: string | null }) => unreachable(item)
    ? text("This project is not in your list right now. Ask your administrator for access.", "Dit project staat nu niet in je lijst. Vraag je beheerder om toegang.")
    : refused(item)
      // Without a connection the reason of the server is shown as it came in, not "no connection".
      ? userFacingError(Object.assign(new Error(item.lastError!), isOnline ? {} : { code: "P0001" }), text, text("Not sent.", "Niet verstuurd."))
      : text("waiting to be sent", "wacht op verzending");
  const stuck = (item: { projectId: string; lastError: string | null }) => unreachable(item) || refused(item);
  const wordsOf = (record: OfflineRecord): Words => {
    const { title, description, priority, dueAt } = record.preview;
    const day = dueAt && new Date(dueAt.length === 10 ? `${dueAt}T12:00:00-03:00` : dueAt);
    return ([
      [text("Title", "Titel"), title],
      [text("Description", "Omschrijving"), description],
      // A register item has no priority of its own.
      [text("Priority", "Prioriteit"), record.kind === "register" ? "" : priorityText(priority, text)],
      [text("Due date", "Uiterlijk"), day && !Number.isNaN(day.getTime()) ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(day) : ""],
      ...typedWords(record.input, text, [title, description]) as Words,
    ] as Words).filter(([, value]) => value?.trim());
  };
  const wordsOfUpload = (upload: OfflineUpload): Words => ([
    [text("Title", "Titel"), upload.title],
    [text("Description", "Omschrijving"), upload.description ?? ""],
    [text("Place", "Plaats"), upload.locationLabel],
    ...typedWords(upload.findingGroup?.draft ?? upload.findingDraft ?? {}, text, [upload.title, upload.description ?? "", upload.locationLabel]) as Words,
  ] as Words).filter(([, value]) => value?.trim());
  const pinsHere = waitingPins.filter((pin) => !unreachable(pin));
  const refusedPin = pinsHere.find(refused);
  const pinsUnreachable = waitingPins.length - pinsHere.length;
  const elsewhere = (waitingQuery.data ?? []).flatMap(({ projectId: id, count }) => {
    const project = id === projectId ? undefined : projects.find((item) => item.id === id);
    return project ? [{ ...project, count }] : [];
  });
  const listed = waitingRecords.length + waitingUploads.length;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !busy && close()}>
      <section className="modal offline-manager-modal" role="dialog" aria-modal="true" aria-labelledby="offline-manager-title">
        <header className="modal-header">
          <div>
            <h2 id="offline-manager-title">{text("Offline and sending", "Offline en versturen")}</h2>
            <p>{text("What still has to be sent, and what you can use without a connection.", "Wat nog verstuurd moet worden, en wat je zonder verbinding kunt gebruiken.")}</p>
          </div>
          <button className="modal-close" type="button" onClick={close} disabled={busy} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>

        <div className="modal-body offline-manager-body">
          {/* What this device still owes comes first: it exists nowhere else. */}
          <section className="offline-outbox" aria-labelledby="offline-outbox-title">
            <div>
              <h3 id="offline-outbox-title">{text("Not sent yet", "Nog niet verstuurd")}</h3>
              {listed ? <>
                <strong>{text(
                  `${waitingRecords.length} record(s) and ${waitingUploads.length} file(s) waiting to be sent`,
                  `${waitingRecords.length} registratie(s) en ${waitingUploads.length} bestand(en) wachten op verzending`,
                )}</strong>
                <small>{text("Saved on this device. Sent when you're online.", "Opgeslagen op dit apparaat. Wordt verstuurd zodra je online bent.")}</small>
              </> : null}
            </div>
            {listed ? (
              <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={!isOnline || sendingQueue} onClick={() => void sendQueue()}>
                {sendingQueue ? <Loader2 className="spin" size={15} /> : <CloudUpload size={15} />} {text("Send now", "Nu verzenden")}
              </button>
            ) : null}
            {listed ? (
              <ul>
                {waitingRecords.map((record) => {
                  const title = record.preview.title || text("Field record", "Veldregistratie");
                  return (
                    <li key={record.id}>
                      <b>{title}</b>
                      <small>{reason(record)}</small>
                      {stuck(record) ? <>
                        <FilledIn words={wordsOf(record)} />
                        <p>{text("Fill it in again, then remove this one.", "Vul hem opnieuw in en verwijder daarna deze.")}</p>
                        <button className="ui-button ui-button--danger ui-button--md" type="button" disabled={sendingQueue} onClick={() => void removeRecord(record)} aria-label={`${text("Remove", "Verwijderen")}: ${title}`}><Trash2 size={14} /> {text("Remove", "Verwijderen")}</button>
                      </> : null}
                    </li>
                  );
                })}
                {waitingUploads.map((upload) => (
                  <li key={upload.id}>
                    <b>{upload.fileName}</b>
                    <small>{reason(upload)}</small>
                    {stuck(upload) ? <>
                      <FilledIn words={wordsOfUpload(upload)} />
                      <p>{text("Download the file if you still need it, then remove it here.", "Download het bestand als je het nog nodig hebt en verwijder het daarna hier.")}</p>
                      <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => downloadBlob(upload.file, upload.fileName)} aria-label={`${text("Download file", "Bestand downloaden")}: ${upload.fileName}`}><Download size={14} /> {text("Download file", "Bestand downloaden")}</button>
                      <button className="ui-button ui-button--danger ui-button--md" type="button" disabled={sendingQueue} onClick={() => void removeUpload(upload)} aria-label={`${text("Remove", "Verwijderen")}: ${upload.fileName}`}><Trash2 size={14} /> {text("Remove", "Verwijderen")}</button>
                    </> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {pinsHere.length ? <p>{text(`${pinsHere.length} pin(s) on a drawing. Open Drawings & pins to send them.`, `${pinsHere.length} pin(s) op een tekening. Open Tekeningen & pins om ze te versturen.`)}{refusedPin ? ` ${reason(refusedPin)}` : ""}</p> : null}
            {pinsUnreachable ? <p>{text(`${pinsUnreachable} pin(s) on a drawing of a project that is not in your list right now. Ask your administrator for access.`, `${pinsUnreachable} pin(s) op een tekening van een project dat nu niet in je lijst staat. Vraag je beheerder om toegang.`)}</p> : null}
            {elsewhere.map((project) => <p key={project.id}>{text(`Also waiting in ${project.name}: ${project.count}. Open that project to send it.`, `Er wacht ook nog werk in ${project.name}: ${project.count}. Open dat project om het te versturen.`)}</p>)}
            {waitingQuery.data && !waitingQuery.data.length ? <p>{text("Nothing is waiting on this device.", "Er wacht niets op dit apparaat.")}</p> : null}
            {waitingQuery.isError && !waitingQuery.data ? <p role="alert">{text("Could not check what is waiting on this device. Close the app and open it again.", "Kon niet nagaan wat er op dit apparaat wacht. Sluit de app en open hem opnieuw.")}</p> : null}
          </section>
          {error ? <div className="operation-alert error" role="alert"><AlertTriangle size={17} /> {error}</div> : null}
          {notice ? <div className="operation-alert success" role="status"><CheckCircle2 size={17} /> {notice}</div> : null}

          <div className={`offline-manager-state ${summary ? "ready" : "empty"}`}>
            <span>{summary ? <CheckCircle2 size={20} /> : <HardDrive size={20} />}</span>
            <div>
              <strong>{summary
                ? text(`${summary.projects} project(s) available offline`, `${summary.projects} project(en) offline beschikbaar`)
                : text("Not yet fully downloaded", "Nog niet volledig opgehaald")}</strong>
              <small>{summary
                ? text(
                  `Last complete download ${new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "America/Paramaribo" }).format(new Date(summary.finishedAt))} · ${usage.files} files · ${humanSize(usage.bytes)}`,
                  `Laatst volledig opgehaald ${new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "America/Paramaribo" }).format(new Date(summary.finishedAt))} · ${usage.files} bestanden · ${humanSize(usage.bytes)}`,
                )
                : text(
                  "Only what you opened while online is on this device right now.",
                  "Op dit moment staat alleen wat je online hebt geopend op dit apparaat.",
                )}</small>
            </div>
          </div>

          {usage.usedBytes > usage.quotaBytes * 0.8 ? (
            <p className="offline-manager-quota">{text(
              `This device is almost full: ${humanSize(usage.usedBytes)} of ${humanSize(usage.quotaBytes)} in use.`,
              `Dit apparaat is bijna vol: ${humanSize(usage.usedBytes)} van ${humanSize(usage.quotaBytes)} in gebruik.`,
            )}</p>
          ) : null}

          <label className="check-field">
            <input type="checkbox" checked={includeFiles} disabled={busy} onChange={(event) => setIncludeFiles(event.target.checked)} />
            {text("Also download photos, 360° images and drawings (large)", "Ook foto’s, 360°-beelden en tekeningen ophalen (groot)")}
          </label>


          {busy ? (
            <div className="offline-manager-progress" role="status">
              <div className="offline-progress-track"><span style={{ width: `${percent}%` }} /></div>
              <p><Loader2 className="spin" size={14} /> {stepLabel}{progress?.bytes ? ` · ${humanSize(progress.bytes)}` : ""}</p>
            </div>
          ) : null}

          {!isOnline ? (
            <div className="operation-alert warning">
              <WifiOff size={18} />
              <div>
                <strong>{text("No connection right now", "Nu geen verbinding")}</strong>
                <span>{text("Downloading needs internet. What is already on the device stays usable.", "Ophalen vraagt internet. Wat al op het apparaat staat blijft bruikbaar.")}</span>
              </div>
            </div>
          ) : null}
          {/* Said plainly, because guessing wrong about this on site costs a day of work. */}
          <details className="report-fold offline-manager-explainer">
            <summary>{text("What works without a connection?", "Wat werkt zonder verbinding?")}</summary>
            <ul>
              <li>{text("Opening the app from the home screen, including after restarting the phone.", "De app openen vanaf het beginscherm, ook na het herstarten van de telefoon.")}</li>
              <li>{text("Reading every downloaded project: registers, issues, NCRs, inspections, documents, deadlines and the action centre.", "Elk opgehaald project lezen: registers, issues, NCR’s, inspecties, documenten, deadlines en het actiecentrum.")}</li>
              <li>{text("Photos, 360° images and drawings that were downloaded, including marking them.", "Opgehaalde foto’s, 360°-beelden en tekeningen bekijken en markeren.")}</li>
              <li>{text("Taking photos and marking them: they queue on the device and upload by themselves once there is a connection.", "Foto’s maken en markeren: ze wachten op het apparaat en gaan vanzelf omhoog zodra er verbinding is.")}</li>
              <li>{text("Writing a new issue, NCR, HSE record, register item or action: it is stored on the device, stands in the list marked as waiting, and is sent by itself.", "Een nieuw issue, NCR, HSE-registratie, registeritem of actie schrijven: het wordt op het apparaat opgeslagen, staat in de lijst als wachtend en wordt vanzelf verstuurd.")}</li>
            </ul>
            <h3>{text("What still needs a connection", "Waar nog verbinding voor nodig is")}</h3>
            <ul>
              <li>{text("Changing a record that already exists: a status update, a verification, a signature or a decision on a contractor submission. This device cannot know what that record looks like right now.", "Een bestaande registratie wijzigen: een status bijwerken, verifiëren, ondertekenen of een besluit over een aannemersindiening. Dit apparaat kan niet weten hoe die registratie er nu uitziet.")}</li>
              <li>{text("Filling in an inspection, importing a BOQ, and attaching a document file to a register item.", "Een inspectie invullen, een BOQ importeren en een documentbijlage aan een registeritem hangen.")}</li>
              <li>{text("Submitting or freezing the day report, sending a link to a contractor, notifications on your device and the weather.", "Het dagrapport indienen of vastzetten, een link naar een aannemer sturen, meldingen op je apparaat en het weer.")}</li>
            </ul>
          </details>
        </div>

        <footer className="modal-actions offline-manager-actions">
          {confirmingClear ? (
            <>
              <span className="offline-clear-warning">{text("Remove every downloaded project, file and unsent form draft from this device? Records, photos and drawing pins that are still waiting to be sent are kept and still sent.", "Alle opgehaalde projecten, bestanden en niet-verstuurde conceptformulieren van dit apparaat verwijderen? Registraties, foto’s en tekeningpinnen die nog wachten blijven staan en worden nog verstuurd.")}</span>
              <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setConfirmingClear(false)}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button>
              <button className="ui-button ui-button--danger ui-button--md" type="button" disabled={clearing} onClick={() => void removeOfflineCopy()}>{clearing ? <Loader2 className="spin" size={15} /> : <Trash2 size={15} />} {text("Remove", "Verwijderen")}</button>
            </>
          ) : (
            <>
              <button className="ui-button ui-button--danger ui-button--md" type="button" disabled={busy || (!usage.files && !usage.snapshots && !summary)} onClick={() => setConfirmingClear(true)}><Trash2 size={15} /> {text("Remove offline copy", "Offline kopie verwijderen")}</button>
              {busy
                ? <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => abortRef.current?.abort()}><Square size={15} aria-hidden="true" /> {text("Stop", "Stoppen")}</button>
                : <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={!isOnline} onClick={() => void start()}><CloudDownload size={15} /> {summary ? text("Update offline copy", "Offline kopie bijwerken") : text("Make everything available offline", "Alles offline beschikbaar maken")}</button>}
            </>
          )}
        </footer>
      </section>
    </div>
  );
}
