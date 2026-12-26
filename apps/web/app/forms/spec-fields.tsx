"use client";

import { LocationDetailContext, LocationDrawingSinkContext, LocationGridSinkContext } from "@/app/forms/location-block";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { Check, Lock, Plus, X, BookOpenCheck, Trash2 } from "lucide-react";
import {
  activityGuide,
  activityTechnicalPrompts,
  promptSource,
  autoBarDateKey,
  canChooseDecision,
  fieldOptions,
  isEventDateField,
  isOtherOption,
  isRequired,
  isVisible,
  matrixRating,
  riskScore,
  needsOtherExplanation,
  isSheetRow,
  isSheetSlot,
  sheetItemName,
  sheetSections,
  sheetSpan,
  sheetWorkflow,
  chipFields,
  segmentedFields,
  otherKey,
  projectNowLocal,
  sheetLayouts,
  refKey,
  refsKey,
  rowsFor,
  setSpecValue,
  specForms,
  type SheetItem,
  type SheetSection,
  type SpecColumn,
  type SpecField,
  type SpecFormKey,
  type SpecRow,
  type SpecValue,
  type SpecValues,
  withInitial,
} from "@/lib/forms/spec-forms";
import { ChoiceIcon } from "@/lib/forms/choice-icons";
import { candidatesNotYetCompleted, linkFirstFields, linkPrefillPatch } from "@/lib/forms/link-prefill.mjs";
import { validationLimits } from "@/lib/forms/record-defaults.mjs";
import { withCalculatedAnswers } from "@/lib/forms/technical-calc.mjs";
import type { TechnicalPrompt } from "@/lib/forms/technical-prompts";
import { recordMatchesKinds, useSpecDirectory, type SpecDirectoryValue } from "@/app/forms/spec-directory";
import { revisionRefId, revisionReferenceText, revisionStanding, statusMeta } from "@/lib/documents/document-register.mjs";

type Text = (en: string, nl: string) => string;

/** A label inside a sentence: small letters, but NCR and HSE stay capitals. */
const lowerWords = (label: string) => label.replace(/\S+/g, (word) => /^[A-Z]{2,}$/.test(word) ? word : word.toLowerCase());

/** Lists up to this long are pictured tiles; longer lists stay a dropdown. */
const maxTiles = 6;

/**
 * The fields of the client's developer specification for one form, in the workbook's order.
 * Every list is the workbook's own; a category list only shows the categories of the chosen
 * type, and changing the type clears a category that no longer belongs to it. People, records
 * and locations are chosen from the project's live registers (SpecDirectoryProvider).
 */
export function SpecFields({
  form,
  values: rawValues,
  onChange,
  text,
  language,
  heading,
  only,
  skip,
  disabled,
  locked,
  slots,
  signoff,
  dateInAutoBar = false,
  grid,
}: {
  form: SpecFormKey;
  values: SpecValues;
  onChange: (next: SpecValues) => void;
  text: Text;
  language: "en" | "nl";
  heading?: string;
  /** Render only these keys (for a form that places some fields elsewhere). */
  only?: readonly string[];
  skip?: readonly string[];
  disabled?: boolean;
  /** These keys are shown but cannot be changed. */
  locked?: readonly string[];
  /**
   * The whole form in the order of its workbook sheet: every field of the sheet, with the
   * screen's own controls (title, description, location, photos …) in their rows.
   */
  slots?: Partial<Record<string, ReactNode>>;
  /** The signature cards: they stand in the last card, "Sign-off / review workflow", under its workflow line (mockups 01-15). */
  signoff?: ReactNode;
  /** The form's own date stands in the auto bar (`AutoBarDate`), so the sheet does not repeat it. */
  dateInAutoBar?: boolean;
  /**
   * The fields as cells of a numbered card (mockups v6) on a screen that builds its own cards: the keys in this order,
   * each with its width out of 12. A field that is hidden by its condition takes no cell.
   */
  grid?: ReadonlyArray<readonly [string, number]>;
}) {
  const idBase = useId();
  const directory = useSpecDirectory();
  const values = withInitial(form, rawValues);
  const fields = specForms[form].filter((field) => !field.autoBarOnly && (!only || only.includes(field.key)) && !skip?.includes(field.key) && isVisible(field, values)
    && (!field.sensitive || directory.canSeeSensitive || !values.__stored));
  const currentUser = directory.currentUser;
  const autoUserKey = specForms[form].find((field) => field.defaultsToCurrentUser && !values[field.key] && !skip?.includes(field.key))?.key;
  useEffect(() => {
    if (!autoUserKey || !currentUser || disabled) return;
    onChange({ ...setSpecValue(form, values, autoUserKey, currentUser.name), [refKey(autoUserKey)]: `user:${currentUser.id}` });
    // Only when the field is still empty; the user can change it afterwards. The values are watched too: a form that
    // clears itself while it opens would otherwise keep the field empty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoUserKey, currentUser?.id, rawValues]);
  // "Date default" rows start with today or now; the user may correct them.
  const nowKeys = fields.filter((field) => field.defaultsToNow && !values[field.key]).map((field) => field.key).join(",");
  useEffect(() => {
    if (!nowKeys || disabled) return;
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, "0");
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    let next = values;
    for (const key of nowKeys.split(",")) {
      const field = specForms[form].find((item) => item.key === key);
      next = setSpecValue(form, next, key, field?.kind === "datetime" ? `${date}T${pad(now.getHours())}:${pad(now.getMinutes())}` : field?.kind === "time" ? `${pad(now.getHours())}:${pad(now.getMinutes())}` : date);
    }
    onChange(next);
    // Only for fields that are still empty.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowKeys, rawValues]);
  const layout = slots ? sheetLayouts[form] : undefined;
  if (!fields.length && !layout) return null;
  const set = (key: string, value: SpecValue) => onChange(setSpecValue(form, values, key, value, directory.findingDeadlines));
  const setMany = (patch: Record<string, SpecValue>) => {
    let next = values;
    for (const [key, value] of Object.entries(patch)) next = setSpecValue(form, next, key, value, directory.findingDeadlines);
    onChange(next);
  };
  const wide = (field: SpecField) => ["textarea", "multi", "completion", "rows", "people", "record"].includes(field.kind);
  const short = fields.filter((field) => !wide(field));
  const long = fields.filter(wide);
  const render = (field: SpecField) => {
    const warning = field.warn?.(values) ?? null;
    return warning ? (
      <div className="spec-field-with-warning" key={field.key}>
        <SpecInput id={`${idBase}-${field.key}`} form={form} field={field} values={values} set={set} setMany={setMany} text={text} language={language} disabled={disabled || locked?.includes(field.key)} directory={directory} />
        <p className="field-warning" role="status">{warning[language]}</p>
      </div>
    ) : (
      <SpecInput key={field.key} id={`${idBase}-${field.key}`} form={form} field={field} values={values} set={set} setMany={setMany} text={text} language={language} disabled={disabled || locked?.includes(field.key)} directory={directory} />
    );
  };
  if (grid) {
    const cells = grid.map(([key, span]) => [fields.find((field) => field.key === key), span] as const).filter((cell): cell is readonly [SpecField, number] => Boolean(cell[0]));
    if (!cells.length) return null;
    return (
      <div className="sheet-card-grid" data-spec-form={form}>
        {cells.map(([field, span]) => <div className="sheet-cell" style={{ "--span": span } as React.CSSProperties} data-sheet-cell={field.key} key={field.key}>{render(field)}</div>)}
      </div>
    );
  }
  if (layout && slots) {
    // One row per line of the sheet, in the sheet's order. The rows are grouped into the numbered cards of the mockups
    // (v6): a card has a number, a title and a hint; its rows sit in a 12-column grid. The title stands above the cards.
    const longKinds = ["textarea", "multi", "completion", "rows", "people", "record", "tiles", "choices"];
    const spanOf = (item: SheetItem): number => {
      const name = sheetItemName(item);
      if (isSheetSlot(item)) return sheetSpan(form, name, 12);
      if (isSheetRow(item)) return sheetSpan(form, name, 12);
      const field = fields.find((candidate) => candidate.key === item);
      return sheetSpan(form, name, field && !longKinds.includes(field.kind) && field.kind !== "select" && field.kind !== "dependent" ? 6 : field ? 6 : 12);
    };
    type Cell = { key: string; span: number; node: ReactNode };
    // A form whose Location card is one block (no separate drawing slot): its exact location stands inside that block.
    const layoutNames = layout.map(sheetItemName);
    const detailField = layoutNames.includes("location") && !layoutNames.includes("drawing_location")
      ? fields.find((field) => field.key === "exact_location") : undefined;
    const locationDetail = detailField ? render(detailField) : null;
    const blocks: Array<{ index: number; section: SheetSection | null; cells: Cell[] }> = [];
    let titleCell: ReactNode = null;
    layout.forEach((item) => {
      const sectionIndex = (sheetSections[form] ?? []).findIndex((candidate) => candidate.from === sheetItemName(item));
      const section = sectionIndex >= 0 ? sheetSections[form]![sectionIndex] : null;
      const body = ((): React.ReactNode => {
      if (isSheetRow(item)) {
        // One sheet row, several controls: they stand together under the sheet's label. A
        // row without its own label is headed by its first control's label (the sheet's);
        // that control then does not repeat it (it keeps it as its accessible name).
        // The form's own date may stand in the auto bar instead (dateInAutoBar): the row then starts with its next control.
        const rowItems = item.items.filter((part) => !(dateInAutoBar && part === autoBarDateKey[form]));
        const first = typeof rowItems[0] === "string" ? specForms[form].find((candidate) => candidate.key === rowItems[0]) : undefined;
        const rowLabel = item.label ?? first?.label;
        const parts = rowItems.map((part) => {
          if (typeof part === "string") {
            const field = fields.find((candidate) => candidate.key === part);
            if (!field) return null;
            return !item.label && field === first ? <div className="sheet-row-main" key={`main-${field.key}`}>{render(field)}</div> : render(field);
          }
          const node = slots[part.slot];
          if (node === undefined || node === null || node === false) return null;
          return <div className="sheet-row-part" data-sheet-slot={part.slot} key={`slot-${part.slot}`}>{node}</div>;
        }).filter(Boolean);
        if (!parts.length) return null;
        return (
          <div className="form-field sheet-row" data-sheet-row={item.row} key={`row-${item.row}`}>
            {rowLabel ? <span className="sheet-slot-label">{rowLabel[language]} {item.required || (first && fields.includes(first) && isRequired(first, values)) ? <em className="record-section-required">*</em> : null}{first?.defaultTag ? <> <span className="form-auto-tag">{text("Default", "Standaard")}</span></> : null}</span> : null}
            {parts}
          </div>
        );
      }
      if (isSheetSlot(item)) {
        const node = slots[item.slot];
        if (node === undefined || node === null || node === false) return null;
        return (
          <div className="form-field sheet-slot" data-sheet-slot={item.slot} key={`slot-${item.slot}`}>
            {/* Mockups: a slot that opens a card of the same name (Location) is not labelled twice. */}
            {(section && section.title[language] === item.label[language]) || (item.slot === "location" && detailField) ? null : (
              <span className="sheet-slot-label">{item.label[language]} {item.required ? <em className="record-section-required">*</em> : null}</span>
            )}
            {item.hint ? <p className="form-helper">{item.hint[language]}</p> : null}
            {node}
          </div>
        );
      }
      const field = fields.find((candidate) => candidate.key === item);
      if (field && dateInAutoBar && autoBarDateKey[form] === field.key) return null;
      if (field && field === detailField) return null;
      return field ? render(field) : null;
      })();
      if (section || !blocks.length) blocks.push({ index: sectionIndex, section, cells: [] });
      if (body === null || body === undefined || body === false) return;
      if (sheetItemName(item) === "title") { titleCell = body; return; }
      blocks[blocks.length - 1].cells.push({ key: sheetItemName(item), span: spanOf(item), node: body });
    });
    const drawingSink = fields.some((field) => field.key === "drawing_reference")
      ? (reference: string, revisionRef: string) => { if (!String(values.drawing_reference ?? "").trim()) setMany({ drawing_reference: reference, drawing_reference_ref: revisionRef }); }
      : null;
    // G03: a pin on a drawing with a grid fills the exact location while it is empty or still the previous suggestion.
    const gridKey = fields.some((field) => field.key === "exact_location") ? "exact_location" : fields.some((field) => field.key === "location_detail") ? "location_detail" : "";
    const gridSink = gridKey
      ? (fill: string, previous: string) => { const current = String(values[gridKey] ?? "").trim(); if (!current || current === previous) setMany({ [gridKey]: fill.slice(0, 120) }); }
      : null;
    return (
      <LocationGridSinkContext.Provider value={gridSink}>
      <LocationDrawingSinkContext.Provider value={drawingSink}>
      <LocationDetailContext.Provider value={locationDetail}>
      <section className="record-section spec-section sheet-form" aria-label={heading ?? text("Form", "Formulier")} data-spec-form={form} data-sheet-form={form}>
        {heading ? <h3>{heading}</h3> : null}
        {titleCell ? <div className="sheet-title-row" data-sheet-title>{titleCell}</div> : null}
        {blocks.filter((block, index) => block.cells.length || (signoff && index === blocks.length - 1 && block.section)).map((block, position, shown) => {
          const workflow = position === shown.length - 1 ? sheetWorkflow[form] : undefined;
          const heading3 = block.section ? (
            <h3 className="sheet-section-title" data-sheet-section={block.index + 1}>
              <span className="sheet-section-number" aria-hidden="true">{block.index + 1}</span>
              <span className="sheet-section-name">{block.section.title[language]}</span>
              {workflow ? <span className="sheet-section-hint">{workflow.code} · {text("Workflow status", "Workflowstatus")}: <strong>{text("Draft", "Concept")}</strong> · AUTO</span> : block.section.hint ? <span className="sheet-section-hint">{block.section.hint[language]}</span> : null}
            </h3>
          ) : null;
          return (
            <section className="sheet-card" key={`card-${block.section?.from ?? position}`}>
              {heading3}
              {workflow ? (
                <p className="sheet-workflow">
                  {workflow.steps.map((step, index) => (
                    <span key={`${step.role}-${index}`}>
                      <span className={`sheet-role sheet-role--${step.role === "Supervision" ? "supervision" : "other"}`}>{step.role === "Supervision" ? text("Supervision", "Supervisie") : step.role === "Contractor" ? text("Contractor", "Aannemer") : step.role === "Project Manager" ? text("Project Manager", "Projectmanager") : step.role === "Supplier" ? text("Supplier / driver", "Leverancier / chauffeur") : text("Client", "Opdrachtgever")}</span> {language === "nl" ? step.nl : step.en}{index < workflow.steps.length - 1 ? <span aria-hidden="true"> →</span> : null}
                    </span>
                  ))}
                </p>
              ) : null}
              <div className="sheet-card-grid">
                {block.cells.map((cell) => <div className="sheet-cell" style={{ "--span": cell.span } as React.CSSProperties} data-sheet-cell={cell.key} key={cell.key}>{cell.node}</div>)}
              </div>
              {signoff && position === shown.length - 1 ? <div className="sheet-signoff">{signoff}</div> : null}
            </section>
          );
        })}
      </section>
      </LocationDetailContext.Provider>
      </LocationDrawingSinkContext.Provider>
      </LocationGridSinkContext.Provider>
    );
  }
  return (
    <section className="record-section spec-section" aria-label={heading ?? text("Specification details", "Specificatiegegevens")} data-spec-form={form}>
      {heading ? <h3>{heading}</h3> : null}
      {short.length ? <div className="form-grid form-grid-2">{short.map(render)}</div> : null}
      {long.map(render)}
    </section>
  );
}

function SpecInput({ id, form, field, values, set, setMany, text, language, disabled, directory }: {
  id: string;
  form: SpecFormKey;
  field: SpecField;
  values: SpecValues;
  set: (key: string, value: SpecValue) => void;
  setMany: (patch: Record<string, SpecValue>) => void;
  text: Text;
  language: "en" | "nl";
  disabled?: boolean;
  directory: SpecDirectoryValue;
}) {
  const required = isRequired(field, values);
  const label = field.label[language];
  const raw = values[field.key];
  const single = typeof raw === "string" ? raw : "";
  const many = Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : single ? [single] : [];
  const options = fieldOptions(field, values, directory.config);
  const chosen = options.find((option) => option.value === single);
  const guide = field.kind === "activity" ? activityGuide(String(values.discipline ?? ""), single) : undefined;
  const hint = field.hint?.[language];
  const show = directory.translate;
  const canDecide = directory.canDecide(form);
  const other = needsOtherExplanation(field, values) ? (
    <label className="form-field spec-other" htmlFor={`${id}-other`}>
      <span>{text(`${label} · explain Other`, `${label} · licht Overig toe`)} <em className="record-section-required">*</em></span>
      <input id={`${id}-other`} value={String(values[otherKey(field)] ?? "")} maxLength={240} disabled={disabled} required onChange={(event) => set(otherKey(field), event.target.value)} />
    </label>
  ) : null;
  const caption = (
    <span>
      {label} {required ? <em className="record-section-required">*</em> : null}
      {field.defaultTag ? <> <span className="form-auto-tag">{text("Default", "Standaard")}</span></> : null}
    </span>
  );

  // Materials Delivery row 5 (mockup 08): what a linked purchase order filled follows the order, read-only.
  // Issue row 11: a discipline the category fixes is shown the same way.
  const lockedByLink = Boolean(field.lockedBy && String(values[field.lockedBy] ?? ""));
  const followed = field.followsLink
    ? directory.records.find((record) => `${record.kind}:${record.id}` === String(values[refKey(field.followsLink!)] ?? ""))?.linkSpec?.[field.key]
    : undefined;
  if (lockedByLink || followed || field.lockedWhen?.test(values)) {
    const lockedValue = many.map((item) => show(item)).join(", ");
    const source = lockedByLink ? text("From the purchase order", "Uit de inkooporder")
      : followed ? text("From the linked record", "Uit de gekoppelde registratie")
      : text(field.lockedWhen!.source.en, field.lockedWhen!.source.nl);
    return (
      <div className="form-field spec-field spec-readonly spec-locked" data-spec-readonly={field.key} data-spec-field={field.key}>
        <span>{label} {required ? <em className="record-section-required">*</em> : null} <span className="form-auto-tag">{text("Auto", "Auto")}</span></span>
        <strong>{lockedValue || "—"} <Lock size={14} aria-label={lockedByLink ? text("Follows the purchase order", "Volgt de inkooporder") : source} /></strong>
        <p className="form-helper">{source}</p>
      </div>
    );
  }

  // The workbook Status and the decisions the database records are shown, never typed.
  if (field.derived || field.auto) {
    const shown = field.derived ? show(single || (typeof field.initial === "string" ? field.initial : "") || "Open") : single;
    return (
      <div className="form-field spec-field spec-readonly" data-spec-readonly={field.key}>
        <span>{label}</span>
        <strong>{shown || "—"}</strong>
        {hint ? <p className="form-helper">{hint}</p> : field.auto ? <p className="form-helper">{text("Recorded automatically with the reviewer's decision.", "Automatisch vastgelegd bij het besluit van de beoordelaar.")}</p> : null}
      </div>
    );
  }

  if (field.kind === "multi" || field.kind === "completion") {
    return (
      <fieldset className="form-field spec-choices" disabled={disabled} data-spec-field={field.key}>
        <legend>{caption}</legend>
        {hint ? <p className="form-helper">{hint}</p> : null}
        <div className="choice-tiles choice-tiles--chips" role="group" aria-label={label}>
          {options.map((option) => {
            const checked = many.includes(option.value);
            return (
              <label key={option.value} className={`choice-tile choice-tile-multi${checked ? " is-chosen" : ""}`}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => set(field.key, event.target.checked ? [...many, option.value] : many.filter((item) => item !== option.value))}
                />
                {checked ? <Check className="choice-tile-tick" size={14} aria-hidden="true" /> : null}
                <ChoiceIcon fieldKey={field.key} value={option.value} choices={options.map((item) => item.value)} />
                <span>{show(option.value)}</span>
              </label>
            );
          })}
        </div>
        {other}
      </fieldset>
    );
  }

  if (field.kind === "toggle") {
    return (
      <label className="form-field spec-field spec-toggle" data-spec-field={field.key}>
        <span className="spec-choice">
          <input type="checkbox" checked={single === "yes"} disabled={disabled} onChange={(event) => set(field.key, event.target.checked ? "yes" : "")} />
          <span>{label}</span>
        </span>
        {hint ? <p className="form-helper">{hint}</p> : null}
      </label>
    );
  }

  if (field.kind === "rows") {
    return <SpecRows id={id} field={field} values={values} set={set} text={text} language={language} disabled={disabled} directory={directory} />;
  }

  if (field.kind === "people") {
    return (
      <PeoplePicker id={id} field={field} label={caption} hint={hint} names={many} refs={(values[refsKey(field)] as string[] | undefined) ?? []}
        onChange={(names, refs) => setMany({ [field.key]: names, [refsKey(field)]: refs })} text={text} disabled={disabled} directory={directory} />
    );
  }

  if (field.kind === "person") {
    return (
      <div className="form-field spec-field" data-spec-field={field.key}>
        <label htmlFor={id}>{caption}</label>
        <PersonSelect id={id} field={field} name={single} reference={String(values[refKey(field)] ?? "")} required={required} disabled={disabled}
          onChange={(name, reference) => setMany({ [field.key]: name, [refKey(field)]: reference })} text={text} directory={directory} />
        {hint ? <p className="form-helper">{hint}</p> : null}
      </div>
    );
  }

  if (field.kind === "document") {
    return (
      <DocumentRevisionPicker id={id} field={field} label={caption} hint={hint} reference={single} revisionRef={String(values[refKey(field)] ?? "")}
        onChange={(reference, revisionRef) => setMany({ [field.key]: reference, [refKey(field)]: revisionRef })} text={text} disabled={disabled} directory={directory} />
    );
  }

  if (field.kind === "record") {
    return (
      <RecordPicker id={id} field={field} label={caption} hint={hint} number={single} reference={String(values[refKey(field)] ?? "")} activity={form === "works_completed" ? String(values.activity ?? "") : undefined}
        onChange={(number, reference) => {
          // Link first, then fill: the record that is linked gives its discipline, activity and location.
          const source = number && linkFirstFields.includes(field.key) ? directory.records.find((record) => `${record.kind}:${record.id}` === reference) : undefined;
          const follow = specForms[form].filter((item) => item.followsLink === field.key).map((item) => item.key);
          // Issue row 13 (v5.0): the responsible company of the related record is the default.
          const company = form === "issue" && source?.partyId && !String(values.responsible_party ?? "") ? directory.parties.find((party) => party.id === source.partyId) : undefined;
          // NCR rows 10-11 (mockup 12): the related inspection gives the requirement reference and "Detected during".
          const fromInspection = form === "ncr" && field.key === "related_inspection" && source?.linkSpec ? {
            ...(source.linkSpec.drawing_reference && !String(values.requirement_reference ?? "").trim()
              ? { requirement_reference: source.linkSpec.drawing_reference, requirement_reference_ref: source.linkSpec.drawing_reference_ref ?? "" } : {}),
            ...(source.linkSpec.inspection_type && !String(values.detected_during ?? "").trim() && fieldOptions(specForms.ncr.find((item) => item.key === "detected_during")!, values, directory.config).some((option) => option.value === source.linkSpec!.inspection_type)
              ? { detected_during: source.linkSpec.inspection_type } : {}),
          } : {};
          setMany({
            [field.key]: number, [refKey(field)]: reference,
            ...(source ? linkPrefillPatch(source, specForms[form].map((item) => item.key), values, follow) : {}),
            ...fromInspection,
            ...(company ? { responsible_party: company.name, responsible_party_ref: `party:${company.id}` } : {}),
          });
        }} text={text} disabled={disabled} directory={directory} />
    );
  }

  // A short list is shown as pictured tiles, so each choice is told apart at a glance (client, 20-11-2026).
  const asChips = chipFields.includes(field.key) && (field.kind === "select" || field.kind === "dependent");
  const shortList = (asChips || (!field.dropdown && options.length <= maxTiles)) && (field.kind === "select" || field.kind === "dependent" || field.kind === "rating") && options.length > 0
    && (field.kind !== "rating" || !matrixRating(values, directory.config));
  if (shortList) {
    const choices = options.map((option) => option.value);
    const decisionNote = field.decision && !canDecide
      ? text("Only a reviewer can choose the decision values; the database records who and when.", "Alleen een beoordelaar kiest de besluitwaarden; de database legt vast wie en wanneer.")
      : "";
    return (
      <fieldset className="form-field spec-field spec-tiles" disabled={disabled} data-spec-field={field.key} id={id}>
        <legend>{caption}</legend>
        {hint ? <p className="form-helper">{hint}</p> : null}
        <div className={`choice-tiles ${!asChips && (options.length <= 5 || segmentedFields.includes(field.key)) ? "choice-tiles--segmented" : "choice-tiles--chips"}`} role="radiogroup" aria-label={label} aria-required={required || undefined}>
          {/* A value stored before the list changed (Change Order "Hours") stays shown and chosen. */}
          {(single && !options.some((option) => option.value === single) ? [...options, { value: single, description: "" }] : options).map((option) => {
            const allowed = canChooseDecision(field, option.value, canDecide) || option.value === single;
            return (
              <label key={option.value} className={`choice-tile${option.value === single ? " is-chosen" : ""}`} title={allowed ? undefined : text("Reviewer only", "Alleen beoordelaar")}>
                <input type="radio" name={id} value={option.value} checked={option.value === single} required={required} disabled={!allowed}
                  onChange={() => set(field.key, option.value)}
                  // A second tap on the chosen tile clears an optional choice.
                  onClick={() => { if (!required && option.value === single) set(field.key, ""); }} />
                <ChoiceIcon fieldKey={field.key} value={option.value} choices={choices} />
                <span>{show(option.value)}</span>
              </label>
            );
          })}
        </div>
        {chosen?.description ? <p className="form-helper">{chosen.description}</p> : null}
        {decisionNote ? <p className="form-helper">{decisionNote}</p> : null}
        {isOtherOption(single) ? other : null}
      </fieldset>
    );
  }

  let control;
  if (field.kind === "rating") {
    const computed = matrixRating(values, directory.config);
    if (computed) {
      return (
        <div className="form-field spec-field spec-readonly spec-locked spec-rating" data-spec-readonly={field.key} data-spec-field={field.key}>
          <span>{label} <span className="form-auto-tag">{text("Auto", "Auto")}</span></span>
          <strong><span className={`spec-rating-value spec-rating-value--${computed.toLowerCase()}`}>{show(computed)}{riskScore(values) && !directory.config?.risk_matrix?.enabled ? ` · ${riskScore(values)}` : ""}</span></strong>
          <p className="form-helper">{text("Likelihood × severity matrix", "Matrix kans × ernst")}</p>
        </div>
      );
    }
    control = (
      <select id={id} value={single} required={required} disabled={disabled} onChange={(event) => set(field.key, event.target.value)}>
        <option value="">{text("Choose…", "Kies…")}</option>
        {options.map((option) => <option key={option.value} value={option.value}>{show(option.value)}</option>)}
      </select>
    );
  } else if (field.kind === "location") {
    control = (
      <select id={id} value={String(values[refKey(field)] ?? "")} required={required} disabled={disabled} onChange={(event) => {
        const location = directory.locations.find((item) => item.id === event.target.value);
        setMany({ [field.key]: location?.label ?? "", [refKey(field)]: location?.id ?? "" });
      }}>
        <option value="">{single && !values[refKey(field)] ? single : text("Choose a location…", "Kies een locatie…")}</option>
        {directory.locations.map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}
      </select>
    );
  } else if (field.kind === "select" || field.kind === "dependent" || field.kind === "activity") {
    const parentField = field.parent && !String(values[field.parent] ?? "") ? specForms[form].find((item) => item.key === field.parent) : undefined;
    control = (
      <select id={id} value={single} required={required} disabled={disabled || Boolean(parentField && !options.length)} onChange={(event) => set(field.key, event.target.value)}>
        <option value="">{parentField && !options.length ? text(`Filtered by ${lowerWords(parentField.label.en)}`, `Gefilterd op ${lowerWords(parentField.label.nl)}`) : text("Choose…", "Kies…")}</option>
        {options.map((option) => {
          const allowed = canChooseDecision(field, option.value, canDecide) || option.value === single;
          return <option key={option.value} value={option.value} disabled={!allowed}>{show(option.value)}{allowed ? "" : text(" · reviewer only", " · alleen beoordelaar")}</option>;
        })}
        {single && !options.some((option) => option.value === single) ? <option value={single}>{show(single)}</option> : null}
      </select>
    );
  } else if (field.kind === "number" && field.slider) {
    // Mockup 02: a slider with the value beside it. An untouched slider stores nothing: the value reads "—" until moved.
    control = (
      <span className="spec-slider">
        <input id={id} type="range" min={field.min ?? 0} max={field.max ?? 100} step={5} value={single === "" ? String(field.min ?? 0) : single} disabled={disabled} onChange={(event) => set(field.key, event.target.value)} />
        <output htmlFor={id}>{single === "" ? "—" : `${single}%`}</output>
      </span>
    );
  } else if (field.kind === "textarea") {
    control = <textarea id={id} value={single} required={required} disabled={disabled} rows={3} maxLength={4000} onChange={(event) => set(field.key, event.target.value)} />;
  } else {
    const type = field.kind === "datetime" ? "datetime-local" : field.kind === "text" ? "text" : field.kind;
    control = (
      <input
        id={id}
        type={type}
        inputMode={field.kind === "number" ? "decimal" : undefined}
        step={field.kind === "number" ? "any" : undefined}
        min={field.min}
        max={field.max ?? (isEventDateField(field) ? (field.kind === "date" ? projectNowLocal().slice(0, 10) : projectNowLocal()) : undefined)}
        value={single}
        required={required}
        disabled={disabled}
        maxLength={field.kind === "text" ? field.maxLength ?? validationLimits.shortText : undefined}
        onChange={(event) => set(field.key, event.target.value)}
      />
    );
    if (field.unit) control = <span className="spec-unit-input">{control}<span className="spec-unit">{text(field.unit.en, field.unit.nl)}</span></span>;
  }

  const decisionNote = field.decision && !canDecide
    ? text("Only a reviewer can choose the decision values; the database records who and when.", "Alleen een beoordelaar kiest de besluitwaarden; de database legt vast wie en wanneer.")
    : "";
  return (
    <div className={`form-field spec-field${field.kind === "textarea" ? " spec-field-long" : ""}`} data-spec-field={field.key}>
      <label htmlFor={id}>{caption}</label>
      {control}
      {chosen?.description ? <p className="form-helper">{chosen.description}</p> : null}
      {guide?.description && guide.description !== chosen?.description ? <p className="form-helper">{guide.description}</p> : null}
      {hint && !chosen?.description ? <p className="form-helper">{hint}</p> : null}
      {decisionNote ? <p className="form-helper">{decisionNote}</p> : null}
      {isOtherOption(single) ? other : null}
    </div>
  );
}

type PersonChoice = { value: string; name: string; group: "people" | "companies" | "list" | "fixed" };

function personChoices(field: SpecField | SpecColumn, directory: SpecDirectoryValue): PersonChoice[] {
  const scope = "people" in field && field.people ? field.people : { users: true, partyTypes: undefined as string[] | undefined, listKey: undefined };
  const choices: PersonChoice[] = [];
  if (scope.users !== false) {
    for (const person of directory.people) choices.push({ value: `user:${person.id}`, name: person.name, group: "people" });
  }
  for (const party of directory.parties) {
    if (scope.partyTypes && !scope.partyTypes.includes(party.type)) continue;
    choices.push({ value: `party:${party.id}`, name: party.name, group: "companies" });
  }
  if ("people" in field) for (const item of field.people?.extra ?? []) choices.push({ value: `fixed:${item}`, name: item, group: "fixed" });
  if ("people" in field && field.people?.listKey) {
    for (const item of directory.config?.lists?.[field.people.listKey]?.added ?? []) {
      if (!(directory.config?.lists?.[field.people.listKey]?.retired ?? []).includes(item)) choices.push({ value: `list:${item}`, name: item, group: "list" });
    }
  }
  return choices;
}

/**
 * One person or company from the project's registers. "Other / not in the list" keeps a short
 * typed name; an older record whose name is not in the register shows it the same way.
 */
function PersonSelect({ id, field, name, reference, required, disabled, onChange, text, directory, compact }: {
  id: string;
  field: SpecField | SpecColumn;
  name: string;
  reference: string;
  required?: boolean;
  disabled?: boolean;
  onChange: (name: string, reference: string) => void;
  text: Text;
  directory: SpecDirectoryValue;
  compact?: boolean;
}) {
  const choices = useMemo(() => personChoices(field, directory), [field, directory]);
  const known = choices.find((choice) => choice.value === reference) ?? (!reference ? choices.find((choice) => choice.name === name) : undefined);
  const [typing, setTyping] = useState(false);
  const isOther = typing || reference === "other" || Boolean(name && !known);
  const selectValue = known ? known.value : isOther ? "other" : "";
  const groups: Array<[PersonChoice["group"], string]> = [["people", text("People on this project", "Mensen op dit project")], ["companies", text("Companies", "Bedrijven")], ["list", text("Project list", "Projectlijst")], ["fixed", text("No single company", "Geen enkel bedrijf")]];
  const closed = "people" in field && Boolean(field.people?.closed);
  return (
    <div className={`spec-person${compact ? " spec-person--compact" : ""}`}>
      <select id={id} value={selectValue} required={required && !isOther} disabled={disabled} onChange={(event) => {
        const value = event.target.value;
        if (value === "other") { setTyping(true); onChange(known ? "" : name, "other"); return; }
        setTyping(false);
        const choice = choices.find((item) => item.value === value);
        onChange(choice?.name ?? "", choice?.value ?? "");
      }}>
        <option value="">{text("Choose…", "Kies…")}</option>
        {groups.map(([group, caption]) => {
          const items = choices.filter((choice) => choice.group === group);
          return items.length ? <optgroup key={group} label={caption}>{items.map((choice) => <option key={choice.value} value={choice.value}>{choice.name}</option>)}</optgroup> : null;
        })}
        {closed ? null : <option value="other">{text("Other / not in the list", "Anders / niet in de lijst")}</option>}
      </select>
      {isOther && closed ? (
        <p className="form-helper">{text(`Recorded earlier: ${name}. Choose the company from the register.`, `Eerder vastgelegd: ${name}. Kies het bedrijf uit het register.`)}</p>
      ) : isOther ? (
        <input aria-label={text("Name", "Naam")} value={name} maxLength={120} required={required} disabled={disabled} placeholder={text("Name", "Naam")} className="spec-other-name" onChange={(event) => onChange(event.target.value, "other")} />
      ) : null}
    </div>
  );
}

function PeoplePicker({ id, field, label, hint, names, refs, onChange, text, disabled, directory }: {
  id: string;
  field: SpecField;
  label: React.ReactNode;
  hint?: string;
  names: string[];
  refs: string[];
  onChange: (names: string[], refs: string[]) => void;
  text: Text;
  disabled?: boolean;
  directory: SpecDirectoryValue;
}) {
  const choices = useMemo(() => personChoices(field, directory), [field, directory]);
  const [typed, setTyped] = useState("");
  const add = (name: string, reference: string) => {
    if (!name.trim() || names.includes(name.trim())) return;
    onChange([...names, name.trim()], [...names.map((_, index) => refs[index] ?? "other"), reference]);
  };
  const remove = (index: number) => onChange(names.filter((_, item) => item !== index), names.map((_, item) => refs[item] ?? "other").filter((_, item) => item !== index));
  return (
    <fieldset className="form-field spec-people" disabled={disabled} data-spec-field={field.key}>
      <legend>{label}</legend>
      {names.length ? (
        <ul className="spec-chips" aria-label={field.label.en}>
          {names.map((name, index) => (
            <li key={`${name}-${index}`}><span>{name}</span><button type="button" className="spec-chip-remove" aria-label={text(`Remove ${name}`, `${name} verwijderen`)} onClick={() => remove(index)}><X size={14} aria-hidden="true" /></button></li>
          ))}
        </ul>
      ) : null}
      <div className="spec-people-add">
        <select id={id} value="" aria-label={text("Add from the register", "Toevoegen uit het register")} onChange={(event) => {
          const choice = choices.find((item) => item.value === event.target.value);
          if (choice) add(choice.name, choice.value);
        }}>
          <option value="">{text("Add from the register…", "Toevoegen uit het register…")}</option>
          {choices.filter((choice) => !names.includes(choice.name)).map((choice) => <option key={choice.value} value={choice.value}>{choice.name}</option>)}
        </select>
        <input value={typed} maxLength={120} aria-label={text("Other / not in the list", "Anders / niet in de lijst")} placeholder={text("Other / not in the list", "Anders / niet in de lijst")} className="spec-people-other" onChange={(event) => setTyped(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(typed, "other"); setTyped(""); } }} />
        <button type="button" className="ui-button ui-button--secondary ui-button--sm" disabled={!typed.trim()} onClick={() => { add(typed, "other"); setTyped(""); }}><Plus size={14} aria-hidden="true" /> {text("Add", "Toevoegen")}</button>
      </div>
      {hint ? <p className="form-helper">{hint}</p> : null}
    </fieldset>
  );
}

/**
 * A searchable selector over the project's own records. It stores the record's number in the
 * field and its id beside it; the link can be left empty and added later.
 */
function RecordPicker({ id, field, label, hint, number, reference, activity, onChange, text, disabled, directory }: {
  id: string;
  field: SpecField;
  label: React.ReactNode;
  hint?: string;
  number: string;
  reference: string;
  /** Works Completed: the activity entered so far, so the records for it come first. */
  activity?: string;
  onChange: (number: string, reference: string) => void;
  text: Text;
  disabled?: boolean;
  directory: SpecDirectoryValue;
}) {
  const [query, setQuery] = useState("");
  // A typed reference (field.freeText): a number without a register link, or the user chose to type one.
  const [typing, setTyping] = useState(false);
  const candidates = useMemo(() => {
    const bare = query.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const words = query.trim().toLowerCase();
    const listed = directory.records.filter((record) => record.code && recordMatchesKinds(record, field.recordKinds));
    // Row 3.1: only work that is not completed yet, the same activity first.
    return (field.key === "based_on" ? candidatesNotYetCompleted(listed, { activity, keep: reference }) : listed)
      .filter((record) => !words || record.code.toUpperCase().replace(/[^A-Z0-9]/g, "").includes(bare) || record.title.toLowerCase().includes(words))
      .slice(0, 60);
  }, [directory.records, field.key, field.recordKinds, query, activity, reference]);
  const linked = directory.records.find((record) => `${record.kind}:${record.id}` === reference);
  const typed = Boolean(field.freeText) && (typing || (Boolean(number) && !reference));
  if (typed) {
    return (
      <div className="form-field spec-field spec-record" data-spec-field={field.key}>
        <label htmlFor={id}>{label}</label>
        <input id={id} value={number} maxLength={120} disabled={disabled} placeholder={text("Reference not in the register", "Referentie die niet in het register staat")} onChange={(event) => onChange(event.target.value, "")} />
        <button type="button" className="ui-button ui-button--quiet ui-button--md" disabled={disabled} onClick={() => { setTyping(false); onChange("", ""); }}><BookOpenCheck size={15} aria-hidden="true" /> {text("Choose from the register", "Kies uit het register")}</button>
        {hint ? <p className="form-helper">{hint}</p> : null}
      </div>
    );
  }
  return (
    <div className="form-field spec-field spec-record" data-spec-field={field.key}>
      <label htmlFor={id}>{label}</label>
      {number ? (
        <div className="spec-chips">
          <span className="spec-record-chip">
            <strong>{number}</strong>{linked?.title ? <span> · {linked.title}</span> : null}
            <button type="button" className="spec-chip-remove" disabled={disabled} aria-label={text(`Remove the link to ${number}`, `Koppeling met ${number} verwijderen`)} onClick={() => onChange("", "")}><X size={14} aria-hidden="true" /></button>
          </span>
        </div>
      ) : (
        <div className="spec-record-search">
          <input type="search" value={query} disabled={disabled} aria-label={text("Search by number or title", "Zoek op nummer of titel")} placeholder={text("Search by number or title", "Zoek op nummer of titel")} onChange={(event) => setQuery(event.target.value)} />
          <select id={id} value="" disabled={disabled} onChange={(event) => {
            if (event.target.value === "__typed") { setTyping(true); return; }
            const record = candidates.find((item) => `${item.kind}:${item.id}` === event.target.value);
            if (record) { onChange(record.code, `${record.kind}:${record.id}`); setQuery(""); }
          }}>
            <option value="">{candidates.length ? text(`Choose (${candidates.length})…`, `Kies (${candidates.length})…`) : text("No matching records", "Geen passende registraties")}</option>
            {candidates.map((record) => <option key={`${record.kind}:${record.id}`} value={`${record.kind}:${record.id}`}>{record.code} · {record.title}</option>)}
            {field.freeText ? <option value="__typed">{text("Not in the register · type the reference", "Niet in het register · typ de referentie")}</option> : null}
          </select>
        </div>
      )}
      {hint ? <p className="form-helper">{hint}</p> : null}
    </div>
  );
}

/**
 * F11: an exact revision of the Project Documents register. The record stores "<number> rev <mark>"
 * and `revision:<id>`; a reference typed by hand (document not in the register) is kept as text.
 */
function DocumentRevisionPicker({ id, field, label, hint, reference, revisionRef, onChange, text, disabled, directory }: {
  id: string;
  field: SpecField;
  label: React.ReactNode;
  hint?: string;
  reference: string;
  revisionRef: string;
  onChange: (reference: string, revisionRef: string) => void;
  text: Text;
  disabled?: boolean;
  directory: SpecDirectoryValue;
}) {
  const [query, setQuery] = useState("");
  const [typing, setTyping] = useState(false);
  // The register may have changed since the form opened (a revision registered or approved meanwhile).
  const refreshDocuments = directory.refreshDocuments;
  useEffect(() => { refreshDocuments?.(); }, [refreshDocuments]);
  const documents = useMemo(() => new Map(directory.documents.map((document) => [document.id, document])), [directory.documents]);
  const candidates = useMemo(() => {
    const words = query.trim().toLowerCase();
    return directory.revisions
      .filter((revision) => !["withdrawn", "superseded"].includes(revision.review_status))
      .map((revision) => ({ revision, document: documents.get(revision.document_id) }))
      .filter(({ document }) => document)
      .filter(({ revision, document }) => !words || `${document!.document_number ?? ""} ${document!.title} rev ${revision.revision}`.toLowerCase().includes(words))
      .sort((a, b) => `${a.document!.document_number ?? a.document!.title}`.localeCompare(`${b.document!.document_number ?? b.document!.title}`) || b.revision.uploaded_at.localeCompare(a.revision.uploaded_at))
      .slice(0, 80);
  }, [directory.revisions, documents, query]);
  const standing = revisionRefId(revisionRef) ? revisionStanding(revisionRefId(revisionRef), directory.documents, directory.revisions) : null;
  return (
    <div className="form-field spec-field spec-record" data-spec-field={field.key}>
      <label htmlFor={id}>{label}</label>
      {reference && !typing ? (
        <div className="spec-chips">
          <span className="spec-record-chip">
            <strong>{reference}</strong>{standing?.document?.title ? <span> · {standing.document.title}</span> : null}
            <button type="button" className="spec-chip-remove" disabled={disabled} aria-label={text(`Remove the reference ${reference}`, `Referentie ${reference} verwijderen`)} onClick={() => onChange("", "")}><X size={14} aria-hidden="true" /></button>
          </span>
          <RevisionStanding standing={standing} text={text} />
        </div>
      ) : typing ? (
        <input id={id} value={reference} maxLength={240} disabled={disabled} aria-label={text("Reference not in the register", "Referentie buiten het register")}
          onChange={(event) => onChange(event.target.value, "")} onBlur={() => setTyping(false)} />
      ) : (
        <div className="spec-record-search">
          <input type="search" value={query} disabled={disabled} aria-label={text("Search documents by number or title", "Zoek documenten op nummer of titel")} placeholder={text("Search by number or title", "Zoek op nummer of titel")} onChange={(event) => setQuery(event.target.value)} />
          <select id={id} value="" disabled={disabled} onChange={(event) => {
            const chosen = candidates.find(({ revision }) => revision.id === event.target.value);
            if (chosen) { onChange(revisionReferenceText(chosen.document, chosen.revision), `revision:${chosen.revision.id}`); setQuery(""); }
          }}>
            <option value="">{candidates.length ? text(`Choose a revision (${candidates.length})…`, `Kies een revisie (${candidates.length})…`) : text("No matching documents", "Geen passende documenten")}</option>
            {candidates.map(({ revision, document }) => (
              <option key={revision.id} value={revision.id}>{revisionReferenceText(document, revision)} · {document!.title} · {text(statusMeta(revision.review_status).en, statusMeta(revision.review_status).nl)}</option>
            ))}
          </select>
          <button type="button" className="ui-button ui-button--quiet ui-button--sm" disabled={disabled} onClick={() => setTyping(true)}><Plus size={15} aria-hidden="true" /> {text("Not in the register", "Niet in het register")}</button>
        </div>
      )}
      {hint ? <p className="form-helper">{hint}</p> : null}
    </div>
  );
}

/** A stale revision reference: the stored reference stays, the newer approved revision is named. */
export function RevisionStanding({ standing, text }: { standing: ReturnType<typeof revisionStanding>; text: Text }) {
  if (!standing?.stale) return null;
  const message = standing.newerApproved
    ? text(`Rev ${standing.newerApproved.revision} is approved; this record refers to rev ${standing.pinned.revision}.`, `Rev ${standing.newerApproved.revision} is goedgekeurd; deze registratie verwijst naar rev ${standing.pinned.revision}.`)
    : text(`Rev ${standing.pinned.revision} is no longer valid (${statusMeta(standing.pinned.review_status).en}).`, `Rev ${standing.pinned.revision} is niet meer geldig (${statusMeta(standing.pinned.review_status).nl}).`);
  return <p className="form-helper spec-revision-stale" role="status" data-revision-stale="true">{message}</p>;
}

/** Repeatable rows: corrective actions with owner and due date, notifications, containment steps. */
/** A follow-up row keeps one identity from first entry through offline replay (F08). */
function newRowId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** One Technical Prompts row: Number with its unit, Dropdown, Multi-select, Short text, Date, Linked record or a calculated value. */
function TechnicalAnswer({ id, prompt, step, value, onChange, text, directory, disabled }: {
  id: string;
  prompt?: TechnicalPrompt;
  step: string;
  value: string;
  onChange: (answer: string) => void;
  text: Text;
  directory: SpecDirectoryValue;
  disabled?: boolean;
}) {
  const required = prompt?.required === "yes";
  const isCalculated = prompt?.control === "calculated";
  const caption = <span>{directory.translate(step)} {required && !isCalculated ? <em className="record-section-required">*</em> : null}{isCalculated ? <> <span className="form-auto-tag">{text("Auto", "Auto")}</span></> : null}</span>;
  const note = prompt?.notes ? <p className="form-helper">{directory.translate(prompt.notes)}</p> : null;
  const field = "activity_answers." + step;
  const wrap = (control: ReactNode) => (
    <div className="form-field spec-technical-answer" data-spec-field={field}>
      <label htmlFor={id}>{caption}</label>
      {control}
      {note}
    </div>
  );
  if (!prompt) {
    // An answer to a point the sheet no longer lists is kept and stays editable.
    return wrap(<input id={id} value={value} maxLength={400} disabled={disabled} onChange={(event) => onChange(event.target.value)} />);
  }
  const subject = prompt.source + " " + (prompt.hint ?? "");
  switch (prompt.control) {
    case "calculated":
      return (
        <div className="form-field spec-field spec-readonly spec-technical-answer" data-spec-field={field}>
          <span>{caption}</span>
          <strong id={id}>{value ? directory.translate(value) + (prompt.unit ? " " + prompt.unit : "") : "—"}</strong>
          <p className="form-helper">{prompt.notes ? directory.translate(prompt.notes) : text("Calculated from the answers above", "Berekend uit de antwoorden hierboven")}</p>
        </div>
      );
    case "number":
    case "whole":
      return wrap(
        <span className="spec-unit-input">
          <input id={id} type="number" inputMode={prompt.control === "whole" ? "numeric" : "decimal"} step={prompt.control === "whole" ? 1 : "any"} value={value} required={required} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
          {prompt.unit ? <span className="spec-unit">{prompt.unit}</span> : null}
        </span>,
      );
    case "select":
      return wrap(
        <select id={id} value={value} required={required} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
          <option value="">{text("Choose…", "Kies…")}</option>
          {(prompt.options ?? []).map((option) => <option key={option} value={option}>{directory.translate(option)}</option>)}
        </select>,
      );
    case "multi": {
      const options = prompt.options ?? [];
      const chosen = value ? value.split("; ") : [];
      return (
        <fieldset className="form-field spec-choices spec-technical-answer" disabled={disabled} data-spec-field={field}>
          <legend>{caption}</legend>
          <div className="choice-tiles choice-tiles--chips" role="group" aria-label={step}>
            {options.map((option) => (
              <label key={option} className={"choice-tile choice-tile-multi" + (chosen.includes(option) ? " is-chosen" : "")}>
                <input type="checkbox" checked={chosen.includes(option)} onChange={(event) => onChange(options.filter((item) => (item === option ? event.target.checked : chosen.includes(item))).join("; "))} />
                <span className="choice-tile-label">{option}</span>
              </label>
            ))}
          </div>
          {note}
        </fieldset>
      );
    }
    case "date":
      return wrap(<input id={id} type="date" value={value} required={required} disabled={disabled} onChange={(event) => onChange(event.target.value)} />);
    case "record": {
      const kinds = /inspection/i.test(subject) ? ["inspection"] : /materials delivery/i.test(subject) ? ["register:delivery"] : undefined;
      const options = directory.records.filter((record) => recordMatchesKinds(record, kinds));
      return wrap(
        <select id={id} value={value} required={required} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
          <option value="">{prompt.hint ? text("Link: " + prompt.hint, "Koppel: " + directory.translate(prompt.hint)) : text("Link a record", "Koppel een registratie")}</option>
          {value && !options.some((record) => record.code === value) ? <option value={value}>{value}</option> : null}
          {options.map((record) => <option key={record.kind + ":" + record.id} value={record.code}>{record.code} · {record.title}</option>)}
        </select>,
      );
    }
    case "file":
      return wrap(
        <>
          <input id={id} value={value} maxLength={200} required={required} disabled={disabled} placeholder={text("Name of the attached file", "Naam van het bijgevoegde bestand")} onChange={(event) => onChange(event.target.value)} />
          <p className="form-helper">{text("Attach it under the photos / evidence of this record (" + (prompt.hint ?? "file") + ").", "Voeg het toe bij de foto's / het bewijs van deze registratie (" + (prompt.hint ? directory.translate(prompt.hint) : "bestand") + ").")}</p>
        </>,
      );
    default:
      return wrap(<input id={id} value={value} maxLength={400} required={required} disabled={disabled} placeholder={prompt.hint ? directory.translate(prompt.hint) : ""} onChange={(event) => onChange(event.target.value)} />);
  }
}

function SpecRows({ id, field, values, set, text, language, disabled, directory }: {
  id: string;
  field: SpecField;
  values: SpecValues;
  set: (key: string, value: SpecValue) => void;
  text: Text;
  language: "en" | "nl";
  disabled?: boolean;
  directory: SpecDirectoryValue;
}) {
  const rows = rowsFor(field, values);
  const shown: SpecRow[] = rows.length || field.rowsFrom ? rows : [{}];
  const required = isRequired(field, values);
  // Works Ongoing 16 / Works Completed 8.1: the Technical Prompts of the activity, each with its own control.
  const technical = field.rowsFrom === promptSource ? activityTechnicalPrompts(values) : null;
  const calculated = (technical ?? []).filter((prompt) => prompt.control === "calculated").map((prompt) => prompt.label);
  const write = (next: SpecRow[]) => set(field.key, calculated.length ? withCalculatedAnswers(next, calculated, { readings: directory.markerReadings ?? [] }) : next);
  const update = (index: number, patch: SpecRow) => write(shown.map((row, item) => (item === index ? { ...row, ...patch } : row)));
  if (technical) {
    if (!shown.length) return null;
    const activity = String(values.activity ?? "");
    return (
      <fieldset className="form-field spec-rows spec-technical" disabled={disabled} data-spec-rows={field.key}>
        <legend className="sr-only">{field.label[language]}</legend>
        <p className="form-helper">{text("Shown because Activity = " + activity, "Getoond omdat Activiteit = " + directory.translate(activity))}</p>
        <div className="spec-technical-grid">
          {shown.map((row, index) => (
            <TechnicalAnswer key={row.step} id={id + "-" + index} prompt={technical.find((prompt) => prompt.label === row.step)} step={row.step ?? ""} value={row.answer ?? ""}
              onChange={(answer) => update(index, { answer })} text={text} directory={directory} disabled={disabled} />
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <fieldset className="form-field spec-rows" disabled={disabled} data-spec-rows={field.key}>
      <legend>{field.label[language]} {required ? <em className="record-section-required">*</em> : null}</legend>
      {field.hint ? <p className="form-helper">{field.hint[language]}</p> : null}
      <ol className="spec-row-list">
        {shown.map((row, index) => (
          <li key={field.rowsFrom ? row.step : index} className="spec-row">
            {row.step ? <strong className="spec-row-step">{directory.translate(row.step)}</strong> : null}
            <div className="spec-row-grid">
              {(field.columns ?? []).map((column) => {
                const cellId = `${id}-${index}-${column.key}`;
                const cellLabel = <span>{column.label[language]} {column.required ? <em className="record-section-required">*</em> : null}</span>;
                if (column.kind === "person") {
                  return (
                    <div key={column.key} className="form-field" data-spec-field={`${field.key}.${index}.${column.key}`}>
                      <label htmlFor={cellId}>{cellLabel}</label>
                      <PersonSelect id={cellId} field={column} compact name={row[column.key] ?? ""} reference={row[`${column.key}_ref`] ?? ""} required={column.required} disabled={disabled}
                        onChange={(name, reference) => update(index, { [column.key]: name, [`${column.key}_ref`]: reference })} text={text} directory={directory} />
                    </div>
                  );
                }
                return (
                  <label key={column.key} className="form-field" htmlFor={cellId} data-spec-field={`${field.key}.${index}.${column.key}`}>
                    {cellLabel}
                    <input id={cellId} type={column.kind === "datetime" ? "datetime-local" : column.kind} value={row[column.key] ?? ""} maxLength={column.kind === "text" ? 400 : undefined} disabled={disabled}
                      onChange={(event) => update(index, { [column.key]: event.target.value })} />
                  </label>
                );
              })}
            </div>
            {row.action_id ? <p className="form-helper">{text("Action record created.", "Actie aangemaakt.")}</p> : null}
            {!field.rowsFrom && shown.length > 1 && !row.action_id ? (
              <button type="button" className="ui-button ui-button--danger ui-button--sm" onClick={() => write(shown.filter((_, item) => item !== index))}><Trash2 size={14} aria-hidden="true" /> {text("Remove", "Verwijderen")}</button>
            ) : null}
          </li>
        ))}
      </ol>
      {!field.rowsFrom ? (
        <button type="button" className="ui-button ui-button--secondary ui-button--sm" onClick={() => write([...shown, field.followUp ? { row_id: newRowId() } : {}])}><Plus size={14} aria-hidden="true" /> {text("Add a row", "Regel toevoegen")}</button>
      ) : null}
    </fieldset>
  );
}

/** Linked records of a record, as chips that open them (record viewer). */
export function SpecLinkChips({ links, text }: { links: Array<{ label: string; number: string; ref: string }>; text: Text }) {
  const directory = useSpecDirectory();
  if (!links.length) return null;
  const standingOf = (ref: string) => (revisionRefId(ref) ? revisionStanding(revisionRefId(ref), directory.documents, directory.revisions) : null);
  return (
    <div className="spec-link-chips" aria-label={text("Linked records", "Gekoppelde registraties")}>
      {links.map((link) => (
        <span key={`${link.label}-${link.number}`} className="spec-link-chip">
          <small>{link.label}</small>
          {link.ref && directory.openRecord && !revisionRefId(link.ref) ? (
            <button type="button" className="ui-button ui-button--secondary ui-button--sm" onClick={() => directory.openRecord?.(link.ref)}>{link.number}</button>
          ) : <strong>{link.number}</strong>}
          <RevisionStanding standing={standingOf(link.ref)} text={text} />
        </span>
      ))}
    </div>
  );
}
