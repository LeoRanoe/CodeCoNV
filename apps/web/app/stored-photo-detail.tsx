"use client";

import { PortalSharePanel } from "@/app/portal-share-panel";
import { RecordReportExport } from "@/app/record-report-export";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AlertTriangle, ChevronLeft, ChevronRight, CircleDot, Download, ExternalLink, HardDrive, Loader2, RefreshCw, ScanLine, Image as ImageIcon, Trash2, X, Save } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { askConfirm } from "@/app/ask-dialog";
import { SpecFields } from "@/app/forms/spec-fields";
import { cleanSpecValues, specMissing, type SpecValues } from "@/lib/forms/spec-forms";
import { useLanguage } from "@/lib/i18n";
import { userFacingError } from "@/lib/user-facing-error";
import { keptPhotoSpec } from "@/lib/images/photo-spec.mjs";
import { readableFileLabel } from "@/lib/media/photo-library.mjs";
import { downloadProjectFile, loadProjectFileObjectUrl, openProjectFile } from "@/lib/storage/gateway";
import { createFileOriginResolver } from "@/lib/supabase/file-origins";
import { createVisualCapture, updateVisualCaptureSpec, type FileRecord, type OperationSnapshot, type VisualAnnotation } from "@/lib/supabase/operations";
import { PanoramaViewer } from "@/app/visual-evidence-workspace";
import type { BuildingOption } from "@/app/building-picker";
import { ModalLayer } from "@/app/forms/modal-layer";

/**
 * One stored photo on a screen of its own.
 *
 * A photo is shown in more than one place — the library, the strip under a finding, a
 * report screen — and it has to behave the same everywhere: tapping it says what the app
 * knows about the picture and offers what can be done with it. One component, so the
 * places cannot drift apart.
 */
function humanSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StoredImage({ client, file }: { client: SupabaseClient; file: FileRecord }) {
  const { text } = useLanguage();
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    void loadProjectFileObjectUrl(client, file.id).then((url) => {
      objectUrl = url;
      if (active) setSource(url);
      else URL.revokeObjectURL(url);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attempt, client, file.id]);

  if (failed) {
    return <span className="media-preview-error">
      <ImageIcon size={20} />
      <small>{text("Image unavailable", "Beeld niet beschikbaar")}</small>
      <button type="button" onClick={() => { setFailed(false); setSource(""); setAttempt((value) => value + 1); }}><RefreshCw size={14} /> {text("Retry", "Opnieuw")}</button>
    </span>;
  }
  if (!source) return <span className="media-preview-loading"><Loader2 className="spin" size={20} /></span>;
  // A private object URL cannot pass through the Next image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="media-detail-image" src={source} alt={file.original_name} />;
}

/**
 * A 360° photo opened from the library gets the same interactive sphere it gets everywhere
 * else — not a flat, cropped strip. The markers already placed on it are shown for context;
 * placing a new one still happens through "Mark a problem on this photo" below, which hands
 * off into Visual Evidence.
 */
function StoredPanorama({ client, file, markers }: { client: SupabaseClient; file: FileRecord; markers: VisualAnnotation[] }) {
  const { text } = useLanguage();
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let objectUrl = "";
    void loadProjectFileObjectUrl(client, file.id).then((url) => {
      objectUrl = url;
      if (active) setSource(url);
      else URL.revokeObjectURL(url);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attempt, client, file.id]);

  if (failed) {
    return <div className="visual-load-state error"><AlertTriangle size={21} /> {text("The secured 360° image could not be loaded.", "Het beveiligde 360°-beeld kon niet worden geladen.")} <button type="button" onClick={() => { setFailed(false); setSource(""); setAttempt((value) => value + 1); }}><RefreshCw size={14} /> {text("Retry", "Opnieuw")}</button></div>;
  }
  if (!source) return <div className="visual-load-state"><Loader2 className="spin" size={21} /> {text("Loading secured 360° image…", "Beveiligd 360°-beeld laden…")}</div>;
  return (
    <>
      <PanoramaViewer imageUrl={source} annotations={markers} pendingPoint={null} focusAnnotationId={null} onPoint={() => undefined} onSelectAnnotation={() => undefined} />
      <div className="visual-stage-help"><CircleDot size={15} /><span>{text("Drag to look around, pinch to zoom.", "Sleep om rond te kijken, knijp om te zoomen.")}</span></div>
    </>
  );
}

const intoView = (node: HTMLElement | null) => node?.scrollIntoView({ block: "nearest" });

export function StoredPhotoDetail({ data, buildings, file, client, busy, run, close, openMarking, projectId, stackFiles = [file], showFolder = false, onDelete, onDescribe, openRecord, onPrevious, onNext }: {
  data: OperationSnapshot;
  buildings: BuildingOption[];
  file: FileRecord;
  client: SupabaseClient;
  busy: boolean;
  run: (operation: () => Promise<unknown>, success: string) => Promise<boolean>;
  close: () => void;
  /** Where the marking screen lives; without it the photo simply has no marking button. */
  openMarking?: (fileId: string) => void;
  projectId: string;
  stackFiles?: FileRecord[];
  /**
   * Where the file is filed. Only the asset library asks that question: the photo screen
   * shows project photos under the day they were taken and has no folders of its own, so a
   * folder there is a place the user cannot go.
   */
  showFolder?: boolean;
  onDelete?: (files: FileRecord[]) => void;
  onDescribe?: (files: FileRecord[]) => void;
  /** Opens a linked record; without it the linked records are only named. */
  openRecord?: (tab: string, recordId: string, kind: string) => void;
  /** The photo beside this one in the list it was opened from; absent at the ends. */
  onPrevious?: () => void;
  onNext?: () => void;
}) {
  const { language, locale, text } = useLanguage();
  const isImage = file.mime_type.startsWith("image/");
  const capture = data.visualCaptures.find((item) => item.file_id === file.id) ?? null;
  // Photo purpose, discipline and related record (the specification's Photos form).
  const [photoSpec, setPhotoSpec] = useState<SpecValues>(() => (capture?.spec ?? {}) as SpecValues);
  const [originalError, setOriginalError] = useState("");
  const [fileError, setFileError] = useState("");
  // The window stays when the user goes to the next photo; what was typed for the previous one does not.
  const [specFileId, setSpecFileId] = useState(file.id);
  if (specFileId !== file.id) {
    setSpecFileId(file.id);
    setPhotoSpec((capture?.spec ?? {}) as SpecValues);
    setOriginalError("");
    setFileError("");
  }
  const photoSpecMissing = specMissing("photo", photoSpec, language);
  const photoSpecChanged = JSON.stringify(cleanSpecValues("photo", photoSpec)) !== JSON.stringify(cleanSpecValues("photo", (capture?.spec ?? {}) as SpecValues));
  const leave = async (go: () => void) => {
    if (photoSpecChanged && !await askConfirm({ title: text("Close without saving the classification?", "Sluiten zonder de classificatie op te slaan?"), action: text("Close", "Sluiten") })) return;
    go();
  };
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const go = event.key === "ArrowLeft" ? onPrevious : event.key === "ArrowRight" ? onNext : undefined;
      if (!go || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      // Arrows belong to a field and to the 360° picture, and to a window that lies over this one.
      if (event.target instanceof Element && event.target.closest("input, select, textarea, [contenteditable='true'], .panorama-viewer")) return;
      if (dialogRef.current?.closest("[inert]")) return;
      event.preventDefault();
      void leave(go);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });
  const savePhotoClassification = () => {
    if (!capture) return;
    const values = { ...cleanSpecValues("photo", photoSpec), ...keptPhotoSpec(capture.spec) };
    void run(() => updateVisualCaptureSpec(client, capture.id, values), text("Photo classification saved.", "Fotoclassificatie opgeslagen."));
  };
  const transfer = (operation: Promise<unknown>) => {
    setFileError("");
    void operation.catch(() => setFileError(text("The file could not be opened. Check the connection and try again.", "Het bestand kon niet worden geopend. Controleer de verbinding en probeer opnieuw.")));
  };
  const markers = capture
    ? data.visualAnnotations.filter((annotation) => annotation.capture_id === capture.id && annotation.status === "active")
    : [];
  const folderName = data.mediaFolders.find((item) => item.id === file.folder_id)?.name ?? text("Unfiled", "Zonder map");
  const buildingName = buildings.find((building) => building.id === file.building_id)?.name ?? "—";
  const origins = useMemo(() => createFileOriginResolver(data).origins(file.id), [data, file.id]);
  const recordTab = (kind: string, recordId: string) => kind === "finding"
    ? data.findings.find((finding) => finding.id === recordId)?.finding_type === "ncr" ? "ncr" : "findings"
    : ({ inspection: "inspections", hse: "hse", register: "registers" } as Record<string, string>)[kind];
  const moment = (value: string | null | undefined) => value
    ? new Intl.DateTimeFormat(locale, { dateStyle: "full", timeStyle: "short", timeZone: "America/Paramaribo" }).format(new Date(value))
    : "—";

  /**
   * Marking a problem happens on a capture: the app's word for a picture that can carry
   * markers. A photo that arrived through the library or through a record does not have
   * one until it is asked for; the first mark makes it, on the file that is already there.
   */
  const markProblem = async () => {
    if (!openMarking) return;
    if (capture) {
      close();
      openMarking(file.id);
      return;
    }
    setFileError("");
    const okay = await run(
      () => createVisualCapture(client, {
        projectId,
        buildingId: file.building_id || buildings[0]?.id || "",
        fileId: file.id,
        captureType: "photo",
        title: readableFileLabel(file, {
          kindLabel: text("Photo", "Foto"),
          formatDate: (value) => value ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "America/Paramaribo" }).format(new Date(value)) : "",
        }),
        locationLabel: buildingName,
        capturedAt: file.created_at,
      }).then(() => undefined, (caught: unknown) => {
        // The page says it too, but behind this window.
        setFileError(userFacingError(caught, text));
        throw caught;
      }),
      text("This photo can now carry marked problems.", "Op deze foto kunnen nu problemen worden gemarkeerd."),
    );
    if (!okay) return;
    close();
    openMarking(file.id);
  };

  const isPanorama = capture?.capture_type === "panorama" && stackFiles.length <= 1;

  return (
    <ModalLayer>
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && void leave(close)}>
      <section ref={dialogRef} className={`modal media-detail-modal${isPanorama ? " media-detail-modal-panorama" : ""}`} role="dialog" aria-modal="true" aria-labelledby="stored-photo-title">
        <header className="modal-header">
          <div>
            <h2 id="stored-photo-title">{capture?.title?.trim() || readableFileLabel(file, {
              kindLabel: isImage ? text("Photo", "Foto") : text("File", "Bestand"),
              formatDate: (value) => value ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "America/Paramaribo" }).format(new Date(value)) : "",
            })}</h2>
            <p>{stackFiles.length > 1 ? text(`${stackFiles.length} photo stack`, `Fotostapel met ${stackFiles.length} foto's`) : capture?.capture_type === "panorama" ? "360°" : isImage ? text("Photo", "Foto") : text("File", "Bestand")}</p>
            {capture?.description?.trim() ? <p>{capture.description.trim()}</p> : null}
          </div>
          {onPrevious || onNext ? <div className="media-detail-browse">
            <button className="modal-close" type="button" disabled={!onPrevious} onClick={() => onPrevious && void leave(onPrevious)} aria-label={text("Previous photo", "Vorige foto")}><ChevronLeft size={18} /></button>
            <button className="modal-close" type="button" disabled={!onNext} onClick={() => onNext && void leave(onNext)} aria-label={text("Next photo", "Volgende foto")}><ChevronRight size={18} /></button>
          </div> : null}
          <button className="modal-close" type="button" onClick={() => void leave(close)} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>

        <div className="modal-body media-detail-body" key={file.id}>
          {stackFiles.length > 1 ? <div className="media-stack-detail-strip">{stackFiles.map((frame) => <figure key={frame.id}><StoredImage client={client} file={frame} /><figcaption>{frame.original_name}</figcaption></figure>)}</div> : isPanorama ? <StoredPanorama client={client} file={file} markers={markers} /> : isImage ? <StoredImage client={client} file={file} /> : <span className="media-file-icon"><HardDrive size={28} /></span>}
          <dl className="media-detail-facts">
            <div><dt>{text("Building", "Gebouw")}</dt><dd>{buildingName}</dd></div>
            <div><dt>{text("Location", "Locatie")}</dt><dd>{capture?.location_label || "—"}</dd></div>
            <div><dt>{text("Taken", "Gemaakt")}</dt><dd>{moment(capture?.captured_at ?? file.created_at)}</dd></div>
            {showFolder ? <div><dt>{text("Folder", "Map")}</dt><dd>{folderName}</dd></div> : null}
            <div><dt>{text("File", "Bestand")}</dt><dd title={file.original_name}>{file.original_name}</dd></div>
            <div><dt>{text("Size", "Grootte")}</dt><dd>{humanSize(file.size_bytes)}</dd></div>
            {(() => {
              // F05: whether the stored file is the original, and the original's fingerprint.
              const original = (capture?.spec as { _original?: { sha256?: string; size?: number; stored?: string; file_id?: string; name?: string } } | null | undefined)?._original;
              if (!original?.sha256) return null;
              return (
                <div data-photo-original={original.stored}><dt>{text("Original", "Origineel")}</dt>
                  <dd title={`SHA-256 ${original.sha256}`}>{original.file_id
                    ? <button type="button" className="ui-button ui-button--quiet ui-button--md" onClick={() => { setOriginalError(""); void downloadProjectFile(client, original.file_id!, original.name ?? file.original_name).catch((caught) => setOriginalError(userFacingError(caught, text))); }}><Download size={15} /> {text("Download original", "Origineel downloaden")}</button>
                    : original.stored === "reduced_copy" ? text(`Reduced copy stored; original ${humanSize(Number(original.size ?? 0))}`, `Verkleinde kopie bewaard; origineel ${humanSize(Number(original.size ?? 0))}`) : text("Stored unchanged", "Ongewijzigd bewaard")}
                    {originalError ? <small className="field-error" role="alert">{originalError}</small> : null}</dd></div>
              );
            })()}
            {file.document_code ? <div><dt>{text("Document code", "Documentcode")}</dt><dd>{file.document_code}</dd></div> : null}
            <div><dt>{text("Marked problems", "Gemarkeerde problemen")}</dt><dd>{markers.length}</dd></div>
          </dl>
          {markers.length ? (
            <div className="media-detail-links">
              <strong>{text("Marked on this photo", "Op deze foto gemarkeerd")}</strong>
              <ul className="media-detail-markers">
                {markers.slice(0, 6).map((marker) => (
                  <li key={marker.id}><b className={`marker-dot tone-${marker.severity ?? "medium"}`} />{marker.title || text("Marked problem", "Gemarkeerd probleem")}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {capture ? (
            <div className="media-detail-spec">
              <SpecFields form="photo" values={photoSpec} onChange={setPhotoSpec} text={text} language={language} heading={text("Photo classification", "Fotoclassificatie")} />
              <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || !photoSpecChanged || photoSpecMissing.length > 0} onClick={savePhotoClassification}>
                <Save size={15} aria-hidden="true" />
                {text("Save classification", "Classificatie opslaan")}
              </button>
            </div>
          ) : null}
          <div className="media-detail-links">
            <strong>{text("Linked records", "Gekoppelde registraties")}</strong>
            <span className="media-origin-chips">{origins.length
              ? origins.map((origin) => {
                const tab = recordTab(origin.kind, origin.recordId);
                return openRecord && tab
                  ? <button className="media-origin-chip" type="button" title={origin.title} key={`${origin.kind}:${origin.recordId}`} onClick={() => void leave(() => { close(); openRecord(tab, origin.recordId, origin.kind); })}>{origin.number || origin.kind}</button>
                  : <em className="media-origin-chip" title={origin.title} key={`${origin.kind}:${origin.recordId}`}>{origin.number || origin.kind}</em>;
              })
              : <em className="media-origin-chip">{text("Not linked to a record yet", "Nog niet aan een registratie gekoppeld")}</em>}</span>
          </div>
          {/* Release this photo to the client portal (21.1 Photos & Site Updates). */}
          <PortalSharePanel client={client} projectId={projectId} recordType="file" recordId={file.id} recordTitle={file.original_name.replace(/\.[^.]+$/, "")} defaultAudience="client" />
          {/* G08 · Rapportsjablonen §7.4 / §12.2: a photo record has Export and Export data like every other record. */}
          {capture?.capture_number ? <RecordReportExport client={client} projectId={projectId} recordId={capture.id} form="photo" /> : null}
          {fileError ? <p className="field-error" role="alert" ref={intoView}>{fileError}</p> : null}
        </div>

        <footer className="modal-actions media-detail-actions">
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => transfer(downloadProjectFile(client, file.id, file.original_name))}><Download size={15} /> {text("Download", "Downloaden")}</button>
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => transfer(openProjectFile(client, file.id, file.original_name))}><ExternalLink size={15} /> {text("Open file", "Bestand openen")}</button>
          {onDescribe && isImage ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => onDescribe(stackFiles)}><ScanLine size={15} /> {text(stackFiles.length > 1 ? "Describe stack" : "Describe photo", stackFiles.length > 1 ? "Stapel omschrijven" : "Foto omschrijven")}</button> : null}
          {onDelete ? <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => onDelete(stackFiles)}><Trash2 size={15} aria-hidden="true" /> {text(stackFiles.length > 1 ? "Remove stack" : "Remove", stackFiles.length > 1 ? "Stapel verwijderen" : "Verwijderen")}</button> : null}
          {isImage && openMarking ? (
            <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => void leave(() => void markProblem())}>
              <ScanLine size={15} /> {markers.length ? text("Mark another problem", "Nog een probleem markeren") : text("Mark a problem on this photo", "Probleem op deze foto markeren")}
            </button>
          ) : null}
        </footer>
      </section>
    </div>
    </ModalLayer>
  );
}
