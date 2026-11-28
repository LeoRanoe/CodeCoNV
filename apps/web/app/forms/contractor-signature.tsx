"use client";

import type { ReactNode } from "react";
import { SignatureField, type HandwrittenSignature } from "@/app/signature-pad";
import { useLanguage } from "@/lib/i18n";
import { signatureFromDetails } from "@/lib/signatures/handwritten-signature.mjs";

/** The contractor's side of a record: who signed for the contractor, their job, and the ink. */
export type ContractorSignatureValue = {
  name: string;
  position: string;
  signedAt: string;
  image: string;
};

export const emptyContractorSignature: ContractorSignatureValue = { name: "", position: "", signedAt: "", image: "" };

/** The keys the contractor's signature is stored under, in a record's details or issue box. */
export function contractorSignatureDetails(value: ContractorSignatureValue) {
  return {
    contractor_signed_by: value.image && value.signedAt ? value.name.trim() : "",
    contractor_signed_at: value.image && value.signedAt ? value.signedAt : null,
    contractor_signature_image: value.image && value.signedAt ? value.image : null,
    contractor_signed_position: value.position.trim(),
  };
}

/** Agreements Made (mockup 15): the client representative's acknowledgement, stored next to the contractor's. */
export function clientSignatureDetails(value: ContractorSignatureValue) {
  return {
    client_signed_by: value.image && value.signedAt ? value.name.trim() : "",
    client_signed_at: value.image && value.signedAt ? value.signedAt : null,
    client_signature_image: value.image && value.signedAt ? value.image : null,
    client_signed_position: value.position.trim(),
  };
}

/** Reads a party's signature back from the same keys, for editing a stored record. */
function partySignatureFrom(prefix: "contractor" | "client", details: Record<string, unknown> | null | undefined): ContractorSignatureValue {
  const read = (key: string) => typeof details?.[key] === "string" ? String(details[key]) : "";
  return {
    name: read(`${prefix}_signed_by`) || read(`${prefix}_representative`),
    position: read(`${prefix}_signed_position`) || read(`${prefix}_position`),
    signedAt: read(`${prefix}_signed_at`),
    image: read(`${prefix}_signature_image`),
  };
}

/** Reads the contractor's signature back from the same keys, for editing a stored record. */
export function contractorSignatureFrom(details: Record<string, unknown> | null | undefined): ContractorSignatureValue {
  return partySignatureFrom("contractor", details);
}

/** Reads the client representative's signature back, for editing a stored agreement. */
export function clientSignatureFrom(details: Record<string, unknown> | null | undefined): ContractorSignatureValue {
  return partySignatureFrom("client", details);
}

/**
 * "Contractor ook tekenen": the contractor's representative signs on the same device, at
 * the end of the form, next to the supervisor. Signing here records receipt of the record;
 * it is not an acceptance of fault, cost or time (Sign-off Workflow sheet). It stays
 * optional: a contractor who is not on site must never block the supervisor from saving.
 */
export function ContractorSignatureField({
  value,
  onChange,
  partyNames = [],
  declaration,
  locked = false,
  idPrefix,
  party = "contractor",
  sendToApp,
}: {
  value: ContractorSignatureValue;
  onChange: (value: ContractorSignatureValue) => void;
  partyNames?: string[];
  declaration?: string;
  locked?: boolean;
  idPrefix: string;
  /**
   * Materials Delivery (mockup 08): the supplier / driver signs on the device, optional. Agreements Made (mockup 15,
   * AGREEMENT-ACK-SUPERVISION): the client representative acknowledges on the device, optional.
   */
  party?: "contractor" | "supplier" | "client";
  /** "Not on site? Send to … app" (Word v2.0 §7.3 and §14): once saved, the party is asked to sign in its portal. */
  sendToApp?: { checked: boolean; onChange: (checked: boolean) => void };
}) {
  const { text } = useLanguage();
  const signature: HandwrittenSignature | null = signatureFromDetails(value.name, value.signedAt, value.image);
  const listId = `${idPrefix}-${party}-names`;
  const representative = party === "supplier" ? text("Supplier representative", "Vertegenwoordiger leverancier")
    : party === "client" ? text("Client representative", "Vertegenwoordiger opdrachtgever")
    : text("Contractor representative", "Vertegenwoordiger aannemer");
  return (
    <div className="contractor-signature-field" data-signature-party={party}>
      <div className="form-grid-2">
        <label className="form-field">
          <span>{representative}</span>
          <input
            list={partyNames.length ? listId : undefined}
            value={value.name}
            disabled={locked || Boolean(signature)}
            onChange={(event) => onChange({ ...value, name: event.target.value })}
            placeholder={text("Name", "Naam")}
          />
          {partyNames.length ? <datalist id={listId}>{partyNames.map((name) => <option value={name} key={name} />)}</datalist> : null}
        </label>
        <label className="form-field">
          <span>{text("Position (optional)", "Functie (optioneel)")}</span>
          <input value={value.position} disabled={locked} onChange={(event) => onChange({ ...value, position: event.target.value })} placeholder={text("For example: site foreman", "Bijvoorbeeld: uitvoerder")} />
        </label>
      </div>
      <SignatureField
        label={party === "supplier" ? text("Supplier / driver", "Leverancier / chauffeur")
          : party === "client" ? text("Client representative", "Vertegenwoordiger opdrachtgever")
          : text("Signature · contractor", "Handtekening · aannemer")}
        party={party === "supplier" ? { label: text("Supplier", "Leverancier"), tone: "other" }
          : party === "client" ? { label: text("Client", "Opdrachtgever"), tone: "other" }
          : { label: text("Contractor", "Aannemer"), tone: "other" }}
        declaration={declaration ?? (party === "client" ? text(
          "By signing, the client representative acknowledges this agreement as it is written above.",
          "Met deze handtekening erkent de vertegenwoordiger van de opdrachtgever deze afspraak zoals die hierboven staat.",
        ) : party === "supplier" ? text(
          "By signing, the supplier or driver confirms the delivery as recorded.",
          "Met deze handtekening bevestigt de leverancier of chauffeur de levering zoals vastgelegd.",
        ) : text(
          "By signing, the contractor confirms receipt of this record. It is not an acceptance of fault, cost or time.",
          "Met deze handtekening bevestigt de aannemer de ontvangst van deze registratie. Het is geen erkenning van schuld, kosten of tijd.",
        ))}
        hint={party === "supplier" ? text("Optional · or attach the signed delivery note.", "Optioneel · of voeg de getekende pakbon toe.")
          : party === "client" ? text("Optional. Signed on this device by the client's representative.", "Optioneel. Op dit apparaat getekend door de vertegenwoordiger van de opdrachtgever.")
          : text("Optional. Signed on this device by the contractor's representative.", "Optioneel. Op dit apparaat getekend door de vertegenwoordiger van de aannemer.")}
        nameSuggestion={value.name}
        locked={locked}
        disabled={!value.name.trim()}
        disabledHint={party === "supplier" ? text("Fill in the supplier representative first.", "Vul eerst de vertegenwoordiger van de leverancier in.")
          : party === "client" ? text("Fill in the client representative first.", "Vul eerst de vertegenwoordiger van de opdrachtgever in.")
          : text("Fill in the contractor representative first.", "Vul eerst de vertegenwoordiger van de aannemer in.")}
        value={signature}
        onChange={(next) => onChange({
          ...value,
          name: next?.name || value.name,
          signedAt: next?.signedAt ?? "",
          image: next?.image ?? "",
        })}
      />
      {sendToApp && !signature && !locked ? (
        <label className="signature-send-to-app">
          <input type="checkbox" checked={sendToApp.checked} onChange={(event) => sendToApp.onChange(event.target.checked)} />
          <span>
            {party === "client" ? text("Not on site? Send to client app", "Niet op de bouwplaats? Naar de opdrachtgever-app sturen")
              : text("Not on site? Send to contractor app", "Niet op de bouwplaats? Naar de aannemer-app sturen")}
            <small>{text("Asked to sign in its portal once the record is saved", "Gevraagd te tekenen in het portaal zodra de registratie is opgeslagen")}</small>
          </span>
        </label>
      ) : null}
    </div>
  );
}

/**
 * "Overal aan het eind plaatsen": the signatures close every form, after everything that
 * was filled in, in the same place and the same order — supervision first, contractor second.
 */
export function RecordSignatures({ children }: { children: ReactNode }) {
  const { text } = useLanguage();
  return (
    <section className="record-signatures" aria-label={text("Signatures", "Handtekeningen")}>
      <h3>{text("Signatures", "Handtekeningen")}</h3>
      <div className="record-signatures-grid">{children}</div>
    </section>
  );
}
