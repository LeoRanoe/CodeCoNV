"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { Images, Loader2, Save, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import type { BuildingOption } from "@/app/building-picker";
import type { DrawingLocation } from "@/app/drawing-location-picker";
import { AttachmentButtons } from "@/app/forms/attachment-buttons";
import { FormAutoBar, autoBarItems } from "@/app/forms/form-auto-bar";
import { formIcons } from "@/app/forms/form-icons";
import { LocationBlock, LocationDetailContext, LocationGridSinkContext } from "@/app/forms/location-block";
import { RecordBuildingsField, RecordFormShell } from "@/app/forms/record-form-shell";
import { RecordSignatures } from "@/app/forms/contractor-signature";
import { SheetCard } from "@/app/forms/sheet-card";
import { SpecFields } from "@/app/forms/spec-fields";
import { LocationPicker } from "@/app/location-picker";
import { SignatureField, type HandwrittenSignature } from "@/app/signature-pad";
import { cleanSpecValues, specMissing, type SpecValues } from "@/lib/forms/spec-forms";
import { readPhotoCaptureTime } from "@/lib/images/exif-direction.mjs";
import { photoAccept, photoRefusalMessage, prepareCameraPhotos, untouchedSourceOf } from "@/lib/images/normalize-image";
import { useLanguage } from "@/lib/i18n";
import { clearFormDraft } from "@/lib/offline/form-drafts";
import { fingerprintOriginal, listOfflineUploads, prepareEvidencePhoto, queueOfflineUpload } from "@/lib/offline/upload-queue";
import { useFormAutosave } from "@/lib/offline/use-form-autosave";
import type { FileRecord, LocationNode } from "@/lib/supabase/operations";

/** `untouched`: the HEIC/GIF/AVIF bytes when `file` is the JPEG made from them. */
type DraftPhoto = { file: File; untouched?: File; capturedAt: string | null };
type QueuedPhoto = DraftPhoto & { url: string };
type PhotoDraft = {
  title: string; caption: string; spec: SpecValues; takenAt: string; takenAtTouched?: boolean; drawing: DrawingLocation | null; buildingIds: string[]; nodeId: string;
  photos?: DraftPhoto[];
  /** Drafts written before the capture time was kept with each photo. */
  files?: File[];
};

const localInput = (iso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Paramaribo", dateStyle: "short", timeStyle: "short" }).format(new Date(iso)).replace(" ", "T");
const fromLocalInput = (value: string) => new Date(`${value}:00-03:00`).toISOString();

/**
 * V5-01 · Excel `Photos` rows 1-11 and `Sign-off Workflow` row 14 (PHOTO-LOG-SUPERVISION), mockup 01: the Photos form of
 * the Workspace. One continuous page: auto bar (Record ID, Photo date/time, Taken by, Status), Title, then 1 Photos
 * (upload with camera or file, caption), 2 Classification (purpose → category, discipline, related record),
 * 3 Location (the shared Location block) and 4 Sign-off (the taker confirms with their account; final on save, no
 * reviewer). Each photo becomes its own PH record (<PROJECT>-PH-<YYYY>-<NNNN>, numbered by the database) with the
 * original file kept. The photo library stays one tap away for browsing, 360° and the other media functions.
 *
 * A saved or discarded form is replaced by a new one, so the next photos start empty with an autosave of their own.
 */
export function PhotoRecordForm(props: Omit<ComponentProps<typeof PhotoRecordSheet>, "startNew">) {
  const [round, setRound] = useState(0);
  return <PhotoRecordSheet key={round} {...props} startNew={() => setRound((current) => current + 1)} />;
}

function PhotoRecordSheet({
  client,
  projectId,
  organizationId,
  buildings,
  defaultBuildingId,
  reportId,
  files: projectFiles,
  locationNodes,
  maxFileSizeMb,
  currentUserName,
  busy,
  run,
  folderId,
  syncNow,
  close,
  openLibrary,
  startNew,
}: {
  client: SupabaseClient;
  projectId: string;
  organizationId: string;
  buildings: BuildingOption[];
  defaultBuildingId: string;
  reportId: string | null;
  files: FileRecord[];
  locationNodes: LocationNode[];
  maxFileSizeMb: number;
  currentUserName: string;
  busy: boolean;
  run: (operation: () => Promise<unknown>, success: string | (() => string)) => Promise<boolean>;
  /** The folder photos of this building are filed in, when it exists already. */
  folderId: (buildingId: string) => string | null;
  syncNow: () => Promise<unknown>;
  close: () => void;
  openLibrary: () => void;
  startNew: () => void;
}) {
  const { text, language } = useLanguage();
  const draftKey = `photo-record:${projectId}`;
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [spec, setSpec] = useState<SpecValues>({});
  const [takenAt, setTakenAt] = useState(() => new Date().toISOString());
  const [takenAtTouched, setTakenAtTouched] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [photos, setPhotos] = useState<QueuedPhoto[]>([]);
  const [fileError, setFileError] = useState("");
  const [drawing, setDrawing] = useState<DrawingLocation | null>(null);
  const [buildingIds, setBuildingIds] = useState<string[]>(defaultBuildingId ? [defaultBuildingId] : []);
  const [nodeId, setNodeId] = useState("");
  /** Mockup 01: the maker signs by hand ("Taken by · Sign now"); the signature is kept with every photo record. */
  const [signature, setSignature] = useState<HandwrittenSignature | null>(null);
  const [restored, setRestored] = useState(false);
  /** Photos already in the device queue: a second tap on Save after a failure does not file them again. */
  const queuedFiles = useRef(new Map<File, string>());
  const buildingId = buildingIds[0] ?? defaultBuildingId;
  const limitMb = Math.min(20, maxFileSizeMb || 20);

  // The fields and the photos themselves are kept on this device while the form is filled in, and come back when it opens again.
  const autosave = useFormAutosave<PhotoDraft>({
    id: draftKey,
    value: { title, caption, spec, takenAt, takenAtTouched, drawing, buildingIds, nodeId, photos: photos.map(({ file, untouched, capturedAt }) => ({ file, untouched, capturedAt })) },
    restore: (value) => {
      const saved = value.photos ?? (value.files ?? []).map((file) => ({ file, capturedAt: null }));
      setTitle(value.title); setCaption(value.caption); setSpec(value.spec ?? {}); setTakenAt(value.takenAt); setTakenAtTouched(value.takenAtTouched ?? true);
      setDrawing(value.drawing); if (value.buildingIds?.length) setBuildingIds(value.buildingIds); setNodeId(value.nodeId ?? "");
      setPhotos(saved.map((photo) => ({ ...photo, url: URL.createObjectURL(photo.file) })));
      setRestored(true);
    },
  });
  const finish = async () => {
    autosave.clear();
    // The next form reads the draft when it opens, so this one has to be gone first.
    await clearFormDraft(draftKey);
    startNew();
  };
  useEffect(() => () => { for (const photo of photos) URL.revokeObjectURL(photo.url); }, [photos]);

  const addFiles = async (list: FileList) => {
    const { photos: usable, refused } = await prepareCameraPhotos(list, limitMb * 1024 * 1024);
    const accepted: QueuedPhoto[] = await Promise.all(usable.map(async (file) => {
      const untouched = untouchedSourceOf(file);
      return { file, untouched, url: URL.createObjectURL(file), capturedAt: await readPhotoCaptureTime(untouched ?? file) };
    }));
    setFileError(photoRefusalMessage(refused, text, limitMb));
    if (!accepted.length) return;
    setPhotos((current) => [...current, ...accepted]);
    // Row 10: the photo date/time is the capture time from the photo (EXIF), else now; a correction by hand is kept.
    const exif = accepted.find((photo) => photo.capturedAt)?.capturedAt;
    if (exif && !takenAtTouched && !photos.length) setTakenAt(exif);
  };
  const removePhoto = (index: number) => setPhotos((current) => {
    URL.revokeObjectURL(current[index].url);
    return current.filter((_, position) => position !== index);
  });

  const placeName = useMemo(() => {
    const node = locationNodes.find((item) => item.id === nodeId);
    const building = buildings.find((item) => item.id === buildingId);
    return [building?.name, node ? `${node.code} ${node.name}`.trim() : ""].filter(Boolean).join(" · ");
  }, [buildingId, buildings, locationNodes, nodeId]);
  const dateText = new Intl.DateTimeFormat(language === "nl" ? "nl-NL" : "en-GB", { timeZone: "America/Paramaribo", dateStyle: "medium", timeStyle: "short" }).format(new Date(takenAt));
  // Row 2.1: suggested as "<Type / Category> – <Location> – <date>"; the user may overwrite it.
  const suggestedTitle = [String(spec.photo_category ?? "") || String(spec.photo_purpose ?? ""), placeName, dateText.split(",")[0]].filter(Boolean).join(" – ").slice(0, 120);
  const effectiveTitle = (title.trim() || suggestedTitle).slice(0, 120);

  const stillNeeded = [
    photos.length ? "" : text("Photo upload", "Foto uploaden"),
    ...specMissing("photo", spec, language, ["building_area"]),
    buildingId ? "" : text("Work location", "Werklocatie"),
    effectiveTitle ? "" : text("Title", "Titel"),
    signature ? "" : text("Sign-off", "Ondertekening"),
  ].filter(Boolean);

  const relatedLink = (): { recordType: "finding" | "inspection" | "hse" | "register_entry"; recordId: string } | null => {
    const ref = String(spec.related_record_ref ?? "");
    const [kind, id] = ref.split(":");
    if (!id) return null;
    // An NCR is a finding of its own type.
    if (kind === "finding" || kind === "ncr") return { recordType: "finding", recordId: id };
    if (kind === "inspection") return { recordType: "inspection", recordId: id };
    if (kind === "hse") return { recordType: "hse", recordId: id };
    if (kind === "register") return { recordType: "register_entry", recordId: id };
    return null;
  };

  const save = async () => {
    if (stillNeeded.length) return;
    const stored = cleanSpecValues("photo", spec);
    const link = relatedLink();
    const signedAt = new Date().toISOString();
    let keptOnDevice = false;
    const okay = await run(async () => {
      for (const photo of photos) {
        if (queuedFiles.current.has(photo.file)) continue;
        const prepared = prepareEvidencePhoto(photo.file);
        const queued = await queueOfflineUpload({
          projectId,
          buildingId,
          reportId,
          folderId: folderId(buildingId),
          folderName: text("Daily progress", "Dagvoortgang"),
          kind: "photo",
          file: prepared.blob,
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          title: effectiveTitle,
          description: caption.trim(),
          locationLabel: placeName,
          locationNodeId: nodeId || null,
          // Row 10: each photo keeps its own EXIF capture time; the form's (corrected) time is used when it has none.
          capturedAt: photo.capturedAt && !takenAtTouched ? photo.capturedAt : takenAt,
          originalSize: (photo.untouched ?? photo.file).size,
          queuedSize: prepared.blob.size,
          compressed: prepared.compressed,
          original: await fingerprintOriginal(photo.untouched ?? photo.file),
          sourcePhoto: photo.untouched,
          spec: {
            ...stored,
            // PHOTO-LOG-SUPERVISION: the taker signs by hand and confirms; final on save, no reviewer.
            workflow_profile: "PHOTO-LOG-SUPERVISION",
            workflow_status: "Submitted",
            taken_by: currentUserName,
            signed_by: signature?.name || currentUserName,
            signed_at: signature?.signedAt || signedAt,
            attestation: "handwritten",
            signature_image: signature?.image ?? null,
            ...(photo.capturedAt ? { exif_capture_at: photo.capturedAt } : {}),
          },
          drawingPin: drawing ? { fileId: drawing.fileId, pageNumber: drawing.pageNumber, xRatio: drawing.xRatio, yRatio: drawing.yRatio, ...(drawing.area?.length ? { area: drawing.area } : {}) } : null,
          recordLink: link ? { organizationId, ...link, relationship: "evidence" } : null,
        });
        queuedFiles.current.set(photo.file, queued.id);
      }
      // The photos are in the device queue from here on. A send that does not go through leaves them there;
      // it must not keep the form filled, because saving again filed the same photos a second time.
      // The draft goes first: closing the app while they are sent must not offer the same photos again.
      autosave.clear();
      if (navigator.onLine) await syncNow().catch(() => undefined);
      const queuedIds = [...queuedFiles.current.values()];
      keptOnDevice = (await listOfflineUploads(projectId).catch(() => [])).some((item) => queuedIds.includes(item.id));
    }, () => !keptOnDevice
      ? text(`${photos.length} photo(s) saved as photo records.`, `${photos.length} foto('s) opgeslagen als fotoregistraties.`)
      : navigator.onLine
        ? text("Not uploaded yet. The photos are kept on this device and are sent again later.", "Nog niet geüpload. De foto's blijven op dit apparaat en worden later opnieuw verstuurd.")
        : text("Saved on this device. Sent when you're online.", "Opgeslagen op dit apparaat. Wordt verstuurd zodra je online bent."));
    if (okay) await finish();
  };

  return (
    <RecordFormShell
      title={text("Photos", "Foto's")}
      icon={formIcons.photos}
      busy={busy}
      className="wide sectioned-record-form photo-record-form"
      headerAside={(
        <>
          {restored ? <span className="daily-log-draft" role="status">{text("Draft restored", "Concept hersteld")}</span> : null}
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={openLibrary}><Images size={15} /> {text("Photo library", "Fotobibliotheek")}</button>
        </>
      )}
    >
      <div className="photo-record-body" data-sheet-form="photo">
        <FormAutoBar items={autoBarItems({
          idLabel: text("Record ID", "Registratienummer"),
          idValue: text("On save", "Bij opslaan"),
          idNote: text("one per photo", "één per foto"),
          dateLabel: text("Photo date/time", "Datum/tijd foto"),
          dateValue: correcting ? (
            <input className="form-auto-bar-input" type="datetime-local" aria-label={text("Photo date/time", "Datum/tijd foto")} value={localInput(takenAt)} max={localInput(new Date().toISOString())}
              onChange={(event) => { if (event.target.validity.valid && event.target.value) { setTakenAt(fromLocalInput(event.target.value)); setTakenAtTouched(true); } }}
              onBlur={() => setCorrecting(false)} autoFocus />
          ) : (
            <button type="button" className="form-auto-correct" onClick={() => setCorrecting(true)} aria-label={text(`Photo date/time ${dateText}, tap to correct`, `Datum/tijd foto ${dateText}, tik om te corrigeren`)}>{dateText}</button>
          ),
          byLabel: text("Taken by", "Genomen door"),
          byValue: currentUserName || "—",
          statusValue: text("Draft", "Concept"),
          text,
        })} />
        <section className="record-section spec-section sheet-form photo-sheet" aria-label={text("Form", "Formulier")}>
          <div className="sheet-title-row" data-sheet-title>
            <label className="form-field sheet-slot">
              <span className="sheet-slot-label">{text("Title", "Titel")} <em className="record-section-required">*</em></span>
              <input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder={suggestedTitle || text("Short title", "Korte titel")} />
            </label>
          </div>

          <SheetCard number={1} title={text("Photos", "Foto's")} hint={text("Take or upload one or more photos", "Neem of upload een of meer foto's")}>
            <div className="form-field photo-record-upload" data-spec-field="photo_upload">
              <span>{text("Photo upload", "Foto uploaden")} <em className="record-section-required">*</em></span>
              <AttachmentButtons cameraAccept={photoAccept} fileAccept={photoAccept} onFiles={(list) => void addFiles(list)} hint={text(`JPG, PNG, HEIC · up to ${limitMb} MB each · the original is kept`, `JPG, PNG, HEIC · tot ${limitMb} MB per foto · het origineel blijft bewaard`)}>
                {photos.map((photo, index) => (
                  <span className="photo-record-thumb" key={photo.url}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.url} alt={text(`Photo ${index + 1}`, `Foto ${index + 1}`)} />
                    <button type="button" className="spec-chip-remove" onClick={() => removePhoto(index)} aria-label={text(`Remove photo ${index + 1}`, `Foto ${index + 1} verwijderen`)}><Trash2 size={14} aria-hidden="true" /></button>
                  </span>
                ))}
              </AttachmentButtons>
              {fileError ? <p className="field-error" role="alert">{fileError}</p> : null}
            </div>
            <label className="form-field" data-spec-field="caption">
              <span>{text("Caption / observation", "Onderschrift / waarneming")}</span>
              <input value={caption} maxLength={250} onChange={(event) => setCaption(event.target.value)} placeholder={text("One sentence: what does the photo show?", "Eén zin: wat laat de foto zien?")} />
              <small className="form-helper">{text("Short, not a report", "Kort, geen rapport")}</small>
            </label>
          </SheetCard>

          <SheetCard number={2} title={text("Classification", "Classificatie")} hint={text("Why was it taken?", "Waarom is hij genomen?")}>
            {/* Mockup 01: purpose on its own row; category beside the work discipline; the related record under them. */}
            <SpecFields form="photo" values={spec} onChange={setSpec} text={text} language={language} grid={[["photo_purpose", 12], ["photo_category", 6], ["discipline", 6], ["related_record", 6]]} />
          </SheetCard>

          <SheetCard number={3} title={text("Location", "Locatie")} hint={text("Pick the drawing and tap the spot", "Kies de tekening en tik de plek aan")}>
            {/* G03: a pin on a drawing with a grid fills the exact location (L3) while it is empty or still the suggestion. */}
            <LocationGridSinkContext.Provider value={(fill, previous) => setSpec((current) => { const now = String(current.location_detail ?? "").trim(); return !now || now === previous ? { ...current, location_detail: fill.slice(0, 120) } : current; })}>
            <LocationDetailContext.Provider value={<SpecFields form="photo" values={spec} onChange={setSpec} text={text} language={language} only={["location_detail"]} />}>
            <LocationBlock id="photo" client={client} files={projectFiles} buildings={buildings} buildingId={buildingId} value={drawing} onChange={setDrawing}
              onPlace={({ buildingId: drawingBuilding, levelNodeId }) => {
                if (drawingBuilding && buildings.some((building) => building.id === drawingBuilding)) setBuildingIds([drawingBuilding]);
                setNodeId(levelNodeId);
              }}>
              <RecordBuildingsField id="photo-buildings" buildings={buildings} value={buildingIds} onChange={(next) => { setBuildingIds(next.slice(0, 1)); setNodeId(""); }} />
              <LocationPicker id="photo-location" nodes={locationNodes} buildingId={buildingId} value={nodeId} onChange={setNodeId} />
            </LocationBlock>
            </LocationDetailContext.Provider>
            </LocationGridSinkContext.Provider>
          </SheetCard>

          <SheetCard number={4} title={text("Sign-off / review workflow", "Ondertekening / beoordelingsproces")} hint={<>PHOTO-LOG-SUPERVISION · {text("Workflow status", "Workflowstatus")}: <strong>{text("Draft", "Concept")}</strong> · AUTO</>}>
            <p className="sheet-signoff-line"><span className="sheet-role sheet-role--supervision">{text("Supervision", "Supervisie")}</span> {text("takes & saves photos (final) → linked to records", "neemt en bewaart foto's (definitief) → gekoppeld aan registraties")}</p>
            <div className="photo-record-signoff">
              <RecordSignatures>
                <SignatureField
                  label={text("Taken by", "Genomen door")}
                  party={{ label: text("Supervision", "Supervisie"), tone: "supervision" }}
                  declaration={text("I confirm the information in this record is correct and complete.", "Ik bevestig dat de gegevens in deze registratie juist en volledig zijn.")}
                  hint={text("Final when saved; there is no reviewer for photos.", "Definitief bij opslaan; foto's hebben geen beoordelaar.")}
                  nameSuggestion={currentUserName}
                  lockName
                  value={signature}
                  onChange={setSignature}
                  disabled={busy}
                />
              </RecordSignatures>
            </div>
          </SheetCard>
        </section>

        <div className="record-form-footer sheet-action-bar">
          <span className="record-still-needed" aria-live="polite">
            {stillNeeded.length
              ? text(`${stillNeeded.length} required left: ${stillNeeded.join(" · ")}`, `${stillNeeded.length} verplicht over: ${stillNeeded.join(" · ")}`)
              : text("Ready to save", "Klaar om op te slaan")}
            {autosave.status === "saved" ? ` · ${text("draft saved on this device", "concept op dit apparaat bewaard")}` : ""}
          </span>
          <button className="ui-button ui-button--quiet ui-button--lg" type="button" disabled={busy} onClick={close}><X size={15} /> {text("Cancel", "Annuleren")}</button>
          <button className="ui-button ui-button--secondary ui-button--lg" type="button" disabled={busy} onClick={autosave.saveNow}><Save size={15} /> {text("Save draft", "Concept opslaan")}</button>
          <button className="ui-button ui-button--primary ui-button--lg" type="button" disabled={busy || stillNeeded.length > 0} onClick={() => void save()}>
            {busy ? <Loader2 className="spin" size={15} /> : <Save size={15} />} {text("Save photos", "Foto's opslaan")}
          </button>
        </div>
      </div>
    </RecordFormShell>
  );
}
