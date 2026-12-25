"use client";

import { CalendarClock, Camera, Download, ExternalLink, FileText, Filter, Folder, FolderPlus, Grid3X3, HardDrive, Image as ImageIcon, Link2, List, Loader2, Maximize2, Pencil, RefreshCw, ScanLine, Search, SlidersHorizontal, Trash2, Upload, X, Save } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { askConfirm, askText } from "@/app/ask-dialog";
import { ALL_BUILDINGS, BuildingPicker, resolveDefaultBuildingId, type BuildingOption } from "@/app/building-picker";
import { appendDictation, DictateButton } from "@/app/dictate-button";
import { photoFiles, photoTitle, photoUploadDescription, PhotoEvidenceList, samePhotoFile, toPhotoEvidence, type PhotoEvidence, photoSpecFromDetails } from "@/app/photo-evidence";
import { useProjectPermissions } from "@/lib/permissions/project-permissions";
import { useLanguage } from "@/lib/i18n";
import { photoPurposes } from "@/lib/forms/spec-catalogue";
import { photoPurposeCategories } from "@/lib/forms/spec-forms";
import { specLabel } from "@/lib/forms/spec-labels-nl";
import { photoAccept, normalizeImageFile, photoRefusalMessage, prepareCameraPhotos, untouchedSourceOf } from "@/lib/images/normalize-image";
import { clearFormDraft, formDraftKey, loadFormDraft, saveFormDraft } from "@/lib/offline/form-drafts";
import { normalizeRecordCode } from "@/lib/records/record-directory.mjs";
import {
  dayGroupLabel,
  filesInFolder,
  folderMoveTargets,
  groupFilesByDay,
  groupPhotoStacks,
  isPhotoFile,
  libraryDayKey,
  nestMediaFolders,
  orderMediaFolders,
  readableFileLabel,
  visibleLibraryFiles,
  photoSourceIds,
} from "@/lib/media/photo-library.mjs";
import {
  prepareEvidencePhoto,
  connectionIsMetered,
  dataSaverEnabled,
  fingerprintOriginal,
  forceSyncOfflineUploads,
  listOfflineUploads,
  queueOfflineUpload,
  removeOfflineUpload,
  setDataSaverEnabled,
  syncOfflineUploads,
  type OfflineUpload,
} from "@/lib/offline/upload-queue";
import { syncOfflineRecords } from "@/lib/offline/record-queue";
import { downloadProjectFile, loadProjectFileObjectUrl, openProjectFile } from "@/lib/storage/gateway";
import { createFileOriginResolver, type FileOriginKind } from "@/lib/supabase/file-origins";
import { StoredPhotoDetail } from "@/app/stored-photo-detail";
import { createMediaFolder, createVisualCapture, ensureMediaFolder, linkFileToRecord, removeLibraryFiles, updateMediaFolder, updateProjectFile, updateVisualCaptureDetails, updateVisualCaptureStack, type FileRecord, type MediaFolder, type OperationSnapshot } from "@/lib/supabase/operations";
import { statusText } from "@/lib/status-labels";
import { loadProjectThumbnailUrl, useNearViewport } from "@/lib/images/thumbnail";
import { userFacingError } from "@/lib/user-facing-error";

function automaticTitle(filename: string) {
  const title = filename.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
  return title.length >= 3 ? title.slice(0, 160) : `Opname ${new Intl.DateTimeFormat("nl-SR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Paramaribo" }).format(new Date())}`;
}

function humanSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A day report has a plain date, which is already the day in Suriname; the other records have a moment. */
const recordDay = (value: string) => value.length > 10 ? libraryDayKey(value) : value;

function SecureImage({ client, file, large = false }: { client: SupabaseClient; file: FileRecord; large?: boolean }) {
  const { text } = useLanguage();
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // A card shows a small preview, made once it scrolls near the screen; only the opened photo
  // is loaded at full size. Every original decoded at once made iOS kill and reload the page.
  const holderRef = useRef<HTMLSpanElement>(null);
  const near = useNearViewport(holderRef);
  useEffect(() => {
    if (!large && !near) return;
    let active = true;
    let objectUrl = "";
    const loading = large ? loadProjectFileObjectUrl(client, file.id) : loadProjectThumbnailUrl(client, file.id);
    void loading.then((url) => {
      if (large) objectUrl = url;
      if (active) setSource(url);
      else if (large) URL.revokeObjectURL(url);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      // Shared previews stay for the session; only a full-size original is let go here.
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attempt, client, file.id, large, near]);
  // A preview that failed tries again when the connection returns. It has no button of its own:
  // it sits inside the card's open button, where a second button overlapped it and was invalid
  // markup; opening the card shows the photo with its own retry.
  useEffect(() => {
    if (!failed) return undefined;
    const retry = () => { setFailed(false); setSource(""); setAttempt((value) => value + 1); };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [failed]);
  if (failed) {
    return <span className="media-preview-error"><ImageIcon size={20} /><small>{text("Image unavailable", "Beeld niet beschikbaar")}</small></span>;
  }
  // Private object URLs cannot use the Next image optimizer without exposing a public URL.
  // eslint-disable-next-line @next/next/no-img-element
  return source ? <img className={large ? "media-detail-image" : undefined} src={source} alt={file.original_name} loading="lazy" onError={() => setFailed(true)} /> : <span className="media-preview-loading" ref={holderRef}><Loader2 className="spin" size={20} /></span>;
}

export function MediaLibraryWorkspace({
  data,
  projectId,
  buildingId,
  buildingName,
  buildings,
  reportId,
  client,
  busy,
  run,
  initialFiles = [],
  onInitialFilesConsumed,
  open360Upload,
  markPhotoIssue,
  mode = "photos",
  organizationId,
  openRecord,
  focusRecordId = "",
  initialQuery = "",
  headerAction,
}: {
  data: OperationSnapshot;
  projectId: string;
  buildingId: string;
  buildingName: string;
  buildings: BuildingOption[];
  reportId: string | null;
  client: SupabaseClient;
  busy: boolean;
  run: (operation: () => Promise<unknown>, success: string) => Promise<boolean>;
  initialFiles?: File[];
  onInitialFilesConsumed?: () => void;
  open360Upload: () => void;
  /** Opens the picture where problems are marked on it, on the photo that was tapped. */
  markPhotoIssue?: (fileId: string) => void;
  mode?: "photos" | "assets";
  organizationId: string;
  openRecord?: (tab: string, recordId: string, kind: string) => void;
  /**
   * The photo, document or folder the workspace search asked for. Tapping a result used to
   * open this tab and leave the person to find the file again themselves.
   */
  focusRecordId?: string;
  /** The word the user already searched on in Records & Photos. */
  initialQuery?: string;
  headerAction?: ReactNode;
}) {
  const assetsMode = mode === "assets";
  const { language, locale, text } = useLanguage();
  const canAddMedia = useProjectPermissions().can("files.manage");
  const queryClient = useQueryClient();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const photoImportRef = useRef<HTMLInputElement>(null);
  const drawingImportRef = useRef<HTMLInputElement>(null);
  const assetImportRef = useRef<HTMLInputElement>(null);
  const [folderId, setFolderId] = useState("all");
  const [newFolder, setNewFolder] = useState("");
  const [parentFolderId, setParentFolderId] = useState("");
  const [kind, setKind] = useState<"photo" | "drawing" | "document">("photo");
  const [queue, setQueue] = useState<OfflineUpload[]>([]);
  const [savingData, setSavingData] = useState(() => typeof window === "undefined" ? true : dataSaverEnabled());
  const [online, setOnline] = useState(() => typeof navigator === "undefined" ? true : navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [fieldError, setFieldError] = useState("");
  // What happened to photos that are only on this device: a fact, not a success.
  const [fieldNotice, setFieldNotice] = useState("");
  const [photoDescription, setPhotoDescription] = useState("");
  const [stackTitle, setStackTitle] = useState("");
  // Photos taken one after another on site are reviewed together but saved as separate photos,
  // each with its own marks. A stack (one situation, several frames) is a choice.
  const [keepAsStack, setKeepAsStack] = useState(false);
  const [pendingCapture, setPendingCapture] = useState<PhotoEvidence[]>([]);
  // Empty shows the photos of all buildings. What is stored always goes to one: the chosen building, or
  // the project's own first choice while none is chosen.
  const [libraryBuildingId, setLibraryBuildingId] = useState(() => assetsMode ? resolveDefaultBuildingId(buildings, buildingId) : "");
  const uploadBuildingId = libraryBuildingId || resolveDefaultBuildingId(buildings, buildingId);
  const uploadBuildingName = buildings.find((building) => building.id === uploadBuildingId)?.name ?? buildingName;
  const buildingNameOf = (id: string | null) => buildings.find((building) => building.id === id)?.name ?? "";
  const [originFilter, setOriginFilter] = useState<"all" | FileOriginKind>("all");
  const [assetQuery, setAssetQuery] = useState(initialQuery);
  const [assetKind, setAssetKind] = useState("");
  const [assetDateFrom, setAssetDateFrom] = useState("");
  const [assetDateTo, setAssetDateTo] = useState("");
  const [assetStatus, setAssetStatus] = useState("");
  const [datesOpen, setDatesOpen] = useState(false);
  const [photoFiltersOpen, setPhotoFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  /* Open where there is room, folded away on a phone. Read once, at mount. */
  const [assetFiltersOpen, setAssetFiltersOpen] = useState(() => typeof window === "undefined" || window.matchMedia("(min-width: 761px)").matches);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkFolderId, setBulkFolderId] = useState("");
  const [recordTarget, setRecordTarget] = useState("");
  /** The photo whose own screen is open: what it shows, where it belongs and what to do. */
  const [openFileId, setOpenFileId] = useState("");
  const [openStackIds, setOpenStackIds] = useState<string[]>([]);
  const openFile = data.files.find((file) => file.id === openFileId) ?? null;
  const openStackFiles = openStackIds.map((id) => data.files.find((file) => file.id === id)).filter((file): file is FileRecord => Boolean(file));
  const originResolver = useMemo(() => createFileOriginResolver(data), [data]);
  // One rule for the whole screen: what a folder counts is exactly what the gallery shows
  // inside it. The counts used to come from the whole project while the gallery showed one
  // building, so photos looked lost that were simply filed under another building.
  const buildingFiles = useMemo<FileRecord[]>(() => {
    if (assetsMode) return data.files.filter((file) => file.status !== "deleted" && (!file.building_id || !libraryBuildingId || file.building_id === libraryBuildingId));
    const sourceIds = photoSourceIds(data.visualCaptures);
    return (visibleLibraryFiles(data.files, libraryBuildingId) as FileRecord[]).filter((file) => isPhotoFile(file) && !sourceIds.has(file.id));
  }, [assetsMode, data.files, data.visualCaptures, libraryBuildingId]);
  const folderFiles = useMemo<FileRecord[]>(() => assetsMode ? filesInFolder(buildingFiles, folderId) : buildingFiles, [assetsMode, buildingFiles, folderId]);
  const captureByFile = useMemo(() => new Map(data.visualCaptures.map((capture) => [capture.file_id, capture])), [data.visualCaptures]);
  const files = useMemo(() => folderFiles.filter((file) => {
    const normalizedQuery = normalizeRecordCode(assetQuery);
    const capture = captureByFile.get(file.id);
    const words = [file.document_code, file.original_name, capture?.capture_number, capture?.title, capture?.description, capture?.location_label].filter(Boolean).join(" ").toLocaleLowerCase(locale);
    const queryMatches = !assetQuery.trim() || words.includes(assetQuery.trim().toLocaleLowerCase(locale)) || normalizeRecordCode(file.document_code).includes(normalizedQuery);
    const kindMatches = !assetKind || file.category === assetKind || (assetKind === "photo" && file.mime_type.startsWith("image/"));
    const date = libraryDayKey(file.created_at);
    if (!queryMatches || (assetDateFrom && date < assetDateFrom) || (assetDateTo && date > assetDateTo)) return false;
    if (assetsMode && (!kindMatches || (assetStatus && file.status !== assetStatus))) return false;
    if (originFilter === "all") return true;
    const origins = originResolver.origins(file.id);
    if (originFilter === "unlinked") return origins.length === 0;
    return origins.some((origin) => origin.kind === originFilter);
  }).sort((left, right) => {
    const searchedCode = normalizeRecordCode(assetQuery);
    const leftExact = searchedCode && normalizeRecordCode(left.document_code) === searchedCode ? 0 : 1;
    const rightExact = searchedCode && normalizeRecordCode(right.document_code) === searchedCode ? 0 : 1;
    return leftExact - rightExact || right.created_at.localeCompare(left.created_at);
  }), [assetDateFrom, assetDateTo, assetKind, assetQuery, assetStatus, assetsMode, captureByFile, folderFiles, locale, originFilter, originResolver]);
  const originFilters: Array<{ id: "all" | FileOriginKind; label: string }> = [
    { id: "all", label: text("All", "Alles") },
    { id: "finding", label: text("Issue / NCR", "Issue / NCR") },
    { id: "inspection", label: text("Inspections", "Inspecties") },
    { id: "hse", label: "HSE" },
    { id: "register", label: text("Forms", "Formulieren") },
    { id: "visual", label: text("Marked photos and 360°", "Gemarkeerde foto's en 360°") },
    { id: "unlinked", label: text("Not linked yet", "Nog niet gekoppeld") },
  ];
  const originCount = (id: "all" | FileOriginKind) => folderFiles.filter((file) => {
    if (id === "all") return true;
    const origins = originResolver.origins(file.id);
    if (id === "unlinked") return origins.length === 0;
    return origins.some((origin) => origin.kind === id);
  }).length;
  const standardFolderNames = useMemo(() => kind === "photo"
    ? [text("Daily progress", "Dagvoortgang"), text("Inspections", "Inspecties"), text("Findings", "Bevindingen"), "HSE", text("Deliveries", "Leveringen"), text("360° tours", "360°-rondgangen")]
    : [text("Approved drawings", "Goedgekeurde tekeningen"), text("Revisions", "Revisies"), text("As-built", "As-built")], [kind, text]);
  // The folders of the daily routine first, in the order the client works in; folders made
  // by hand follow alphabetically instead of in whatever order they were created.
  const folders = useMemo<MediaFolder[]>(
    () => orderMediaFolders(data.mediaFolders.filter((folder) => !folder.building_id || !libraryBuildingId || folder.building_id === libraryBuildingId), standardFolderNames),
    [data.mediaFolders, libraryBuildingId, standardFolderNames],
  );
  /** The folders a new file may go into: never one of another building. */
  const uploadFolders = useMemo(() => folders.filter((folder) => !folder.building_id || folder.building_id === uploadBuildingId), [folders, uploadBuildingId]);
  /** The same folders as a tree: a folder inside another reads as one, with its full path. */
  const folderTree = useMemo<Array<MediaFolder & { depth: number; path: string }>>(
    () => nestMediaFolders(folders, standardFolderNames) as Array<MediaFolder & { depth: number; path: string }>,
    [folders, standardFolderNames],
  );
  // Which day is "today" is read once per mount: a heading that recalculates on every
  // render would be an impure read of the clock during rendering.
  const [todayKey] = useState(() => libraryDayKey(new Date().toISOString()));
  const [yesterdayKey] = useState(() => libraryDayKey(new Date(new Date().getTime() - 86_400_000).toISOString()));

  /**
   * A result tapped in the workspace search is a photo, a document or a folder. It arrives
   * here as the id the search index knows it by — a capture id, a file id, or the
   * "file:<id>" of a picture that predates visual_captures — so all three are resolved back
   * to the file itself, and the library is put on the building and folder that show it.
   */
  const focusHandled = useRef("");
  useEffect(() => {
    if (!focusRecordId || focusHandled.current === focusRecordId) return;
    // The request is answered on the next tick, after the library has rendered its own
    // state once: the same handover the camera hand-off below uses.
    const focusTimer = window.setTimeout(() => {
      const folder = data.mediaFolders.find((item) => item.id === focusRecordId);
      if (folder) {
        focusHandled.current = focusRecordId;
        if (folder.building_id) setLibraryBuildingId(folder.building_id);
        setFolderId(folder.id);
        return;
      }
      const capture = data.visualCaptures.find((item) => item.id === focusRecordId);
      const fileId = focusRecordId.startsWith("file:") ? focusRecordId.slice(5) : capture?.file_id ?? focusRecordId;
      const file = data.files.find((item) => item.id === fileId);
      if (!file) return;
      focusHandled.current = focusRecordId;
      if (file.building_id) setLibraryBuildingId((current) => current && file.building_id ? file.building_id : current);
      setFolderId("all");
      setOpenFileId(file.id);
      const stackId = data.visualCaptures.find((item) => item.file_id === file.id)?.stack_id ?? null;
      setOpenStackIds(stackId
        ? data.visualCaptures.filter((item) => item.stack_id === stackId).map((item) => item.file_id)
        : [file.id]);
    }, 0);
    return () => window.clearTimeout(focusTimer);
  }, [data.files, data.mediaFolders, data.visualCaptures, focusRecordId]);

  const reloadQueue = useCallback(async () => setQueue(await listOfflineUploads(projectId)), [projectId]);

  const synchronize = useCallback(async (force = false, requireComplete = false) => {
    setSyncing(true);
    try {
      // The registrations go first: a photo that belongs to one can only be linked once
      // that record has a real number.
      await syncOfflineRecords(client, projectId).catch(() => undefined);
      const result = requireComplete
        ? await forceSyncOfflineUploads(client, projectId, {
          paused: text("Connection lost before the files were confirmed. They are still on this device. Keep this page open, check the connection and tap Send now.", "Verbinding verbroken vóór bevestiging van de bestanden. Ze staan nog op dit apparaat. Houd deze pagina open, controleer de verbinding en tik op Nu verzenden."),
          failed: (pendingCount) => text(`${pendingCount} file upload(s) not confirmed. They are still on this device. Check the connection and tap Send now.`, `${pendingCount} bestandsupload(s) niet bevestigd. Ze staan nog op dit apparaat. Controleer de verbinding en tik op Nu verzenden.`),
        })
        : await syncOfflineUploads(client, projectId, { force });
      if (result.synced > 0) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["project-operations", projectId] }),
          queryClient.invalidateQueries({ queryKey: ["workspace"] }),
        ]);
      }
      return result;
    } finally {
      await reloadQueue().catch(() => undefined);
      setSyncing(false);
    }
  }, [client, projectId, queryClient, reloadQueue, text]);

  useEffect(() => {
    const initialSync = window.setTimeout(() => {
      void reloadQueue();
      if (navigator.onLine && !(dataSaverEnabled() && connectionIsMetered())) void synchronize(false);
    }, 0);
    const connected = () => {
      setOnline(true);
      if (!(dataSaverEnabled() && connectionIsMetered())) void synchronize(false);
    };
    const disconnected = () => setOnline(false);
    window.addEventListener("online", connected);
    window.addEventListener("offline", disconnected);
    return () => {
      window.clearTimeout(initialSync);
      window.removeEventListener("online", connected);
      window.removeEventListener("offline", disconnected);
    };
  }, [reloadQueue, synchronize]);

  const addFiles = useCallback(async (
    selected: FileList | File[] | null,
    preferredFolderName?: string,
    descriptionOverride?: string,
    /** The words a photo carries of its own, when it was described before being filed. */
    detailsFor?: (file: File) => { title?: string; description?: string; capturedAt?: string; locationNodeId?: string | null; spec?: Record<string, unknown> | null; sourcePhoto?: File } | undefined,
    /** What is being uploaded. A choice says it itself instead of relying on the toggle. */
    uploadKind: "photo" | "drawing" | "document" = kind,
    evidenceGroupId?: string | null,
    /** Runs once the files are in the device queue, before the upload (and its screen refresh) starts. */
    onQueued?: () => Promise<unknown>,
  ): Promise<boolean> => {
    if (!selected?.length) return false;
    setFieldError("");
    try {
      let targetFolder = uploadFolders.some((folder) => folder.id === folderId) ? folderId : null;
      const automaticFolderName = preferredFolderName ?? (uploadKind === "photo" ? text("Daily progress", "Dagvoortgang") : uploadKind === "drawing" ? text("Approved drawings", "Goedgekeurde tekeningen") : text("Project documents", "Projectdocumenten"));
      if (!targetFolder && navigator.onLine) {
        const existing = uploadFolders.find((folder) => folder.name.toLocaleLowerCase() === automaticFolderName.toLocaleLowerCase());
        if (existing) {
          targetFolder = existing.id;
        } else {
          try {
            const created = await ensureMediaFolder(client, {
              projectId,
              buildingId: uploadBuildingId,
              name: automaticFolderName,
              folderType: uploadKind === "photo" ? "images" : uploadKind === "drawing" ? "drawings" : "mixed",
            });
            targetFolder = created.id;
            setFolderId(created.id);
          } catch {
            // A flaky connection must never prevent the local evidence copy.
            targetFolder = null;
          }
        }
      }
      const candidates = Array.from(selected);
      // A photo is judged by its bytes, not by the label the camera gave it: some Android
      // cameras call a JPEG "image/jpg" or leave the type empty. The words the supervisor gave
      // a photo stay attached to the file as it was taken.
      const relabelled = new Map<File, File>();
      if (uploadKind === "photo") {
        for (const file of candidates) {
          const normalized = await normalizeImageFile(file).catch(() => null);
          if (normalized) relabelled.set(file, normalized);
        }
      }
      const valid = candidates.filter((file) => uploadKind === "photo"
        ? relabelled.has(file)
        : uploadKind === "drawing"
          ? ["application/pdf", "image/jpeg", "image/png", "image/webp", "application/dwg", "application/acad", "application/x-acad", "image/vnd.dwg", "application/octet-stream"].includes(file.type || "application/octet-stream") || file.name.toLocaleLowerCase().endsWith(".dwg")
          : ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/csv", "text/plain"].includes(file.type));
      if (!valid.length) throw new Error(text("Choose a supported photo, drawing or document.", "Kies een ondersteunde foto, tekening of document."));
      if (valid.length !== candidates.length) {
        setFieldError(text("Unsupported files were skipped.", "Niet-ondersteunde bestanden zijn overgeslagen."));
      }
      const savedAt = Date.now();
      for (const file of valid) {
        // F05: each photo keeps its own capture moment; a mixed-date batch is not stamped with the first one.
        const details = detailsFor?.(file);
        const capturedAt = details?.capturedAt ?? new Date(details?.sourcePhoto?.lastModified || file.lastModified || savedAt).toISOString();
        const source = relabelled.get(file) ?? file;
        const sourcePhoto = details?.sourcePhoto ?? untouchedSourceOf(source);
        const prepared = uploadKind === "photo" ? prepareEvidencePhoto(source) : { blob: file as Blob, fileName: file.name, mimeType: file.type || "application/octet-stream", compressed: false };
        // F05: the fingerprint of the file exactly as received, before any reduction.
        const original = uploadKind === "photo" ? await fingerprintOriginal(sourcePhoto ?? file) : null;
        await queueOfflineUpload({
          projectId,
          buildingId: uploadBuildingId,
          reportId,
          folderId: targetFolder,
          folderName: automaticFolderName,
          kind: uploadKind,
          file: prepared.blob,
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          title: detailsFor?.(file)?.title?.trim() || automaticTitle(file.name),
          description: detailsFor?.(file)?.description?.trim() || descriptionOverride?.trim() || photoDescription.trim() || undefined,
          locationLabel: uploadBuildingName,
          locationNodeId: detailsFor?.(file)?.locationNodeId ?? null,
          capturedAt,
          originalSize: sourcePhoto?.size ?? file.size,
          queuedSize: prepared.blob.size,
          compressed: prepared.compressed,
          evidenceGroupId: uploadKind === "photo" ? evidenceGroupId || null : null,
          // F05: purpose, category and discipline travel with the photo through the device queue.
          spec: uploadKind === "photo" ? details?.spec ?? null : null,
          original,
          sourcePhoto,
        });
      }
      await reloadQueue();
      // F05: the staged photos are now safe in the device queue. Their draft goes before the upload
      // starts, because the refresh after the upload remounts this screen and a draft read then
      // offered the stored photo a second time.
      await onQueued?.().catch(() => undefined);
      // Tapping save is the deliberate act that sends the photo, also on mobile data; the data
      // saver only holds back the automatic background sync. Waiting for Wi-Fi here meant a
      // supervisor on a SIM tablet saved photos that never left the device.
      if (navigator.onLine) {
        const synchronized = await run(
          () => synchronize(true, true),
          text("Files uploaded and linked automatically.", "Bestanden geüpload en automatisch gekoppeld."),
        );
        if (!synchronized) {
          setFieldError(text("Upload is waiting. Your files are still on this device. Check the connection and tap Send now.", "Upload wacht. Je bestanden staan nog op dit apparaat. Controleer de verbinding en tik op Nu verzenden."));
        }
      } else {
        // Not uploaded: the photo is only on this device until the connection returns. Said
        // here and not through run(), whose refetch remounts this screen while offline.
        setFieldNotice(text("Saved on this device. Not uploaded yet; sent when you're online.", "Op dit apparaat bewaard. Nog niet geüpload; wordt verstuurd zodra je online bent."));
      }
      // From here the files are in the device queue, whatever the connection does next.
      return true;
    } catch (error) {
      setFieldError(userFacingError(error, text, text("The field file could not be stored on this device.", "Het veldbestand kon niet op dit apparaat worden opgeslagen.")));
      await reloadQueue().catch(() => undefined);
      return false;
    }
  }, [uploadBuildingId, uploadBuildingName, client, folderId, uploadFolders, kind, photoDescription, projectId, reloadQueue, reportId, run, synchronize, text]);

  useEffect(() => {
    if (!initialFiles.length) return;
    const captured = [...initialFiles];
    const captureTimer = window.setTimeout(() => {
      onInitialFilesConsumed?.();
      // Added to what is already waiting: a second photo never replaces the first. The camera
      // button also wrote it to the device, so a photo already read from there is not doubled.
      setPendingCapture((current) => [...current, ...captured.filter((file) => !current.some((photo) => samePhotoFile(photo.untouched ?? photo.original, untouchedSourceOf(file) ?? file))).map((file) => toPhotoEvidence(file))]);
    }, 0);
    return () => window.clearTimeout(captureTimer);
  }, [initialFiles, onInitialFilesConsumed]);

  // A photo is staged as the bytes say it is; one that cannot be stored is named right away,
  // not after it has been described.
  const stagePhotos = useCallback(async (selected: File[]) => {
    const { photos, refused } = await prepareCameraPhotos(selected);
    setFieldError(refused.length ? photoRefusalMessage(refused, text) : "");
    if (photos.length) setPendingCapture((current) => [...current, ...photos.map((file) => toPhotoEvidence(file))]);
  }, [text]);

  // F05: draft writes run one after another. A save of the staged photos that started before the
  // photos were stored must not land after the "clear" that follows a successful save; otherwise
  // the stored photo came back from the device draft and was offered (and uploaded) a second time.
  const draftWrites = useRef<Promise<unknown>>(Promise.resolve());
  const writeDraft = useCallback((write: () => Promise<unknown>) => {
    draftWrites.current = draftWrites.current.then(write, write).catch(() => undefined);
    return draftWrites.current;
  }, []);

  const savePendingCapture = useCallback(async () => {
    if (!pendingCapture.length) return;
    if (!assetsMode && (!uploadBuildingId || pendingCapture.some(({ details }) =>
      !photoPurposes.includes(details.purpose ?? "") || (details.purpose === "Other" && !details.purposeOther?.trim())
        || !(photoPurposeCategories[details.purpose ?? ""] ?? []).some((option) => option.value === details.photoCategory)
        // G03 / D-59: Photos row 9, the exact location is required; quick capture has no drawing, so it is typed.
        || !details.locationDetail?.trim()
    ))) {
      setFieldError(text(
        "Select a work location, an exact location and a purpose for every photo. If you choose Other, explain it in the photo details.",
        "Selecteer een werklocatie, een exacte locatie en een doel voor elke foto. Licht Overig toe in de fotodetails.",
      ));
      return;
    }
    const dayKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Paramaribo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const asStack = keepAsStack && pendingCapture.length > 1;
    const evidenceGroupId = asStack ? crypto.randomUUID() : null;
    const sharedTitle = asStack ? stackTitle.trim() || photoTitle(pendingCapture[0]!) || automaticTitle(pendingCapture[0]!.original.name) : "";
    const sharedDescription = asStack ? photoDescription.trim() || pendingCapture.find((photo) => photo.details.description.trim())?.details.description.trim() || "" : "";
    const stored = await addFiles(
      photoFiles(pendingCapture),
      `${text("Daily progress", "Dagvoortgang")} · ${dayKey}`,
      photoDescription,
      (file) => {
        const photo = pendingCapture.find((entry) => entry.file === file);
        if (!photo) return undefined;
        return {
          title: sharedTitle || photoTitle(photo),
          description: asStack ? sharedDescription : photoUploadDescription(photo, photoDescription, language),
          locationNodeId: data.locationNodes.some((node) => node.id === photo.details.locationNodeId && (!node.building_id || node.building_id === uploadBuildingId)) ? photo.details.locationNodeId : null,
          capturedAt: photo.details.capturedAt,
          spec: { ...photoSpecFromDetails(photo.details), ...(photo.details.capturedAt && photo.original.lastModified ? { original_capture_at: new Date(photo.original.lastModified).toISOString() } : {}) },
          sourcePhoto: photo.untouched ?? (photo.file !== photo.original ? photo.original : undefined),
        };
      },
      "photo",
      evidenceGroupId,
      () => writeDraft(() => clearFormDraft(formDraftKey("library-photos", projectId))),
    );
    // A photo that could not be stored stays on the form, with the reason above it. Clearing
    // it anyway is how a photo taken on site used to disappear.
    if (!stored) return;
    setPendingCapture([]);
    setPhotoDescription("");
    setStackTitle("");
    setKeepAsStack(false);
    void writeDraft(() => clearFormDraft(formDraftKey("library-photos", projectId)));
  }, [addFiles, assetsMode, data.locationNodes, keepAsStack, language, uploadBuildingId, pendingCapture, photoDescription, projectId, stackTitle, text, writeDraft]);

  // The photos taken here are kept on the device until they are saved or thrown away, so a
  // back press, a reload or a phone that drops the tab behind the camera does not lose them.
  const libraryDraftKey = formDraftKey("library-photos", projectId);
  const [libraryDraftReady, setLibraryDraftReady] = useState(false);
  useEffect(() => {
    // The asset library shares this component but takes no photos; it must not touch them.
    if (assetsMode) return;
    let cancelled = false;
    void loadFormDraft<PhotoEvidence[]>(libraryDraftKey).then((draft) => {
      if (cancelled) return;
      if (Array.isArray(draft?.value) && draft.value.length) {
        // A photo that arrived from the camera before the draft was read stays as well.
        setPendingCapture((current) => [...draft.value.filter((saved) => !current.some((photo) => photo.id === saved.id || samePhotoFile(photo.original, saved.original))), ...current]);
      }
      setLibraryDraftReady(true);
    });
    return () => { cancelled = true; };
  }, [assetsMode, libraryDraftKey]);
  useEffect(() => {
    if (!libraryDraftReady) return;
    // Removing the last photo one by one ends the draft as well.
    if (pendingCapture.length) void writeDraft(() => saveFormDraft(libraryDraftKey, pendingCapture));
    else void writeDraft(() => clearFormDraft(libraryDraftKey));
  }, [libraryDraftKey, libraryDraftReady, pendingCapture, writeDraft]);

  const addFolder = async (name: string) => {
    let createdFolderId = "";
    const okay = await run(
      async () => {
        const existing = uploadFolders.find((folder) => folder.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase());
        const folder = existing ?? await createMediaFolder(client, { projectId, buildingId: uploadBuildingId, parentId: parentFolderId || null, name: name.trim(), folderType: kind === "photo" ? "images" : kind === "drawing" ? "drawings" : "mixed" });
        createdFolderId = folder.id;
      },
      text("Folder created.", "Map aangemaakt."),
    );
    if (okay) {
      setNewFolder("");
      setParentFolderId("");
      setFolderId(createdFolderId);
    }
  };

  // Only what is on the screen: a photo ticked before the building or a filter changed is never removed or linked unseen.
  const selectedFiles = files.filter((file) => selectedIds.includes(file.id));
  const recordTargets = [
    ...data.findings.map((record) => ({ value: `finding:${record.id}`, type: "finding" as const, id: record.id, label: `${record.finding_number} · ${record.title}` })),
    ...data.inspections.map((record) => ({ value: `inspection:${record.id}`, type: "inspection" as const, id: record.id, label: `${record.inspection_number} · ${record.title}` })),
    ...data.hseEvents.map((record) => ({ value: `hse:${record.id}`, type: "hse" as const, id: record.id, label: `${record.event_number} · ${record.title}` })),
    ...data.registerEntries.map((record) => ({ value: `register_entry:${record.id}`, type: "register_entry" as const, id: record.id, label: `${record.entry_number} · ${record.title}` })),
  ];
  const assetRecords = useMemo(() => {
    const records = [
      ...data.inspections.map((record) => ({ id: record.id, tab: "inspections", kind: "form", code: record.inspection_number, title: record.title, status: record.status, date: record.completed_at ?? record.started_at ?? record.planned_at ?? "", buildingIds: record.building_ids ?? [record.building_id], signed: Boolean(record.signed_at) })),
      ...data.findings.map((record) => ({ id: record.id, tab: record.finding_type === "ncr" ? "ncr" : "findings", kind: "form", code: record.finding_number, title: record.title, status: record.status, date: record.created_at, buildingIds: record.building_ids ?? [record.building_id], signed: Boolean(record.issue_management?.signed_at) })),
      ...data.hseEvents.map((record) => ({ id: record.id, tab: "hse", kind: "form", code: record.event_number, title: record.title, status: record.status, date: record.occurred_at, buildingIds: record.building_ids ?? [record.building_id], signed: Boolean(record.signed_at) })),
      ...data.registerEntries.map((record) => ({ id: record.id, tab: "registers", kind: "form", code: record.entry_number, title: record.title, status: record.status, date: record.occurred_at, buildingIds: record.building_ids ?? [record.building_id], signed: Boolean(record.signed_at) })),
      ...(data.dayReports ?? []).map((record) => ({ id: record.id, tab: "reports", kind: "report", code: record.report_number, title: record.report_date, status: record.status, date: record.report_date, buildingIds: [] as string[], signed: record.status === "signed" })),
    ];
    const normalizedQuery = normalizeRecordCode(assetQuery);
    return records.filter((record) => {
      const words = `${record.code} ${record.title}`.toLocaleLowerCase(locale);
      return (!assetQuery.trim() || words.includes(assetQuery.trim().toLocaleLowerCase(locale)) || normalizeRecordCode(record.code).includes(normalizedQuery))
        && (!assetKind || assetKind === record.kind)
        && (!assetStatus || record.status === assetStatus)
        && (!assetDateFrom || recordDay(record.date) >= assetDateFrom)
        && (!assetDateTo || recordDay(record.date) <= assetDateTo)
        && (!libraryBuildingId || !record.buildingIds.length || record.buildingIds.includes(libraryBuildingId));
    }).sort((left, right) => {
      const leftExact = normalizedQuery && normalizeRecordCode(left.code) === normalizedQuery ? 0 : 1;
      const rightExact = normalizedQuery && normalizeRecordCode(right.code) === normalizedQuery ? 0 : 1;
      return leftExact - rightExact || right.date.localeCompare(left.date);
    });
  }, [assetDateFrom, assetDateTo, assetKind, assetQuery, assetStatus, data.dayReports, data.findings, data.hseEvents, data.inspections, data.registerEntries, libraryBuildingId, locale]);

  const transfer = (operation: Promise<unknown>) => {
    setFieldError("");
    void operation.catch(() => setFieldError(text("The file could not be opened. Check the connection and try again.", "Het bestand kon niet worden geopend. Controleer de verbinding en probeer opnieuw.")));
  };

  const renameFile = async (file: FileRecord) => {
    const [name] = await askText({ title: text("Rename file", "Bestand hernoemen"), action: text("Rename", "Hernoemen"), fields: [{ label: text("New file name", "Nieuwe bestandsnaam"), value: file.original_name, minimum: 1 }] }) ?? [];
    if (!name || name === file.original_name) return;
    await run(() => updateProjectFile(client, file.id, { name }), text("File renamed.", "Bestand hernoemd."));
  };

  const softDeleteFiles = async (targets: FileRecord[]) => {
    if (!targets.length || !await askConfirm({ title: text(`Remove ${targets.length} file(s) from the library?`, `${targets.length} bestand(en) uit de bibliotheek verwijderen?`), action: text("Remove", "Verwijderen"), danger: true })) return;
    const okay = await run(() => removeLibraryFiles(client, targets.map((file) => file.id)), text("Removed from the library.", "Uit de bibliotheek verwijderd."));
    if (okay) setSelectedIds([]);
  };

  const describeFiles = async (targets: FileRecord[]) => {
    if (!targets.length) return;
    const firstCapture = data.visualCaptures.find((capture) => capture.file_id === targets[0]?.id);
    const answers = await askText({ title: text(`Describe ${targets.length} photo(s)`, `${targets.length} foto('s) omschrijven`), action: text("Save", "Opslaan"), fields: [
      { label: text("Shared title", "Gedeelde titel"), value: firstCapture?.title ?? automaticTitle(targets[0]?.original_name ?? ""), minimum: 1 },
      { label: text("Shared description", "Gedeelde omschrijving"), value: firstCapture?.description ?? "" },
    ] });
    if (!answers) return;
    const [title, description] = answers;
    await run(() => Promise.all(targets.map(async (file) => {
      const capture = data.visualCaptures.find((item) => item.file_id === file.id);
      if (capture && !capture.derived_from_file) return updateVisualCaptureDetails(client, capture.id, { title, description });
      await createVisualCapture(client, {
        projectId,
        buildingId: file.building_id || uploadBuildingId,
        fileId: file.id,
        captureType: "photo",
        title,
        description,
        locationLabel: buildingNameOf(file.building_id) || uploadBuildingName,
        capturedAt: file.created_at,
        stackId: firstCapture?.stack_id || null,
      });
    })), targets.length === 1 ? text("Photo description saved.", "Foto-omschrijving opgeslagen.") : text("Photo description saved for the complete stack.", "Foto-omschrijving voor de volledige stapel opgeslagen."));
  };

  const stackSelectedPhotos = async () => {
    const targets = selectedFiles.filter((file) => file.mime_type.startsWith("image/"));
    if (targets.length < 2) return;
    const stackBuildings = [...new Set(targets.map((file) => file.building_id).filter(Boolean))];
    if (stackBuildings.length > 1) {
      setFieldError(text("Choose photos of one building.", "Kies foto's van één gebouw."));
      return;
    }
    setFieldError("");
    const stackBuildingId = stackBuildings[0] || uploadBuildingId;
    const first = targets[0]!;
    const firstCapture = data.visualCaptures.find((capture) => capture.file_id === first.id);
    const answers = await askText({ title: text(`Make one stack of ${targets.length} photos`, `Eén stapel maken van ${targets.length} foto's`), action: text("Make one stack", "Maak één stapel"), fields: [
      { label: text("Shared stack title", "Gedeelde stapeltitel"), value: firstCapture?.title ?? automaticTitle(first.original_name), minimum: 1 },
      { label: text("Shared stack description", "Gedeelde stapelomschrijving"), value: firstCapture?.description ?? "" },
    ] });
    if (!answers) return;
    const [title, description] = answers;
    const stackId = crypto.randomUUID();
    const capturedAt = firstCapture?.captured_at ?? first.created_at;
    const okay = await run(() => Promise.all(targets.map(async (file) => {
      const capture = data.visualCaptures.find((item) => item.file_id === file.id);
      await updateProjectFile(client, file.id, { folderId: first.folder_id });
      if (capture && !capture.derived_from_file) {
        await updateVisualCaptureStack(client, capture.id, { stackId, buildingId: stackBuildingId, title, description, capturedAt });
        return;
      }
      await createVisualCapture(client, {
        projectId,
        buildingId: stackBuildingId,
        fileId: file.id,
        captureType: "photo",
        title,
        description,
        locationLabel: buildingNameOf(stackBuildingId) || uploadBuildingName,
        capturedAt,
        stackId,
      });
    })), text("Selected photos now form one shared stack.", "De geselecteerde foto's vormen nu één gedeelde stapel."));
    if (okay) setSelectedIds([]);
  };

  const moveSelected = async () => {
    if (!selectedFiles.length) return;
    const okay = await run(() => Promise.all(selectedFiles.map((file) => updateProjectFile(client, file.id, { folderId: bulkFolderId || null }))), text("Files moved together.", "Bestanden samen verplaatst."));
    if (okay) setSelectedIds([]);
  };

  const linkSelected = async () => {
    const target = recordTargets.find((record) => record.value === recordTarget);
    if (!target || !selectedFiles.length || !organizationId) return;
    const okay = await run(() => Promise.all(selectedFiles.map((file) => linkFileToRecord(client, {
      organizationId,
      projectId,
      fileId: file.id,
      recordType: target.type,
      recordId: target.id,
      relationship: "attachment",
    }))), text("Files linked to the selected record.", "Bestanden aan de gekozen registratie gekoppeld."));
    if (okay) {
      setSelectedIds([]);
      setRecordTarget("");
    }
  };

  const renameFolder = async (folder: MediaFolder) => {
    const [name] = await askText({ title: text("Rename folder", "Map hernoemen"), action: text("Rename", "Hernoemen"), fields: [{ label: text("New folder name", "Nieuwe mapnaam"), value: folder.name, minimum: 1 }] }) ?? [];
    if (!name || name === folder.name) return;
    await run(() => updateMediaFolder(client, folder.id, { name }), text("Folder renamed.", "Map hernoemd."));
  };

  /**
   * Moving a folder under another one. The picker never offers the folder itself or
   * anything inside it, so a folder cannot be made its own parent.
   */
  const moveFolder = async (folder: MediaFolder, parentId: string) => {
    if (parentId === (folder.parent_id ?? "")) return;
    await run(
      () => updateMediaFolder(client, folder.id, { parentId: parentId || null }),
      parentId
        ? text("Folder moved into the chosen folder.", "Map in de gekozen map geplaatst.")
        : text("Folder moved to the top level.", "Map naar het hoofdniveau verplaatst."),
    );
  };

  const archiveFolder = async (folder: MediaFolder) => {
    if (!await askConfirm({ title: text(`Archive folder ${folder.name}?`, `Map ${folder.name} archiveren?`), note: text("Its files stay available under All.", "De bestanden blijven onder Alles beschikbaar."), action: text("Archive", "Archiveren") })) return;
    const okay = await run(() => updateMediaFolder(client, folder.id, { status: "archived" }), text("Folder archived; no file was deleted.", "Map gearchiveerd; er is geen bestand verwijderd."));
    if (okay && folderId === folder.id) setFolderId("all");
  };

  type FileStack = { key: string; files: FileRecord[] };
  const dayGroups = (groupFilesByDay(files) as Array<{ key: string; files: FileRecord[] }>).map((group) => ({
    ...group,
    stacks: (assetsMode ? group.files.map((file) => ({ key: `file:${file.id}`, files: [file] })) : groupPhotoStacks(group.files, data.visualCaptures)) as FileStack[],
  }));
  // The photo before and after the open one, in the order they stand on the screen.
  const photoOrder = assetsMode ? [] : dayGroups.flatMap((group) => group.stacks);
  const openAt = photoOrder.findIndex((stack) => stack.files.some((file) => file.id === openFileId));
  const openStackAt = (index: number) => {
    const stack = openAt < 0 ? undefined : photoOrder[index];
    return stack ? () => { setOpenFileId(stack.files[0]!.id); setOpenStackIds(stack.files.map((file) => file.id)); } : undefined;
  };
  const photoFilterCount = [libraryBuildingId, originFilter !== "all", assetDateFrom || assetDateTo].filter(Boolean).length;
  const narrowed = Boolean(assetQuery.trim() || assetDateFrom || assetDateTo || originFilter !== "all" || (assetsMode ? assetKind || assetStatus : libraryBuildingId));

  return (
    <section className="media-library">
      <div className="media-library-toolbar">
        <div>
          {online ? null : <span className="connectivity-pill offline">{text("Offline · stored on device", "Offline · opgeslagen op apparaat")}</span>}
          <h2>{assetsMode ? text("Project files", "Projectbestanden") : text("Project photos", "Projectfoto's")}</h2>
        </div>
        {headerAction}
      </div>

      {/* Tapping Photos in the workspace lands here, on the photos themselves, and the
          choice of what to add is made afterwards — instead of a camera that opens before
          anybody has said what the picture is for. */}
      {canAddMedia ? (
      <div className={`media-choice-bar${assetsMode ? "" : " media-choice-row"}`} role="group" aria-label={assetsMode ? text("Add a project file", "Voeg een projectbestand toe") : text("Add photos", "Voeg foto's toe")}>
        <button className={`media-choice${assetsMode ? " primary" : ""}`} type="button" onClick={() => { setKind("photo"); cameraInputRef.current?.click(); }}>
          <span><Camera size={20} /></span>
          <span><strong>{text("Take photo", "Foto maken")}</strong></span>
        </button>
        <button className="media-choice" type="button" onClick={() => { setKind("photo"); photoImportRef.current?.click(); }}>
          <span><Upload size={19} /></span>
          <span><strong>{text("Upload photos", "Foto's uploaden")}</strong></span>
        </button>
        <button className="media-choice media-choice-360" type="button" onClick={open360Upload}>
          <span><ScanLine size={19} /></span>
          <span><strong>{text("Upload 360°", "360° uploaden")}</strong></span>
        </button>
        {assetsMode ? <button className="media-choice" type="button" onClick={() => { setKind("drawing"); drawingImportRef.current?.click(); }}>
          <span><HardDrive size={19} /></span>
          <span><strong>{text("Upload drawing", "Tekening uploaden")}</strong><small>{text("PDF, DWG or an image of a plan", "PDF, DWG of een afbeelding van een plan")}</small></span>
        </button> : null}
        {assetsMode ? <button className="media-choice" type="button" onClick={() => { setKind("document"); assetImportRef.current?.click(); }}>
          <span><FileText size={19} /></span>
          <span><strong>{text("Upload documents", "Documenten uploaden")}</strong><small>{text("PDF, Word, Excel, CSV or text", "PDF, Word, Excel, CSV of tekst")}</small></span>
        </button> : null}
      </div>
      ) : null}

      {assetsMode ? <div className="media-folder-bar asset-folder-bar">
        <button className={folderId === "all" ? "active" : ""} type="button" onClick={() => setFolderId("all")}><Folder size={16} /> {text("All", "Alles")} <b>{filesInFolder(buildingFiles, "all").length}</b></button>
        <button className={folderId === "unfiled" ? "active" : ""} type="button" onClick={() => setFolderId("unfiled")}><Folder size={16} /> {text("Unfiled", "Zonder map")} <b>{filesInFolder(buildingFiles, "unfiled").length}</b></button>
        {folderTree.map((folder) => <span className={`asset-folder-control depth-${Math.min(folder.depth, 3)}`} key={folder.id}>
          <button className={folderId === folder.id ? "active" : ""} type="button" onClick={() => setFolderId(folder.id)} title={folder.path}>
            <Folder size={16} /> {folder.depth ? <em className="asset-folder-depth" aria-hidden="true">{"›".repeat(folder.depth)}</em> : null} {folder.name} <b>{filesInFolder(buildingFiles, folder.id).length}</b>
          </button>
          {/* Where this folder sits. Choosing another folder moves it, with itself and
              everything inside it left out of the list. */}
          {canAddMedia ? <><select
            className="asset-folder-move"
            value={folder.parent_id ?? ""}
            onChange={(event) => void moveFolder(folder, event.target.value)}
            aria-label={text(`Move ${folder.name}`, `${folder.name} verplaatsen`)}
          >
            <option value="">{text("Top level", "Hoofdniveau")}</option>
            {(folderMoveTargets(folders, folder.id) as MediaFolder[]).map((target) => <option value={target.id} key={target.id}>{target.name}</option>)}
          </select>
          <button type="button" onClick={() => void renameFolder(folder)} aria-label={text(`Rename ${folder.name}`, `${folder.name} hernoemen`)}><Pencil size={13} /></button>
          <button type="button" onClick={() => void archiveFolder(folder)} aria-label={text(`Archive ${folder.name}`, `${folder.name} archiveren`)}><Trash2 size={13} /></button></> : null}
        </span>)}
      </div> : null}

      <div className="media-actions-panel">
        {assetsMode ? null : <>
          <label className="document-register-search media-search"><Search size={15} aria-hidden="true" /><span className="sr-only">{text("Search photos", "Zoek foto's")}</span><input value={assetQuery} onChange={(event) => setAssetQuery(event.target.value)} placeholder={text("Search number, title or place", "Zoek op nummer, titel of plaats")} /></label>
          <button className={`ui-button ui-button--secondary ui-button--md workspace-filter-toggle media-filter-toggle${photoFiltersOpen ? " active" : ""}`} type="button" aria-expanded={photoFiltersOpen} aria-controls="media-filters" onClick={() => setPhotoFiltersOpen((open) => !open)}>
            <Filter size={15} aria-hidden="true" /> {text("Filters", "Filters")}
            {photoFilterCount ? <b>{photoFilterCount}</b> : null}
          </button>
        </>}
        {/* Folded on a phone, except while photos wait to be saved: then the building they go to must be in sight. */}
        <div id="media-filters" className={`media-filters${assetsMode || photoFiltersOpen || pendingCapture.length ? " open" : ""}`}>
        <BuildingPicker id="media-library-building" buildings={buildings} allowAll={!assetsMode && !pendingCapture.length} value={pendingCapture.length ? uploadBuildingId : libraryBuildingId || ALL_BUILDINGS} onChange={(next) => { setLibraryBuildingId(next === ALL_BUILDINGS ? "" : next); setFolderId("all"); }} />
        {/* A list, not a row of chips. Seven of those wrapped over two ragged rows on a
            phone and pushed the pictures themselves below the fold — the same reason the
            building beside it is a dropdown. It stands next to the building because both
            answer the same question: which pictures am I looking at. The count travels
            with each choice, so what a filter holds is readable before it is picked. */}
        <label className="form-field media-origin-field" htmlFor="media-origin-filter">
          <span>{text("Filter by", "Filteren op")}</span>
          <select
            id="media-origin-filter"
            value={originFilter}
            onChange={(event) => setOriginFilter(event.target.value as "all" | FileOriginKind)}
          >
            {originFilters.map((filter) => (
              <option value={filter.id} key={filter.id}>{filter.label} ({originCount(filter.id)})</option>
            ))}
          </select>
        </label>
        {assetsMode ? null : <button className={`ui-button ui-button--secondary ui-button--md workspace-filter-toggle${assetDateFrom || assetDateTo ? " active" : ""}`} type="button" aria-expanded={datesOpen} onClick={() => setDatesOpen((open) => !open)}><CalendarClock size={15} aria-hidden="true" /> {text("Date", "Datum")}</button>}
        {!assetsMode && datesOpen ? <div className="media-date-range">
          <label className="form-field"><span>{text("From", "Van")}</span><input type="date" value={assetDateFrom} onChange={(event) => setAssetDateFrom(event.target.value)} /></label>
          <label className="form-field"><span>{text("Through", "Tot en met")}</span><input type="date" value={assetDateTo} onChange={(event) => setAssetDateTo(event.target.value)} /></label>
        </div> : null}
        </div>
        {canAddMedia && assetsMode ? <div className="media-kind-toggle">
          <button className={kind === "photo" ? "active" : ""} type="button" onClick={() => setKind("photo")}><ImageIcon size={16} /> {text("Photo", "Foto")}</button>
          <button className={kind === "drawing" ? "active" : ""} type="button" onClick={() => setKind("drawing")}><HardDrive size={16} /> {text("Drawing", "Tekening")}</button>
          <button className={kind === "document" ? "active" : ""} type="button" onClick={() => setKind("document")}><FileText size={16} /> {text("Document", "Document")}</button>
        </div> : null}
        {canAddMedia && assetsMode ? <div className="quick-issue-presets media-folder-presets" aria-label={text("Choose a file folder", "Kies een bestandsmap")}>{standardFolderNames.map((name) => { const folder = folders.find((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase()); return <button className={Boolean(folder && folderId === folder.id) ? "active" : ""} type="button" disabled={busy} onClick={() => folder ? setFolderId(folder.id) : void addFolder(name)} key={name}><Folder size={13} /> {name}</button>; })}</div> : null}
        <input ref={cameraInputRef} hidden type="file" accept={photoAccept} capture="environment" onChange={(event) => { void stagePhotos(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
        <input
          ref={photoImportRef}
          hidden
          type="file"
          multiple
          accept={photoAccept}
          onChange={(event) => {
            void stagePhotos(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <input
          ref={drawingImportRef}
          hidden
          type="file"
          multiple
          accept="application/pdf,image/jpeg,image/png,image/webp,.dwg"
          onChange={(event) => {
            void addFiles(Array.from(event.target.files ?? []), undefined, undefined, undefined, "drawing");
            event.target.value = "";
          }}
        />
        <input ref={assetImportRef} hidden type="file" multiple accept="application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={(event) => { void addFiles(Array.from(event.target.files ?? []), undefined, undefined, undefined, "document"); event.target.value = ""; }} />
        {kind === "photo" && pendingCapture.length ? (
          <div className="media-capture-review">
            <div className="media-capture-review-heading">
              <span><Camera size={18} /></span>
              <div>
                <strong>{pendingCapture.length === 1 ? text("1 photo to review", "1 foto te beoordelen") : text(`${pendingCapture.length} photos to review`, `${pendingCapture.length} foto's te beoordelen`)}</strong>
                <small>{text("Kept on this device until you save.", "Op dit apparaat bewaard tot je opslaat.")}</small>
              </div>
              {/* Keep shooting into the same review: every picture of the round is marked in one go. */}
              <div className="media-capture-review-add">
                <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => cameraInputRef.current?.click()}><Camera size={15} /> {text("Take another", "Nog een foto")}</button>
                <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => photoImportRef.current?.click()}><ImageIcon size={15} /> {text("Add from gallery", "Uit galerij")}</button>
              </div>
            </div>
            {/* Marking and describing happen before the photo leaves the device, so what is
                stored centrally already says what it is and where it belongs. Marking a
                problem on the picture belongs here as much as anywhere else: the client
                asked for it back on every screen a photo appears on. */}
            {!assetsMode ? (
              <label className="form-field">
                <span>{text("Photo purpose", "Doel van de foto")} *</span>
                <select value={pendingCapture.every(({ details }) => details.purpose === pendingCapture[0]!.details.purpose) ? pendingCapture[0]!.details.purpose ?? "" : ""}
                  onChange={(event) => {
                    const purpose = event.target.value;
                    setPendingCapture((photos) => photos.map((photo) => photo.details.purpose === purpose ? photo : {
                      ...photo, details: { ...photo.details, purpose, purposeOther: undefined, photoCategory: undefined },
                    }));
                  }}>
                  <option value="">{text("Choose for all photos…", "Kies voor alle foto's…")}</option>
                  {photoPurposes.map((purpose) => <option key={purpose} value={purpose}>{specLabel(purpose, language)}</option>)}
                </select>
              </label>
            ) : null}
            {/* Developer package v5: the category follows the purpose and is chosen for all photos at once. */}
            {!assetsMode && pendingCapture[0]?.details.purpose && pendingCapture.every(({ details }) => details.purpose === pendingCapture[0]!.details.purpose) ? (
              <label className="form-field">
                <span>{text("Photo category", "Fotocategorie")} *</span>
                <select value={pendingCapture.every(({ details }) => details.photoCategory === pendingCapture[0]!.details.photoCategory) ? pendingCapture[0]!.details.photoCategory ?? "" : ""}
                  onChange={(event) => {
                    const photoCategory = event.target.value;
                    setPendingCapture((photos) => photos.map((photo) => ({ ...photo, details: { ...photo.details, photoCategory } })));
                  }}>
                  <option value="">{text("Choose for all photos…", "Kies voor alle foto's…")}</option>
                  {(photoPurposeCategories[pendingCapture[0].details.purpose] ?? []).map((option) => <option key={option.value} value={option.value}>{specLabel(option.value, language)}</option>)}
                </select>
              </label>
            ) : null}
            {/* G03 / D-59: the exact location, for all photos at once; a photo's own detail can still differ. */}
            {!assetsMode ? (
              <label className="form-field">
                <span>{text("Exact location / grid / level", "Exacte locatie / stramien / niveau")} *</span>
                <input maxLength={120} placeholder={text("Grid / room, e.g. Level 1, grids B-C / 2-3", "Stramien / ruimte, bv. Niveau 1, stramien B-C / 2-3")}
                  value={pendingCapture.every(({ details }) => (details.locationDetail ?? "") === (pendingCapture[0]!.details.locationDetail ?? "")) ? pendingCapture[0]!.details.locationDetail ?? "" : ""}
                  onChange={(event) => {
                    const locationDetail = event.target.value;
                    setPendingCapture((photos) => photos.map((photo) => ({ ...photo, details: { ...photo.details, locationDetail } })));
                  }} />
              </label>
            ) : null}
            <PhotoEvidenceList
              photos={pendingCapture}
              setPhotos={setPendingCapture}
              workbookPhoto={!assetsMode}
              markupContext={{
                // The stack shares the library building, but a marker on the picture may
                // name its own: one image can cover more than one building, and the
                // client's punch list is organised per building.
                buildings: buildings.map((building) => ({ id: building.id, label: building.name })),
                defaultBuildingId: uploadBuildingId,
                locations: data.locationNodes.map((node) => ({ id: node.id, label: `${node.code} · ${node.name}`, buildingId: node.building_id })),
              }}
            />
            {pendingCapture.length > 1 ? <label className="confirmation-check media-stack-choice"><input type="checkbox" checked={keepAsStack} onChange={(event) => setKeepAsStack(event.target.checked)} /> <span>{text("Keep together as one photo stack (one situation, several frames)", "Samen bewaren als één fotostapel (één situatie, meerdere beelden)")}</span></label> : null}
            {pendingCapture.length > 1 && keepAsStack ? <label className="form-field"><span>{text("Stack title · shared by every photo", "Stapeltitel · gedeeld door elke foto")}</span><input value={stackTitle} onChange={(event) => setStackTitle(event.target.value)} placeholder={text("One situation, several frames", "Eén situatie, meerdere beelden")} /></label> : null}
            {/* Applies to every photo that was not given its own words above. */}
            <label className="form-field">
              <span>{text("Description for all of them together · optional", "Omschrijving voor alle foto's samen · optioneel")}</span>
              <textarea
                value={photoDescription}
                onChange={(event) => setPhotoDescription(event.target.value)}
                rows={3}
              />
              <DictateButton onText={(transcript) => setPhotoDescription((current) => appendDictation(current, transcript))} />
            </label>
            <div className="media-capture-review-actions">
              <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => { setPendingCapture([]); setPhotoDescription(""); setStackTitle(""); void writeDraft(() => clearFormDraft(libraryDraftKey)); }}><Trash2 size={15} aria-hidden="true" /> {text("Discard", "Verwijderen")}</button>
              <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => void savePendingCapture()}><Save size={15} /> {pendingCapture.length > 1 ? keepAsStack ? text("Save photo stack", "Fotostapel opslaan") : text(`Save ${pendingCapture.length} photos`, `${pendingCapture.length} foto's opslaan`) : text("Save with date", "Opslaan met datum")}</button>
            </div>
          </div>
        ) : null}
        {canAddMedia && assetsMode ? <details className="optional-text-entry media-folder-create">
          <summary>{text("Custom folder", "Eigen map")}</summary>
          <span><input value={newFolder} onChange={(event) => setNewFolder(event.target.value)} aria-label={text("Folder name", "Mapnaam")} placeholder={text("Folder name", "Mapnaam")} /><select value={parentFolderId} onChange={(event) => setParentFolderId(event.target.value)} aria-label={text("Parent folder", "Bovenliggende map")}><option value="">{text("At the top level", "Op hoofdniveau")}</option>{folderTree.map((folder) => <option value={folder.id} key={folder.id}>{folder.path}</option>)}</select><button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || newFolder.trim().length < 2} onClick={() => void addFolder(newFolder)}><FolderPlus size={15} /> {text("Create", "Maken")}</button></span>
        </details> : null}
      </div>
      {assetsMode ? <div className="asset-library-controls">
        {/* Five filters stacked full width pushed the assets themselves off a phone screen. */}
        <details className="workspace-search-filters-block" open={assetFiltersOpen} onToggle={(event) => setAssetFiltersOpen(event.currentTarget.open)}>
        <summary><SlidersHorizontal size={15} /> {text("Filters", "Filters")}</summary>
        <div className="asset-library-filters">
          <label><span>{text("Search code or name", "Zoek code of naam")}</span><input type="search" value={assetQuery} onChange={(event) => setAssetQuery(event.target.value)} placeholder="DOC-2026" /></label>
          <label><span>{text("Kind", "Soort")}</span><select value={assetKind} onChange={(event) => setAssetKind(event.target.value)}><option value="">{text("All kinds", "Alle soorten")}</option><option value="photo">{text("Photos", "Foto's")}</option><option value="document">{text("Documents", "Documenten")}</option><option value="drawing">{text("Drawings", "Tekeningen")}</option><option value="report">{text("Reports", "Rapporten")}</option><option value="form">{text("Forms and signed records", "Formulieren en ondertekende registraties")}</option></select></label>
          <label><span>{text("Status", "Status")}</span><select value={assetStatus} onChange={(event) => setAssetStatus(event.target.value)}><option value="">{text("All statuses", "Alle statussen")}</option><option value="available">{text("Available", "Beschikbaar")}</option><option value="pending">{text("Pending", "In afwachting")}</option><option value="open">Open</option><option value="signed">{text("Signed", "Ondertekend")}</option><option value="approved">{text("Approved", "Goedgekeurd")}</option><option value="closed">{text("Closed", "Gesloten")}</option></select></label>
          <label><span>{text("From", "Van")}</span><input type="date" value={assetDateFrom} onChange={(event) => setAssetDateFrom(event.target.value)} /></label>
          <label><span>{text("Through", "Tot en met")}</span><input type="date" value={assetDateTo} onChange={(event) => setAssetDateTo(event.target.value)} /></label>
          <span className="asset-view-toggle"><button className={viewMode === "grid" ? "active" : ""} type="button" onClick={() => setViewMode("grid")} aria-label={text("Grid view", "Rasterweergave")}><Grid3X3 size={16} /></button><button className={viewMode === "list" ? "active" : ""} type="button" onClick={() => setViewMode("list")} aria-label={text("List view", "Lijstweergave")}><List size={16} /></button></span>
        </div>
        </details>
    {selectedFiles.length ? <div className="asset-bulk-actions">
          <strong>{selectedFiles.length} {text("selected", "geselecteerd")}</strong>
          {canAddMedia ? <><label><span>{text("Move to folder", "Verplaats naar map")}</span><select value={bulkFolderId} onChange={(event) => setBulkFolderId(event.target.value)}><option value="">{text("Unfiled", "Zonder map")}</option>{folderTree.map((folder) => <option value={folder.id} key={folder.id}>{folder.path}</option>)}</select></label>
          <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => void moveSelected()}><Folder size={15} /> {text("Move", "Verplaatsen")}</button>
          <label><span>{text("Link to record", "Koppel aan registratie")}</span><select value={recordTarget} onChange={(event) => setRecordTarget(event.target.value)}><option value="">{text("Choose a record", "Kies een registratie")}</option>{recordTargets.map((target) => <option value={target.value} key={target.value}>{target.label}</option>)}</select></label>
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={!recordTarget || !organizationId} onClick={() => void linkSelected()}><Link2 size={15} /> {text("Link", "Koppelen")}</button></> : null}
          <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={() => selectedFiles.forEach((file) => transfer(downloadProjectFile(client, file.id, file.original_name)))}><Download size={15} /> {text("Download", "Downloaden")}</button>
          {canAddMedia ? <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => void softDeleteFiles(selectedFiles)}><Trash2 size={15} /> {text("Remove", "Verwijderen")}</button> : null}
        </div> : null}
      </div> : null}
      {canAddMedia && !assetsMode && selectedFiles.length ? (
        <div className="photo-stack-actions">
          <strong>{selectedFiles.length} {text("photos selected", "foto's geselecteerd")}</strong>
          {recordTargets.length ? (
            <>
              <label className="form-field">
                <span>{text("Related record", "Gekoppelde registratie")}</span>
                <select value={recordTarget} onChange={(event) => setRecordTarget(event.target.value)}>
                  <option value="">{text("Choose a record…", "Kies een registratie…")}</option>
                  {recordTargets.map((target) => <option value={target.value} key={target.value}>{target.label}</option>)}
                </select>
              </label>
              <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || !recordTarget || !organizationId} onClick={() => void linkSelected()}><Link2 size={15} /> {text("Link", "Koppelen")}</button>
            </>
          ) : null}
          <button className="ui-button ui-button--primary ui-button--md" type="button" disabled={selectedFiles.length < 2} onClick={() => void stackSelectedPhotos()}><ImageIcon size={15} /> {text("Make one stack", "Maak één stapel")}</button>
          <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => void softDeleteFiles(selectedFiles)}><Trash2 size={15} /> {text("Remove", "Verwijderen")}</button>
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => { setSelectedIds([]); setRecordTarget(""); }}><X size={15} aria-hidden="true" /> {text("Cancel selection", "Selectie stoppen")}</button>
        </div>
      ) : null}
      {fieldNotice && queue.length ? <div className="operation-alert warning" role="status"><HardDrive size={17} /> {fieldNotice}</div> : null}
      {fieldError ? <div className="operation-alert error" role="alert"><HardDrive size={17} /> {fieldError}</div> : null}

      {queue.length ? <div className="offline-queue"><div><strong>{text(`${queue.length} upload(s) waiting to be sent`, `${queue.length} upload(s) nog te verzenden`)}</strong><span>{!online ? text("Sent when you're online.", "Wordt verstuurd zodra je online bent.") : savingData && connectionIsMetered() ? text("Automatic sync is paused on this metered connection.", "Automatische synchronisatie is gepauzeerd op deze databundel.") : text("Automatic synchronization is active.", "Automatische synchronisatie is actief.")}</span></div><button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={!online || syncing} onClick={() => void run(() => synchronize(true, true), text("Waiting uploads sent.", "Wachtende uploads verzonden.")).then((sent) => { if (sent) setFieldError(""); })}>{syncing ? <Loader2 className="spin" size={15} /> : <RefreshCw size={15} />} {text("Send now", "Nu verzenden")}</button><div className="offline-queue-list">{queue.map((upload) => <span className={upload.lastError ? "failed" : ""} key={upload.id}><ImageIcon size={14} /><b>{upload.fileName}</b><small title={upload.lastError ?? undefined}>{upload.lastError ? text("Sending failed · tap Send now", "Verzenden mislukt · tik op Nu verzenden") : humanSize(upload.queuedSize)}{!upload.lastError && upload.compressed ? ` · ${Math.round((1 - upload.queuedSize / upload.originalSize) * 100)}% ${text("saved", "bespaard")}` : ""}</small><button type="button" aria-label={text("Remove queued upload", "Verwijder wachtende upload")} onClick={() => void askConfirm({ title: text(`Remove ${upload.fileName} from this device?`, `${upload.fileName} van dit apparaat verwijderen?`), note: text("It has not been sent and cannot be restored.", "Het bestand is niet verstuurd en kan niet worden hersteld."), action: text("Remove", "Verwijderen"), danger: true }).then((sure) => { if (sure) void removeOfflineUpload(upload.id).then(reloadQueue); })}><Trash2 size={14} /></button></span>)}</div></div> : null}


      {/* The pictures stand under the day they were taken, newest day first: that is the
          order a supervisor remembers them in, and the order the day report reads in. */}
      {dayGroups.map((group) => (
        <section className="media-day-group" key={group.key || "undated"}>
          <header className="media-day-heading">
            <strong>{dayGroupLabel(group.key, {
              todayKey,
              yesterdayKey,
              today: text("Today", "Vandaag"),
              yesterday: text("Yesterday", "Gisteren"),
              undated: text("Without a date", "Zonder datum"),
              formatDate: (key: string) => new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "America/Paramaribo" }).format(new Date(`${key}T12:00:00-03:00`)),
            })}</strong>
            <small>{group.files.length} {text(group.files.length === 1 ? "file" : "files", group.files.length === 1 ? "bestand" : "bestanden")}</small>
          </header>
      <div className={`media-gallery${assetsMode && viewMode === "list" ? " asset-list-view" : ""}`}>
        {group.stacks.map((stack) => {
          const file = stack.files[0];
          if (!file) return null;
          const folder = data.mediaFolders.find((item) => item.id === file.folder_id);
          const capture = data.visualCaptures.find((item) => item.file_id === file.id);
          const origins = originResolver.origins(file.id);
          return <article className={`media-card${stack.files.length > 1 ? " media-stack-card" : ""}`} key={stack.key}>
            {canAddMedia || assetsMode ? <label className="asset-select"><input type="checkbox" checked={stack.files.every((frame) => selectedIds.includes(frame.id))} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...new Set([...current, ...stack.files.map((frame) => frame.id)])] : current.filter((id) => !stack.files.some((frame) => frame.id === id)))} /><span className="sr-only">{text(`Select ${file.original_name}`, `Selecteer ${file.original_name}`)}</span></label> : null}
            <button className="media-card-open" type="button" onClick={() => { setOpenFileId(file.id); setOpenStackIds(stack.files.map((frame) => frame.id)); }} aria-label={text(`Open the details of ${file.original_name}`, `Open de details van ${file.original_name}`)}>
              {file.mime_type.startsWith("image/") ? <span className="media-stack-thumbnails">{stack.files.slice(0, 4).map((frame) => <SecureImage client={client} file={frame} key={frame.id} />)}{stack.files.length > 1 ? <em>{stack.files.length} {text("photos", "foto's")}</em> : null}</span> : <span className="media-file-icon"><HardDrive size={28} /></span>}
              {/* The crop below squashes a 2:1 sphere into a thin band; without this badge that
                  reads as a broken image instead of the interactive 360° photo it is. Shown
                  regardless of stack size or whether the capture has a title. */}
              {capture?.capture_type === "panorama" ? <span className="media-360-badge"><ScanLine size={12} /> 360°</span> : null}
              <span className="media-card-open-hint"><Maximize2 size={14} /> {text("Open", "Openen")}</span>
            </button><div>{file.document_code ? <span className="media-code-chip">{file.document_code}</span> : null}<strong title={file.original_name}>{readableFileLabel(file, {
              title: capture?.title ?? "",
              kindLabel: capture?.capture_type === "panorama" ? "360°" : file.mime_type.startsWith("image/") ? text("Photo", "Foto") : text("File", "Bestand"),
              formatDate: (value: string) => value ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "America/Paramaribo" }).format(new Date(value)) : "",
            })}</strong><span>{[capture?.capture_number, capture?.location_label || buildingNameOf(file.building_id), assetsMode ? folder?.name ?? text("Unfiled", "Zonder map") : "", stack.files.length > 1 ? text(`${stack.files.length} frames`, `${stack.files.length} beelden`) : humanSize(file.size_bytes)].filter(Boolean).join(" · ")}</span><span className="media-origin-chips">{origins.length ? origins.map((origin) => <em className="media-origin-chip" title={origin.title} key={`${origin.kind}:${origin.recordId}`}>{origin.number || origin.kind}</em>) : <em className="media-origin-chip">{text("Not linked to a record yet", "Nog niet aan een registratie gekoppeld")}</em>}</span></div><span className="media-file-actions"><button type="button" onClick={() => transfer(openProjectFile(client, file.id, file.original_name))} aria-label={text("Open file", "Bestand openen")}><ExternalLink size={15} /></button><button type="button" onClick={() => transfer(downloadProjectFile(client, file.id, file.original_name))} aria-label={text("Download file", "Bestand downloaden")}><Download size={15} /></button>{canAddMedia && assetsMode ? <button type="button" onClick={() => void renameFile(file)} aria-label={text("Rename file", "Bestand hernoemen")}><Pencil size={15} /></button> : null}{canAddMedia ? <button type="button" onClick={() => void softDeleteFiles(stack.files)} aria-label={text("Delete", "Verwijderen")}><Trash2 size={15} /></button> : null}</span></article>;
        })}
      </div>
        </section>
      ))}
      {/* The photo screen has no folders, so its empty state cannot talk about one: "this
          folder is empty" named a thing the supervisor could not go and look at. */}
      {!files.length ? <div className="empty-list-state"><strong>{narrowed
        ? assetsMode ? text("No files match these filters.", "Geen bestanden met deze filters.") : text("No photos found.", "Geen foto's gevonden.")
        : assetsMode ? text("This folder is empty", "Deze map is leeg") : text("No photos yet", "Nog geen foto's")}</strong></div> : null}
      {assetsMode && assetRecords.length ? <details className="asset-record-library" open={Boolean(assetQuery.trim())}>
        <summary>{text("Reports and registered forms", "Rapporten en geregistreerde formulieren")} ({assetRecords.length})</summary>
        {assetRecords.length > 250 ? <p>{text(`250 of ${assetRecords.length}, search for older ones`, `250 van ${assetRecords.length}, zoek voor oudere`)}</p> : null}
        <div className="asset-record-grid">{assetRecords.slice(0, 250).map((record) => <button type="button" onClick={() => openRecord?.(record.tab, record.id, record.kind)} key={`${record.tab}:${record.id}`}><span className="media-code-chip">{record.code}</span><strong>{record.kind === "report" ? text("Day report", "Dagrapport") : record.title}</strong><small>{statusText(record.status, text)} · {new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${recordDay(record.date)}T12:00:00Z`))}</small>{record.signed ? <em>{text("Signed", "Ondertekend")}</em> : null}</button>)}</div>
      </details> : null}
      <label className="data-saver-toggle"><input type="checkbox" checked={savingData} onChange={(event) => { setSavingData(event.target.checked); setDataSaverEnabled(event.target.checked); }} /><span><strong>{text("Save mobile data", "Mobiele data besparen")}</strong><small>{text("Pause automatic uploads on a metered connection. Photo files keep their original size.", "Pauzeert automatische uploads op een databundel. Fotobestanden behouden hun oorspronkelijke grootte.")}</small></span></label>
      {openFile ? (
        <StoredPhotoDetail
          data={data}
          buildings={buildings}
          file={openFile}
          client={client}
          busy={busy}
          run={run}
          projectId={projectId}
          close={() => { setOpenFileId(""); setOpenStackIds([]); }}
          openMarking={markPhotoIssue}
          showFolder={assetsMode}
          stackFiles={openStackFiles.length ? openStackFiles : [openFile]}
          openRecord={openRecord}
          onPrevious={openStackAt(openAt - 1)}
          onNext={openStackAt(openAt + 1)}
          onDelete={canAddMedia ? (targets) => { setOpenFileId(""); setOpenStackIds([]); void softDeleteFiles(targets); } : undefined}
          onDescribe={canAddMedia ? (targets) => void describeFiles(targets) : undefined}
        />
      ) : null}
    </section>
  );
}
