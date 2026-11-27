"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { AlertTriangle, MapPin, X } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { BuildingOption } from "@/app/building-picker";
import { DrawingLocationPicker, drawingLocationLabel, type DrawingLocation } from "@/app/drawing-location-picker";
import { useSpecDirectory } from "@/app/forms/spec-directory";
import { drawingChoices, hasOtherRevisions } from "@/lib/forms/drawing-choices.mjs";
import { useLanguage } from "@/lib/i18n";
import type { FileRecord } from "@/lib/supabase/operations";

/**
 * V5-03 · the Location block of every form with a location (Excel `Form Steps & Location` row 5 and L1-L4, START HERE
 * row 28; mockups 02-15): choose the drawing first (Project Documents, latest For Construction revision) → Building /
 * area and Level / floor are taken from the drawing → tap the spot (the pin) → exact location text. The building and level
 * pickers of the form come after the drawing (children) and stay editable. Without a drawing the form is completed with
 * those pickers alone, which is the fallback the sheet allows ("otherwise user completes text").
 */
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
  const [showAll, setShowAll] = useState(false);
  const [picking, setPicking] = useState(false);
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

  const place = (fileId: string) => {
    const choice = byFile.get(fileId);
    if (choice) onPlace({ buildingId: choice.buildingId, levelNodeId: choice.levelNodeId });
  };
  const keep = (location: DrawingLocation) => {
    const choice = byFile.get(location.fileId);
    onChange({ ...location, documentId: choice?.documentId || undefined, revisionId: choice?.revisionId || undefined, revision: choice?.revision || undefined });
  };

  return (
    <div className="location-block" data-location-block={id}>
      <div className="sheet-drawing-location">
        <DrawingLocationPicker inline key={`${id}-${buildingId}-${showAll ? "all" : "issued"}`} drawings={drawings} buildings={buildings} client={client}
          initial={value} subject="record" labelFor={labelFor} onDrawingChange={place} close={() => undefined} save={keep} />
        <div className="sheet-drawing-tools">
          {value ? (
            <span className="sheet-drawing-location-summary"><MapPin size={14} aria-hidden="true" /> {chosen ? `${chosen.label}${value.pageNumber > 1 ? ` · ${text("page", "pagina")} ${value.pageNumber}` : ""}` : drawingLocationLabel(value, text("page", "pagina"))}</span>
          ) : (
            <small>{drawings.length
              ? text("Choose the drawing first, then tap the spot. Building and level follow the drawing.", "Kies eerst de tekening en tik dan de plek aan. Gebouw en niveau volgen de tekening.")
              : text("No issued drawing for this project yet: choose the building and level below. Drawings are added under Project Documents.", "Nog geen uitgegeven tekening voor dit project: kies hieronder gebouw en niveau. Tekeningen voeg je toe onder Projectdocumenten.")}</small>
          )}
          {drawings.length ? (
            <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled} onClick={() => setPicking(true)}><MapPin size={14} /> {value ? text("Change on drawing", "Wijzigen op tekening") : text("Open the drawing", "Tekening openen")}</button>
          ) : null}
          {value ? <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={disabled} onClick={() => onChange(null)}><X size={14} /> {text("Remove the pin", "Pin verwijderen")}</button> : null}
          {others ? (
            <label className="location-block-all">
              <input type="checkbox" checked={showAll} disabled={disabled} onChange={(event) => setShowAll(event.target.checked)} /> {text("Show other revisions", "Andere revisies tonen")}
            </label>
          ) : null}
        </div>
        {value && chosen && !chosen.current ? (
          <p className="form-helper location-block-warning" role="status"><AlertTriangle size={14} aria-hidden="true" /> {text(`Rev ${chosen.revision} is no longer the current revision. This record stays on Rev ${chosen.revision}; choose the drawing again for the current one.`, `Rev ${chosen.revision} is niet meer de geldende revisie. Dit record blijft op Rev ${chosen.revision}; kies de tekening opnieuw voor de geldende.`)}</p>
        ) : null}
        {value && !chosen ? (
          <p className="form-helper location-block-warning" role="status"><AlertTriangle size={14} aria-hidden="true" /> {text("The drawing of this pin is no longer available; the pin is kept with the record.", "De tekening van deze pin is niet meer beschikbaar; de pin blijft bij het record.")}</p>
        ) : null}
        {picking ? (
          <DrawingLocationPicker drawings={drawings} buildings={buildings} client={client} initial={value} subject="record" labelFor={labelFor} onDrawingChange={place}
            close={() => setPicking(false)} save={(location) => { keep(location); setPicking(false); }} />
        ) : null}
      </div>
      {children ? (
        <div className="sheet-location">
          {children}
          {fromDrawing ? <p className="form-helper">{text("Building and level are taken from the drawing; change them if needed.", "Gebouw en niveau komen uit de tekening; wijzig ze zo nodig.")}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
