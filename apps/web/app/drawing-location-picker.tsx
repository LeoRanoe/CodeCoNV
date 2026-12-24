"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { AlertTriangle, ChevronLeft, ChevronRight, Check, FileText, Loader2, MapPin, Search, Undo2, X, Square, Eraser } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { BuildingOption } from "@/app/building-picker";
import { useLanguage } from "@/lib/i18n";
import { panDrawingViewport, resetDrawingViewport, zoomDrawingViewport } from "@/lib/drawings/viewport.mjs";
import { normalizedImagePoint } from "@/lib/images/field-image.mjs";
import { areaCentre } from "@/lib/forms/drawing-grid.mjs";
import { loadProjectFilePreviewObjectUrl } from "@/lib/storage/gateway";
import type { FileRecord } from "@/lib/supabase/operations";
import { ModalLayer } from "@/app/forms/modal-layer";
import { userFacingError } from "@/lib/user-facing-error";

/**
 * "Locatie kunnen kiezen in PDF" — the client does not want to type a room name that only the
 * person who was there understands. Pointing at the spot on the building drawing says exactly
 * where a photo was taken, and the point stays on the drawing afterwards as a pin, so the same
 * picture can be found back from the plan instead of from a list of file names.
 */
export type DrawingLocation = {
  fileId: string;
  fileName: string;
  pageNumber: number;
  xRatio: number;
  yRatio: number;
  /** V5-03: the Project Documents entry and the revision the pin was placed on (Form Steps & Location L3). */
  documentId?: string;
  revisionId?: string;
  revision?: string;
  /** G02 · L3 "places a pin or draws an area": the area's corners relative to the page (0-1); x/y is its centre. */
  area?: Array<[number, number]>;
};

type AreaPoints = Array<[number, number]>;

const supportedDrawingMimeTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

/**
 * The drawings that can be pointed at, with the ones of the building you are standing in
 * first. A photo is not always taken in the building whose drawings were uploaded last,
 * and a picker that shows one drawing and calls it "the" drawing is exactly what the
 * client ran into: "bij point on drawing moet ik een tekening kunnen kiezen".
 */
export function pickableDrawings(files: FileRecord[], buildingId: string) {
  return files
    .filter((file) =>
      file.category === "drawing"
      && file.status === "available"
      && supportedDrawingMimeTypes.includes(file.mime_type))
    .sort((left, right) => {
      const rank = (file: FileRecord) => (buildingId && file.building_id === buildingId ? 0 : file.building_id ? 2 : 1);
      return rank(left) - rank(right) || left.original_name.localeCompare(right.original_name);
    });
}

/** How the chosen spot reads in the register and on the photo card. */
export function drawingLocationLabel(location: DrawingLocation, pageWord: string) {
  const name = location.fileName.replace(/\.[^.]+$/, "");
  return location.pageNumber > 1 ? `${name} · ${pageWord} ${location.pageNumber}` : name;
}

export function DrawingLocationPicker({
  drawings,
  buildings = [],
  client,
  initial,
  subject = "photo",
  inline = false,
  labelFor,
  onDrawingChange,
  close,
  save,
}: {
  drawings: FileRecord[];
  /** Only to name the building a drawing belongs to, so two floor plans stay apart. */
  buildings?: BuildingOption[];
  client: SupabaseClient;
  initial?: DrawingLocation | null;
  /** What is being placed: a photo (the default) or a register record such as a Works form. */
  subject?: "photo" | "record";
  /** Shown inside the form (the mockups' Location card) instead of over it: a tap on the drawing saves the spot at once. */
  inline?: boolean;
  /** V5-03: how a drawing reads in the list (document number, title and revision of the Project Documents register). */
  labelFor?: (drawing: FileRecord) => string;
  /** V5-03: a drawing was chosen (before the pin): the form takes its building and level. */
  onDrawingChange?: (fileId: string) => void;
  close: () => void;
  save: (location: DrawingLocation) => void;
}) {
  const { text } = useLanguage();
  const [activeId, setActiveId] = useState(initial?.fileId ?? "");
  const activeDrawing = drawings.find((drawing) => drawing.id === activeId) ?? null;
  const [query, setQuery] = useState("");
  const [pageNumber, setPageNumber] = useState(initial?.pageNumber ?? 1);
  const [pageCount, setPageCount] = useState(1);
  const [point, setPoint] = useState<{ xRatio: number; yRatio: number } | null>(
    initial && initial.fileId === activeId ? { xRatio: initial.xRatio, yRatio: initial.yRatio } : null,
  );
  // G02: a pin or an area (Form Steps & Location L3). An area is built from taps on its corners.
  const [mode, setMode] = useState<"pin" | "area">(initial?.area?.length ? "area" : "pin");
  const [area, setArea] = useState<AreaPoints>(initial && initial.fileId === activeId && initial.area?.length ? initial.area : []);
  const resetSpot = () => { setPoint(null); setArea([]); };
  // G02: a record opened again receives its stored pin or area after the picker is on screen. While no drawing is chosen
  // yet, the stored location is taken over once (drawing, page, spot, area), so the shape is shown on the drawing again.
  const [adoptedFileId, setAdoptedFileId] = useState(initial?.fileId ?? "");
  if (initial?.fileId && !activeId && adoptedFileId !== initial.fileId) {
    setAdoptedFileId(initial.fileId);
    setActiveId(initial.fileId);
    setPageNumber(initial.pageNumber || 1);
    setPoint({ xRatio: initial.xRatio, yRatio: initial.yRatio });
    setMode(initial.area?.length ? "area" : "pin");
    setArea(initial.area?.length ? initial.area : []);
  }

  const buildingName = (drawing: FileRecord) => buildings.find((building) => building.id === drawing.building_id)?.name
    ?? text("Whole project", "Hele project");
  const term = query.trim().toLowerCase();
  const shown = term
    ? drawings.filter((drawing) => `${drawing.original_name} ${drawing.document_code ?? ""} ${buildingName(drawing)}`.toLowerCase().includes(term))
    : drawings;

  const located = (spot: { xRatio: number; yRatio: number }, corners: AreaPoints | null): DrawingLocation | null => activeDrawing ? ({
    fileId: activeDrawing.id, fileName: activeDrawing.original_name, pageNumber, xRatio: spot.xRatio, yRatio: spot.yRatio, ...(corners ? { area: corners } : {}),
  }) : null;
  const applyArea = (next: AreaPoints) => {
    setArea(next);
    if (next.length < 3) { setPoint(null); return; }
    const centre = areaCentre(next);
    setPoint(centre);
    const location = located(centre, next);
    if (inline && location) save(location);
  };
  const choose = (clientX: number, clientY: number, target: HTMLElement) => {
    const normalized = normalizedImagePoint(clientX, clientY, target.getBoundingClientRect());
    if (mode === "area") { applyArea([...area, [Math.round(normalized.x * 1e6) / 1e6, Math.round(normalized.y * 1e6) / 1e6]]); return; }
    setPoint({ xRatio: normalized.x, yRatio: normalized.y });
    const location = located({ xRatio: normalized.x, yRatio: normalized.y }, null);
    if (inline && location) save(location);
  };
  const switchMode = (next: "pin" | "area") => { if (next !== mode) { setMode(next); resetSpot(); } };
  const ready = mode === "area" ? area.length >= 3 && Boolean(point) : Boolean(point);
  const modeBar = activeDrawing ? (
    <div className="drawing-location-mode" role="group" aria-label={text("Pin or area", "Pin of gebied")}>
      <button type="button" className="ui-button ui-button--secondary ui-button--md" aria-pressed={mode === "pin"} onClick={() => switchMode("pin")}><MapPin size={14} /> {text("Pin", "Pin")}</button>
      <button type="button" className="ui-button ui-button--secondary ui-button--md" aria-pressed={mode === "area"} onClick={() => switchMode("area")}><Square size={15} aria-hidden="true" /> {text("Area", "Gebied")}</button>
      {mode === "area" ? (
        <>
          <button type="button" className="ui-button ui-button--quiet ui-button--md" disabled={!area.length} onClick={() => applyArea(area.slice(0, -1))}><Undo2 size={14} /> {text("Undo point", "Punt terug")}</button>
          <button type="button" className="ui-button ui-button--quiet ui-button--md" disabled={!area.length} onClick={() => applyArea([])}><Eraser size={14} /> {text("Clear area", "Gebied wissen")}</button>
          <small role="status">{area.length >= 3
            ? text(`Area of ${area.length} points`, `Gebied van ${area.length} punten`)
            : text(`Tap the corners of the area (${area.length} of at least 3)`, `Tik de hoeken van het gebied aan (${area.length} van minstens 3)`)}</small>
        </>
      ) : null}
    </div>
  ) : null;

  const frame = (children: React.ReactNode) => inline ? (
    <section className="drawing-location-inline" aria-label={text("Drawing and spot", "Tekening en plek")}>{children}</section>
  ) : (
    <ModalLayer>
      <div className="modal-backdrop" role="presentation" onPointerDown={(event) => event.target === event.currentTarget && close()}>
        <section className="modal drawing-location-modal" role="dialog" aria-modal="true" aria-labelledby="drawing-location-title">{children}</section>
      </div>
    </ModalLayer>
  );

  return frame(
    <>
        <header className="modal-header">
          <div>
            <h2 id="drawing-location-title">{activeDrawing
              ? (subject === "photo" ? text("Tap where this photo was taken", "Tik waar deze foto is genomen") : text("Tap the spot on the drawing", "Tik de plek aan op de tekening"))
              : text("Choose the drawing first", "Kies eerst de tekening")}</h2>
            <p>{activeDrawing
              ? text("Saved as a pin on the drawing.", "Opgeslagen als pin op de tekening.")
              : (subject === "photo" ? text("Choose the drawing this photo belongs to.", "Kies de tekening waar deze foto bij hoort.") : text("Choose the drawing this record belongs to.", "Kies de tekening waar deze registratie bij hoort."))}</p>
          </div>
          <button className="modal-close" type="button" onClick={close} aria-label={text("Close", "Sluiten")}><X size={18} /></button>
        </header>

        <div className="modal-body drawing-location-body">
          {/* Choosing comes first. The picker used to open straight on whichever drawing
              happened to be first in the list, and called it the location of the photo. */}
          {/* Inside the form (mockups 02-15, Location card) the drawing is one dropdown with the drawing under it;
              the popup keeps the searchable list. */}
          {inline ? (
            <>
              <label className="form-field drawing-inline-select">
                <span>{text("Drawing", "Tekening")}</span>
                <select value={activeId} onChange={(event) => { setActiveId(event.target.value); setPageNumber(1); resetSpot(); onDrawingChange?.(event.target.value); }}>
                  <option value="">{drawings.length ? text("Choose the drawing first", "Kies eerst de tekening") : text("No drawings yet", "Nog geen tekeningen")}</option>
                  {drawings.map((drawing) => (
                    <option value={drawing.id} key={drawing.id}>
                      {drawing.mime_type === "application/pdf" ? "PDF · " : ""}{labelFor ? labelFor(drawing) : `${drawing.original_name.replace(/\.[^.]+$/, "")}${drawing.document_code ? ` · ${drawing.document_code}` : ""}`} · {buildingName(drawing)}
                    </option>
                  ))}
                </select>
                <small>{drawings.length
                  ? text("Project Documents · tap the spot on the drawing", "Projectdocumenten · tik de plek aan op de tekening")
                  : text("Upload drawings under Project Documents, then pick the spot here.", "Upload tekeningen onder Projectdocumenten en kies de plek dan hier.")}</small>
              </label>
              {modeBar}
              {activeDrawing ? (
                <DrawingPointCanvas
                  subject={subject}
                  key={`${activeDrawing.id}-${pageNumber}`}
                  file={activeDrawing}
                  pageNumber={pageNumber}
                  client={client}
                  point={point}
                  area={area}
                  onPageCount={setPageCount}
                  onPoint={choose}
                />
              ) : (
                <div className="drawing-inline-empty">{drawings.length
                  ? text("Choose the drawing, then tap the spot on it.", "Kies de tekening en tik dan de plek aan.")
                  : text("This project has no drawings yet.", "Dit project heeft nog geen tekeningen.")}</div>
              )}
              {activeDrawing && pageCount > 1 ? (
                <div className="drawing-location-pages">
                  <button type="button" disabled={pageNumber <= 1} onClick={() => { setPageNumber(pageNumber - 1); resetSpot(); }} aria-label={text("Previous page", "Vorige pagina")}><ChevronLeft size={17} /></button>
                  <span>{text(`Page ${pageNumber} of ${pageCount}`, `Pagina ${pageNumber} van ${pageCount}`)}</span>
                  <button type="button" disabled={pageNumber >= pageCount} onClick={() => { setPageNumber(pageNumber + 1); resetSpot(); }} aria-label={text("Next page", "Volgende pagina")}><ChevronRight size={17} /></button>
                </div>
              ) : null}
            </>
          ) : !activeDrawing ? (
            <div className="drawing-choice-list">
              {drawings.length > 4 ? (
                <label className="drawing-choice-search">
                  <Search size={15} />
                  <span className="sr-only">{text("Search drawings", "Zoek tekeningen")}</span>
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text("Search name, code or building", "Zoek naam, code of gebouw")} />
                </label>
              ) : null}
              {shown.map((drawing) => (
                <button
                  type="button"
                  onClick={() => { setActiveId(drawing.id); setPageNumber(1); resetSpot(); }}
                  key={drawing.id}
                >
                  <span className="drawing-choice-icon"><FileText size={18} /></span>
                  <span>
                    <strong>{drawing.original_name.replace(/\.[^.]+$/, "")}</strong>
                    <small>{buildingName(drawing)} · {drawing.mime_type === "application/pdf" ? "PDF" : text("Image", "Afbeelding")}{drawing.document_code ? ` · ${drawing.document_code}` : ""}</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
              {!shown.length ? <p className="form-intro">{drawings.length ? text("No drawing matches this search.", "Geen tekening gevonden met deze zoekterm.") : text("This project has no drawings yet. Upload them under Project Documents, then pick the spot here.", "Dit project heeft nog geen tekeningen. Upload ze onder Projectdocumenten en kies de plek dan hier.")}</p> : null}
            </div>
          ) : (
            <>
              <div className="drawing-location-chosen">
                <span><strong>{activeDrawing.original_name.replace(/\.[^.]+$/, "")}</strong><small>{buildingName(activeDrawing)}{activeDrawing.document_code ? ` · ${activeDrawing.document_code}` : ""}</small></span>
                {drawings.length > 1 ? (
                  <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => { setActiveId(""); resetSpot(); setPageNumber(1); }}>
                    <ChevronLeft size={15} /> {text("Choose another drawing", "Andere tekening kiezen")}
                  </button>
                ) : null}
              </div>

              {modeBar}
              <DrawingPointCanvas
                subject={subject}
                key={`${activeDrawing.id}-${pageNumber}`}
                file={activeDrawing}
                pageNumber={pageNumber}
                client={client}
                point={point}
                area={area}
                onPageCount={setPageCount}
                onPoint={choose}
              />

              {pageCount > 1 ? (
                <div className="drawing-location-pages">
                  <button type="button" disabled={pageNumber <= 1} onClick={() => { setPageNumber(pageNumber - 1); resetSpot(); }} aria-label={text("Previous page", "Vorige pagina")}><ChevronLeft size={17} /></button>
                  <span>{text(`Page ${pageNumber} of ${pageCount}`, `Pagina ${pageNumber} van ${pageCount}`)}</span>
                  <button type="button" disabled={pageNumber >= pageCount} onClick={() => { setPageNumber(pageNumber + 1); resetSpot(); }} aria-label={text("Next page", "Volgende pagina")}><ChevronRight size={17} /></button>
                </div>
              ) : null}
            </>
          )}
        </div>

        <footer className="modal-actions">
          <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={close}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button>
          {activeDrawing ? <button
            className="ui-button ui-button--primary ui-button--md"
            type="button"
            disabled={!ready}
            onClick={() => { const location = point && ready ? located(point, mode === "area" ? area : null) : null; if (location) save(location); }}
          ><Check size={15} /> {mode === "area" ? text("Use this area", "Gebruik dit gebied") : text("Use this spot", "Gebruik deze plek")}</button> : null}
        </footer>
    </>,
  );
}

/** A zoomed drawing always fills its frame: it cannot be pushed out of sight. */
function keepOnSheet(viewport: ReturnType<typeof resetDrawingViewport>, bounds: { width: number; height: number }) {
  const within = (offset: number, size: number) => Math.min(0, Math.max(size * (1 - viewport.scale), offset));
  return { ...viewport, offset: { x: within(viewport.offset.x, bounds.width), y: within(viewport.offset.y, bounds.height) } };
}

function DrawingPointCanvas({ file, pageNumber, client, point, area = [], onPageCount, onPoint, subject = "photo" }: {
  file: FileRecord;
  pageNumber: number;
  client: SupabaseClient;
  point: { xRatio: number; yRatio: number } | null;
  area?: AreaPoints;
  onPageCount: (count: number) => void;
  onPoint: (clientX: number, clientY: number, target: HTMLElement) => void;
  subject?: "photo" | "record";
}) {
  const { text } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  /** The fingers on the drawing. A tap is one finger that stays put; two fingers zoom, one finger moves a zoomed drawing. */
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<{ start: { x: number; y: number }; moved: boolean } | null>(null);
  const [viewport, setViewport] = useState(() => resetDrawingViewport());
  const [previewUrl, setPreviewUrl] = useState("");
  const [mimeType, setMimeType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [aspectRatio, setAspectRatio] = useState("4 / 3");
  const [surfaceWidth, setSurfaceWidth] = useState(0);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;
    const measure = () => setSurfaceWidth(Math.max(1, Math.round(surface.getBoundingClientRect().width)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(surface);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    void loadProjectFilePreviewObjectUrl(client, file.id).then((preview) => {
      objectUrl = preview.url;
      if (active) {
        setPreviewUrl(preview.url);
        setMimeType(preview.mimeType);
      } else URL.revokeObjectURL(preview.url);
    }).catch((caught: unknown) => {
      if (active) {
        setLoading(false);
        setError(userFacingError(caught, text, text("Drawing could not be loaded.", "Tekening kon niet worden geladen.")));
      }
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [client, file.id, text]);

  useEffect(() => {
    if (!previewUrl || mimeType !== "application/pdf" || !canvasRef.current || !surfaceWidth) return;
    let cancelled = false;
    let loadingTask: { destroy: () => Promise<void> } | null = null;
    let renderTask: { promise: Promise<void>; cancel: () => void } | null = null;
    setLoading(true);
    setError("");
    void import("pdfjs-dist").then(async (pdfjs) => {
      if (cancelled) return;
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      const task = pdfjs.getDocument({ url: previewUrl });
      loadingTask = task;
      const pdf = await task.promise;
      if (cancelled) return;
      onPageCount(pdf.numPages);
      const page = await pdf.getPage(pageNumber);
      const naturalViewport = page.getViewport({ scale: 1 });
      const pageViewport = page.getViewport({ scale: surfaceWidth / naturalViewport.width });
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      // Wide enough to stay readable when a phone zooms in; the canvas itself keeps the size of the sheet.
      const pixelRatio = Math.max(Math.min(window.devicePixelRatio || 1, 2), 2000 / pageViewport.width);
      canvas.width = Math.floor(pageViewport.width * pixelRatio);
      canvas.height = Math.floor(pageViewport.height * pixelRatio);
      canvas.style.aspectRatio = `${pageViewport.width} / ${pageViewport.height}`;
      setAspectRatio(`${pageViewport.width} / ${pageViewport.height}`);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Drawing canvas is unavailable.");
      renderTask = page.render({ canvas, canvasContext: context, viewport: pageViewport, transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0] });
      await renderTask.promise;
      if (!cancelled) setLoading(false);
    }).catch((caught: unknown) => {
      if (!cancelled && !(caught instanceof Error && caught.name === "RenderingCancelledException")) {
        setLoading(false);
        setError(userFacingError(caught, text, text("PDF page could not be rendered.", "PDF-pagina kon niet worden weergegeven.")));
      }
    });
    return () => {
      cancelled = true;
      renderTask?.cancel();
      void loadingTask?.destroy().catch(() => undefined);
    };
  }, [mimeType, onPageCount, pageNumber, previewUrl, surfaceWidth, text]);

  if (error) return <div className="visual-load-state error"><AlertTriangle size={21} /> {error}</div>;

  return (
    <div className="drawing-canvas-frame drawing-location-frame">
      <div
        ref={surfaceRef}
        className="drawing-canvas-surface"
        style={{ aspectRatio, touchAction: viewport.scale > 1 ? "none" : undefined }}
        role="button"
        tabIndex={0}
        aria-label={subject === "photo" ? text("Drawing. Tap the spot where the photo was taken.", "Tekening. Tik op de plek waar de foto is genomen.") : text("Drawing. Tap the spot of this record.", "Tekening. Tik de plek van deze registratie aan.")}
        onPointerDown={(event) => {
          if (loading || event.button !== 0) return;
          const position = { x: event.clientX, y: event.clientY };
          if (event.isPrimary) pointersRef.current.clear();
          pointersRef.current.set(event.pointerId, position);
          gestureRef.current = { start: position, moved: pointersRef.current.size > 1 };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const before = pointersRef.current.get(event.pointerId);
          const gesture = gestureRef.current;
          if (!before || !gesture) return;
          const position = { x: event.clientX, y: event.clientY };
          const other = [...pointersRef.current].find(([id]) => id !== event.pointerId)?.[1];
          pointersRef.current.set(event.pointerId, position);
          if (Math.hypot(position.x - gesture.start.x, position.y - gesture.start.y) > 8) gesture.moved = true;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (other) {
            const spread = Math.hypot(position.x - other.x, position.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y));
            const middle = { x: (position.x + other.x) / 2 - bounds.left, y: (position.y + other.y) / 2 - bounds.top };
            const shift = { x: (position.x - before.x) / 2, y: (position.y - before.y) / 2 };
            setViewport((current) => keepOnSheet(panDrawingViewport(zoomDrawingViewport(current, current.scale * spread, middle), shift), bounds));
          } else if (gesture.moved) {
            setViewport((current) => keepOnSheet(panDrawingViewport(current, { x: position.x - before.x, y: position.y - before.y }), bounds));
          }
        }}
        onPointerUp={(event) => {
          const known = pointersRef.current.delete(event.pointerId);
          const gesture = gestureRef.current;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
          if (loading || !known || !gesture || gesture.moved || pointersRef.current.size || !contentRef.current) return;
          onPoint(event.clientX, event.clientY, contentRef.current);
        }}
        onPointerCancel={() => { pointersRef.current.clear(); gestureRef.current = null; }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          const bounds = event.currentTarget.getBoundingClientRect();
          onPoint(bounds.left + (bounds.width / 2), bounds.top + (bounds.height / 2), contentRef.current ?? event.currentTarget);
        }}
      >
        <div ref={contentRef} className="drawing-viewport-content" style={{ transform: `translate(${viewport.offset.x}px, ${viewport.offset.y}px) scale(${viewport.scale})` }}>
        {mimeType === "application/pdf" ? <canvas ref={canvasRef} /> : previewUrl ? (
          // A stored drawing is fetched as a blob, which cannot pass through the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt={file.original_name}
            onLoad={(event) => { setAspectRatio(`${event.currentTarget.naturalWidth} / ${event.currentTarget.naturalHeight}`); setLoading(false); onPageCount(1); }}
            onError={() => { setLoading(false); setError(text("Drawing image could not be displayed.", "De tekeningafbeelding kon niet worden weergegeven.")); }}
          />
        ) : null}
        {area.length ? (
          <svg className="drawing-area-overlay" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" data-drawing-area={area.length}>
            {area.length >= 3 ? <polygon points={area.map(([x, y]) => `${x},${y}`).join(" ")} /> : <polyline points={area.map(([x, y]) => `${x},${y}`).join(" ")} />}
            {area.map(([x, y], index) => <circle key={index} cx={x} cy={y} r={0.006} />)}
          </svg>
        ) : null}
        {point ? <span className="drawing-pin-anchor" style={{ left: `${point.xRatio * 100}%`, top: `${point.yRatio * 100}%`, transform: `scale(${1 / viewport.scale})`, transformOrigin: "0 0" }}><span className="drawing-pin pending"><MapPin size={13} /></span></span> : null}
        </div>
        {loading ? <div className="drawing-loading"><Loader2 className="spin" size={22} /> {text("Loading the drawing…", "Tekening laden…")}</div> : null}
      </div>
    </div>
  );
}
