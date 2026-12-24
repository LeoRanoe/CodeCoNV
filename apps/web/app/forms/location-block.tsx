"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { AlertTriangle, Lock, MapPin, Pencil, Trash2 } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { BuildingOption } from "@/app/building-picker";
import { DrawingLocationPicker, drawingLocationLabel, type DrawingLocation } from "@/app/drawing-location-picker";
import { useSpecDirectory } from "@/app/forms/spec-directory";
import { drawingChoices, hasOtherRevisions } from "@/lib/forms/drawing-choices.mjs";
import { gridLocationText } from "@/lib/forms/drawing-grid.mjs";
import { revisionReferenceText } from "@/lib/documents/document-register.mjs";
import { useLanguage } from "@/lib/i18n";
import type { FileRecord } from "@/lib/supabase/operations";

/**
 * V5-03 · the Location block of every form with a location (Excel `Form Steps & Location` row 5 and L1-L4, START HERE
 * row 28; mockups 02-15): choose the drawing first (Project Documents, latest For Construction revision) → Building /
 * area and Level / floor are taken from the drawing → tap the spot (the pin) → exact location text. The building and level
 * pickers of the form come after the drawing (children) and stay editable. Without a drawing the form is completed with
 * those pickers alone, which is the fallback the sheet allows ("otherwise user completes text").
 *
 * Layout of mockups 01-15: the drawing on the left; on the right the Drawing dropdown, then Building / area and
 * Level / floor "FROM DRAWING" (locked, with "Change" to correct them in the form's own pickers). One column under 760 px.
 */
/**
 * Building / area and Level / floor "FROM DRAWING" (Excel Form Steps & Location L3, mockups 01-15): read-only while the
 * chosen drawing gives them; "Change building or level" opens the form's own pickers.
 */
export function PlaceFromDrawing({ building, level, disabled, onChange }: { building: string; level: string; disabled?: boolean; onChange: () => void }) {
  const { text } = useLanguage();
  return (
    <div className="location-from-drawing" data-location-from-drawing>
      {[[text("Building / area", "Gebouw / gebied"), building], [text("Level / floor", "Niveau / verdieping"), level]].map(([caption, shown]) => (
        <div className="form-field spec-field spec-readonly spec-locked" key={caption}>
          <span>{caption} <span className="form-auto-tag">{text("From drawing", "Uit tekening")}</span></span>
          <strong>{shown || "—"} <Lock size={14} aria-hidden="true" /></strong>
        </div>
      ))}
      <button className="ui-button ui-button--quiet ui-button--md location-from-drawing-change" type="button" disabled={disabled} onClick={onChange}>
        <Pencil size={15} aria-hidden="true" />
        {text("Change building or level", "Gebouw of niveau wijzigen")}
      </button>
    </div>
  );
}

/**
 * The form's "Exact location / grid / level" (Form Steps & Location row 2, L3; mockups 05-07, 10-14): the sheet form
 * hands it to the Location block, which shows it in its right column under Building / area and Level / floor.
 */
export const LocationDetailContext = createContext<ReactNode>(null);

/**
 * Mockups 09-11 "Drawing / specification reference · DEFAULT · Filled from the drawing below": the form hears which
 * drawing revision was chosen here and fills its reference while that is still empty.
 */
export const LocationDrawingSinkContext = createContext<((reference: string, revisionRef: string) => void) | null>(null);

/**
 * G03 · Form Steps & Location L3: "Pin fills / suggests the Exact location text (grid / room) when the drawing has grid
 * metadata; otherwise user completes text." The form takes the text (Grid C/4) while its exact location is empty or
 * still holds the previous suggestion; a typed text is never overwritten.
 */
export const LocationGridSinkContext = createContext<((text: string, previous: string) => void) | null>(null);

export function LocationBlock({
  id,
  client,
  files,
  buildings,
  buildingId,
  value,
  onChange,
  onPlace,
  children,
  disabled,
}: {
  id: string;
  client: SupabaseClient;
  files: FileRecord[];
  buildings: BuildingOption[];
  /** The building the form has now, so that building's drawings come first. */
  buildingId: string;
  value: DrawingLocation | null;
  onChange: (location: DrawingLocation | null) => void;
  /** A drawing was chosen: the building and the level it shows (empty when the register does not say). */
  onPlace: (place: { buildingId: string; levelNodeId: string }) => void;
  /** The form's own Building / area and Level / floor pickers, shown under the drawing. */
  children?: ReactNode;
  disabled?: boolean;
}) {
  const { text } = useLanguage();
  const directory = useSpecDirectory();
  const detail = useContext(LocationDetailContext);
  const drawingSink = useContext(LocationDrawingSinkContext);
  const gridSink = useContext(LocationGridSinkContext);
  const lastGridText = useRef("");
  const [showAll, setShowAll] = useState(false);
  const [picking, setPicking] = useState(false);
  /** The drawing chosen in the dropdown (before the pin), so its building and level show at once. */
  const [selectedFileId, setSelectedFileId] = useState(value?.fileId ?? "");
  const [changing, setChanging] = useState(false);
  // A drawing registered a moment ago is offered at once (the register may have changed since the form opened).
  const refreshDocuments = directory.refreshDocuments;
  useEffect(() => { refreshDocuments?.(); }, [refreshDocuments]);
  const choices = useMemo(
    () => drawingChoices(files, directory.documents, directory.revisions, { buildingId, includeAll: showAll, keepFileId: value?.fileId ?? "" }),
    [buildingId, directory.documents, directory.revisions, files, showAll, value?.fileId],
  );
  const others = useMemo(() => hasOtherRevisions(files, directory.documents, directory.revisions), [directory.documents, directory.revisions, files]);
  const byFile = new Map(choices.map((choice) => [choice.file.id, choice]));
  const chosen = value ? byFile.get(value.fileId) : undefined;
  const drawings = choices.map((choice) => choice.file as FileRecord);
  const labelFor = (file: FileRecord) => byFile.get(file.id)?.label ?? file.original_name.replace(/\.[^.]+$/, "");
  const fromDrawing = Boolean(value && chosen);
  const selected = byFile.get(value?.fileId || selectedFileId);
  const drawingBuilding = selected?.buildingId ? buildings.find((building) => building.id === selected.buildingId)?.name ?? "" : "";
  const drawingLevel = selected?.levelNodeId ? directory.locations.find((node) => node.id === selected.levelNodeId)?.label ?? "" : "";
  const lockedPlace = Boolean(children && selected && (drawingBuilding || drawingLevel) && !changing);

  const place = (fileId: string) => {
    setSelectedFileId(fileId);
    setChanging(false);
    const choice = byFile.get(fileId);
    if (choice) onPlace({ buildingId: choice.buildingId, levelNodeId: choice.levelNodeId });
    const document = choice?.documentId ? directory.documents.find((item) => item.id === choice.documentId) : undefined;
    const revision = choice?.revisionId ? directory.revisions.find((item) => item.id === choice.revisionId) : undefined;
    if (document && revision) drawingSink?.(revisionReferenceText(document, revision), `revision:${revision.id}`);
  };
  const keep = (location: DrawingLocation) => {
    const choice = byFile.get(location.fileId);
    onChange({ ...location, documentId: choice?.documentId || undefined, revisionId: choice?.revisionId || undefined, revision: choice?.revision || undefined });
    const fromGrid = gridLocationText(choice?.grid, location);
    if (fromGrid && gridSink) { gridSink(fromGrid, lastGridText.current); lastGridText.current = fromGrid; }
  };
  const gridText = value ? gridLocationText(byFile.get(value.fileId)?.grid, value) : "";

  return (
    <div className="location-block" data-location-block={id}>
      <div className="location-block-grid">
      <div className="sheet-drawing-location">
        <DrawingLocationPicker inline key={`${id}-${buildingId}-${showAll ? "all" : "issued"}`} drawings={drawings} buildings={buildings} client={client}
          initial={value} subject="record" labelFor={labelFor} onDrawingChange={place} close={() => undefined} save={keep} />
        <div className="sheet-drawing-tools">
          {value ? (
            <span className="sheet-drawing-location-summary"><MapPin size={14} aria-hidden="true" /> {chosen ? `${chosen.label}${value.pageNumber > 1 ? ` · ${text("page", "pagina")} ${value.pageNumber}` : ""}` : drawingLocationLabel(value, text("page", "pagina"))}</span>
          ) : (
            <small>{drawings.length
              ? text("Choose the drawing first, then tap the spot. Building and level follow the drawing.", "Kies eerst de tekening en tik dan de plek aan. Gebouw en niveau volgen de tekening.")
              : text("No issued drawing for this project yet: choose the building and level yourself. Drawings are added under Project Documents.", "Nog geen uitgegeven tekening voor dit project: kies zelf gebouw en niveau. Tekeningen voeg je toe onder Projectdocumenten.")}</small>
          )}
          {drawings.length ? (
            <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled} onClick={() => setPicking(true)}><MapPin size={14} /> {value ? text("Change on drawing", "Wijzigen op tekening") : text("Open the drawing", "Tekening openen")}</button>
          ) : null}
          {value ? <button className="ui-button ui-button--danger ui-button--md" type="button" disabled={disabled} onClick={() => onChange(null)}><Trash2 size={14} /> {value.area?.length ? text("Remove the area", "Gebied verwijderen") : text("Remove the pin", "Pin verwijderen")}</button> : null}
          {others ? (
            <label className="location-block-all">
              <input type="checkbox" checked={showAll} disabled={disabled} onChange={(event) => setShowAll(event.target.checked)} /> {text("Show other revisions", "Andere revisies tonen")}
            </label>
          ) : null}
        </div>
        {gridText ? (
          <p className="form-helper" data-location-grid>{text(`${gridText} · from the drawing grid. Exact location is filled in; you can still change it.`, `${gridText} · uit het stramien van de tekening. Exacte locatie is ingevuld; je kunt die nog wijzigen.`)}</p>
        ) : value && !gridText && chosen ? (
          <p className="form-helper" data-location-no-grid>{text("This drawing has no grid: type the exact location yourself.", "Deze tekening heeft geen stramien: typ de exacte locatie zelf.")}</p>
        ) : null}
        {value && chosen && !chosen.current ? (
          <p className="form-helper location-block-warning" role="status"><AlertTriangle size={14} aria-hidden="true" /> {text(`Rev ${chosen.revision} is no longer the current revision. This record stays on Rev ${chosen.revision}; choose the drawing again for the current one.`, `Rev ${chosen.revision} is niet meer de geldende revisie. Deze registratie blijft op Rev ${chosen.revision}; kies de tekening opnieuw voor de geldende.`)}</p>
        ) : null}
        {value && !chosen ? (
          <p className="form-helper location-block-warning" role="status"><AlertTriangle size={14} aria-hidden="true" /> {text("The drawing of this pin is no longer available; the pin is kept with the record.", "De tekening van deze pin is niet meer beschikbaar; de pin blijft bij de registratie.")}</p>
        ) : null}
        {picking ? (
          <DrawingLocationPicker drawings={drawings} buildings={buildings} client={client} initial={value} subject="record" labelFor={labelFor} onDrawingChange={place}
            close={() => setPicking(false)} save={(location) => { keep(location); setPicking(false); }} />
        ) : null}
      </div>
      {children || detail ? (
        <div className="sheet-location">
          {!children ? null : lockedPlace ? (
            <PlaceFromDrawing building={drawingBuilding} level={drawingLevel} disabled={disabled} onChange={() => setChanging(true)} />
          ) : (
            <>
              {children}
              {fromDrawing ? <p className="form-helper">{text("Building and level are taken from the drawing; change them if needed.", "Gebouw en niveau komen uit de tekening; wijzig ze zo nodig.")}</p> : null}
            </>
          )}
          {detail ? <div className="location-block-detail" data-location-detail>{detail}</div> : null}
        </div>
      ) : null}
      </div>
    </div>
  );
}
