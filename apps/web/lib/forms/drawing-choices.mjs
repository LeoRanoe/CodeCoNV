/**
 * V5-03 · Excel `Form Steps & Location` L1-L3 and `START HERE` row 28: the drawings a form's Location block offers.
 *
 * - A drawing of the Project Documents register is offered by its revision file. By default only the current revision
 *   that is issued For Construction (L2: "Only the latest For Construction revision is selectable by default"); the user
 *   may show the other revisions of the register.
 * - The building and level of the record come from the drawing: the document's buildings (else the file's building)
 *   and the document's level (L3).
 * - A drawing file that is not in the register (uploaded before the register existed) stays selectable, so no project
 *   loses its drawings; it gives the file's building and no level.
 * - The drawing a record already points at is always offered, also when it is superseded (L2: superseded drawings stay
 *   linked to old records), and marked so.
 */

const supported = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

/**
 * @typedef {{ id: string, building_id: string | null, original_name: string, mime_type: string, category: string, status: string, document_code?: string | null }} DrawingFile
 * @typedef {{ id: string, document_number: string | null, title: string, current_revision_id: string | null, document_type?: string | null, building_ids?: string[] | null, level_node_id?: string | null, drawing_grid?: import("./drawing-grid.mjs").DrawingGrid | null }} RegisterDocument
 * @typedef {{ id: string, document_id: string, revision: string, review_status: string, superseded_at: string | null, file_id?: string | null }} RegisterRevision
 * @typedef {{ file: DrawingFile, documentId: string, revisionId: string, revision: string, reviewStatus: string, current: boolean, standard: boolean, buildingId: string, levelNodeId: string, label: string, grid: import("./drawing-grid.mjs").DrawingGrid | null }} DrawingChoice
 */

/**
 * @param {DrawingFile[]} files
 * @param {RegisterDocument[]} documents
 * @param {RegisterRevision[]} revisions
 * @param {{ buildingId?: string, includeAll?: boolean, keepFileId?: string }} [options]
 * @returns {DrawingChoice[]}
 */
export function drawingChoices(files, documents, revisions, { buildingId = "", includeAll = false, keepFileId = "" } = {}) {
  const usable = new Map((files ?? []).filter((file) => file.status === "available" && supported.has(file.mime_type)).map((file) => [file.id, file]));
  const documentsById = new Map((documents ?? []).map((document) => [document.id, document]));
  const registered = new Set();
  /** @type {DrawingChoice[]} */
  const out = [];
  for (const revision of revisions ?? []) {
    if (!revision.file_id) continue;
    registered.add(revision.file_id);
    const document = documentsById.get(revision.document_id);
    const file = usable.get(revision.file_id);
    if (!document || !file) continue;
    const isDrawing = document.document_type === "drawing" || file.category === "drawing";
    if (!isDrawing) continue;
    const current = document.current_revision_id === revision.id && !revision.superseded_at;
    const standard = current && revision.review_status === "for_construction";
    if (!standard && !includeAll && file.id !== keepFileId) continue;
    out.push({
      file,
      documentId: document.id,
      revisionId: revision.id,
      revision: revision.revision,
      reviewStatus: revision.review_status,
      current,
      standard,
      buildingId: document.building_ids?.[0] ?? file.building_id ?? "",
      levelNodeId: document.level_node_id ?? "",
      label: `${document.document_number ? `${document.document_number} · ` : ""}${document.title} · Rev ${revision.revision}`,
      // G03: the grid of the drawing (register), so a pin or an area names its grid cell(s).
      grid: document.drawing_grid ?? null,
    });
  }
  for (const file of usable.values()) {
    if (registered.has(file.id) || file.category !== "drawing") continue;
    out.push({ file, documentId: "", revisionId: "", revision: "", reviewStatus: "", current: true, standard: true, buildingId: file.building_id ?? "", levelNodeId: "", label: file.original_name.replace(/\.[^.]+$/, ""), grid: null });
  }
  const rank = (choice) => (buildingId && choice.buildingId === buildingId ? 0 : choice.buildingId ? 2 : 1);
  return out.sort((left, right) => rank(left) - rank(right) || Number(right.standard) - Number(left.standard) || left.label.localeCompare(right.label));
}

/** Whether a register drawing has other revisions than the ones shown by default. */
export function hasOtherRevisions(files, documents, revisions) {
  return drawingChoices(files, documents, revisions, { includeAll: true }).some((choice) => !choice.standard);
}
