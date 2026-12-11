"use client";

import { Loader2, Save, X, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { BuildingMultiPicker, type BuildingOption } from "@/app/building-picker";
import { SignatureField, type HandwrittenSignature } from "@/app/signature-pad";
import { useLanguage } from "@/lib/i18n";

export function RecordFormShell({
  code,
  title,
  status,
  children,
  validation = [],
  busy = false,
  canSave = true,
  saveLabel,
  cancelLabel,
  onSave,
  onCancel,
  className = "",
  headerAside,
  overlay,
  icon: Icon,
}: {
  code?: string;
  title: string;
  /** The form's own icon (app/forms/form-icons.ts), the same one its Workspace tile shows. */
  icon?: LucideIcon;
  status?: string;
  children: ReactNode;
  validation?: string[];
  busy?: boolean;
  canSave?: boolean;
  saveLabel?: string;
  cancelLabel?: string;
  onSave?: () => void;
  onCancel?: () => void;
  className?: string;
  headerAside?: ReactNode;
  /** A popup that belongs to the form, such as the signing dialog of "Sign, submit & notify". */
  overlay?: ReactNode;
}) {
  const { text } = useLanguage();
  return (
    <div className={`operation-form record-form-shell ${className}`.trim()} aria-busy={busy || undefined}>
      <div className="operation-form-heading record-form-heading ui-page-header">
        <div>
          {code ? <span className="record-number">{code}</span> : null}
          <h2>{Icon ? <Icon className="record-form-heading-icon" size={20} aria-hidden="true" /> : null}{title}</h2>
        </div>
        <div className="record-form-heading-aside">
          {headerAside}
          {status ? <span className="task-status ui-status-badge">{status}</span> : null}
        </div>
      </div>
      {validation.length ? (
        <div className="record-form-validation" role="alert">
          <strong>{text("Check before saving", "Controleer voor opslaan")}</strong>
          <ul>{validation.map((message) => <li key={message}>{message}</li>)}</ul>
        </div>
      ) : null}
      <div className="record-form-sections">{children}</div>
      {onSave || onCancel ? (
        <div className="record-form-footer">
          {onCancel ? (
            <button className="ui-button ui-button--quiet ui-button--lg" type="button" disabled={busy} onClick={onCancel}>
              <X size={15} /> {cancelLabel ?? text("Cancel", "Annuleren")}
            </button>
          ) : null}
          {onSave ? (
            <button className="ui-button ui-button--primary ui-button--lg" type="button" disabled={busy || !canSave} onClick={onSave}>
              {busy ? <Loader2 className="spin" size={15} /> : <Save size={15} />}
              {saveLabel ?? text("Save record", "Registratie opslaan")}
            </button>
          ) : null}
        </div>
      ) : null}
      {overlay}
    </div>
  );
}

export function RecordFormSection({
  number,
  title,
  description,
  aside,
  children,
  className = "",
}: {
  number?: number | string;
  title: string;
  description?: string;
  /** Sits at the right of the heading: a running total, a badge, a small button. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`record-form-section ${className}`.trim()}>
      <header className="record-form-section-heading">
        {number !== undefined ? <span className="record-form-section-number">{number}</span> : null}
        <div>
          <h3>{title}</h3>
          {description ? <p>{description}</p> : null}
        </div>
        {aside !== undefined && aside !== null ? <div className="record-form-section-aside">{aside}</div> : null}
      </header>
      <div className="record-form-section-body">{children}</div>
    </section>
  );
}

export function RecordFieldBlock({
  kind,
  label,
  hint,
  children,
}: {
  kind: "buildings" | "location" | "photos" | "responsible" | "dates" | "signature" | "notes";
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className={`record-form-field-block record-form-field-${kind}`}>
      <div className="record-form-field-copy">
        <strong>{label}</strong>
        {hint ? <small>{hint}</small> : null}
      </div>
      <div className="record-form-field-control">{children}</div>
    </div>
  );
}

export function RecordBuildingsField({
  id,
  buildings,
  value,
  onChange,
  hint,
}: {
  id: string;
  buildings: BuildingOption[];
  value: string[];
  onChange: (buildingIds: string[]) => void;
  hint?: string;
}) {
  const { text } = useLanguage();
  return (
    <RecordFieldBlock kind="buildings" label={text("Buildings", "Gebouwen")} hint={hint}>
      <BuildingMultiPicker id={id} buildings={buildings} value={value} onChange={onChange} />
    </RecordFieldBlock>
  );
}

export function RecordSignatureField({
  value,
  onChange,
  nameSuggestion,
  nameOptions,
  declaration = "",
  hint,
  required = false,
  disabled = false,
  disabledHint,
  lockName = false,
  locked = false,
  role,
}: {
  /** The signer's role on the mockups' sign-off card, e.g. "Reporting supervisor"; "Sign" without it. */
  role?: string;
  value: HandwrittenSignature | null;
  onChange: (value: HandwrittenSignature | null) => void;
  nameSuggestion?: string;
  nameOptions?: string[];
  declaration?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  disabledHint?: string;
  /** The signatory is the signed-in account: the name is shown, not typed. */
  lockName?: boolean;
  /** A stored signature that can no longer be replaced. */
  locked?: boolean;
}) {
  const { text } = useLanguage();
  return (
    <RecordFieldBlock
      kind="signature"
      label={required ? text("Signature *", "Handtekening *") : text("Signature", "Handtekening")}
    >
      <SignatureField
        label={role ?? text("Sign", "Onderteken")}
        party={{ label: text("Supervision", "Supervisie"), tone: "supervision" }}
        // Mockups 01-15: "I confirm the information in this record is correct and complete."
        confirmation={text("I confirm the information in this record is correct and complete.", "Ik bevestig dat de gegevens in deze registratie juist en volledig zijn.")}
        lockName={lockName}
        locked={locked}
        declaration={declaration}
        hint={hint}
        nameSuggestion={nameSuggestion}
        nameOptions={nameOptions}
        value={value}
        onChange={onChange}
        disabled={disabled}
        disabledHint={disabledHint}
      />
    </RecordFieldBlock>
  );
}
