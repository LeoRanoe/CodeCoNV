"use client";

import type { ReactNode } from "react";
import { Smartphone } from "lucide-react";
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
  title,
  note,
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
  /** The card's title as the mockup names it ("Contractor acknowledgement", "Responsible party response", the company). */
  title?: string;
  /** The line under "Send to … app" as the form's mockup words it. */
  note?: string;
}) {
  const { text } = useLanguage();
  const signature: HandwrittenSignature | null = signatureFromDetails(value.name, value.signedAt, value.image);
  const listId = `${idPrefix}-${party}-names`;
  const representative = party === "supplier" ? text("Supplier representative", "Vertegenwoordiger leverancier")
    : party === "client" ? text("Client representative", "Vertegenwoordiger opdrachtgever")
    : text("Contractor representative", "Vertegenwoordiger aannemer");
  const inputId = `${idPrefix}-${party}-representative`;
  // Mockups 05-15: the party card is the head (chip, title, "On this tablet"), the signing box ("Signs here, on site"),
  // the representative from the company's contacts, and "Not on site? Send to … app" with what that signature means.
  return (
    <div className="contractor-signature-field party-signature-card" data-signature-party={party}>
      <SignatureField
        label={title ?? (party === "supplier" ? text("Supplier / driver", "Leverancier / chauffeur")
          : party === "client" ? text("Client representative", "Vertegenwoordiger opdrachtgever")
          : text("Contractor acknowledgement", "Bevestiging aannemer"))}
        party={party === "supplier" ? { label: text("Supplier", "Leverancier"), tone: "other" }
          : party === "client" ? { label: text("Client", "Opdrachtgever"), tone: "other" }
          : { label: text("Contractor", "Aannemer"), tone: "other" }}
        badge={text("On this tablet", "Op deze tablet")}
        padLabel={text("Signs here, on site", "Tekent hier, op de bouwplaats")}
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
        hint={signature ? undefined : ""}
        nameSuggestion={value.name}
        nameOptions={partyNames}
        locked={locked}
        value={signature}
        onChange={(next) => onChange({
          ...value,
          name: next?.name || value.name,
          signedAt: next?.signedAt ?? "",
          image: next?.image ?? "",
        })}
      />
      <div className="form-field party-signature-representative">
        <label htmlFor={inputId}>{representative}</label>
        <input
          id={inputId}
          list={partyNames.length ? listId : undefined}
          value={value.name}
          disabled={locked || Boolean(signature)}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
          placeholder={party === "client" ? text("Select client representative", "Kies vertegenwoordiger opdrachtgever")
            : party === "supplier" ? text("Select driver / supplier contact", "Kies chauffeur / contactpersoon leverancier")
            : text("Select contractor contact", "Kies contactpersoon aannemer")}
        />
        {partyNames.length ? <datalist id={listId}>{partyNames.map((name) => <option value={name} key={name} />)}</datalist> : null}
      </div>
      {sendToApp && !signature && !locked ? (
        <div className="signature-send-to-app">
          <button type="button" className="text-link signature-send-to-app-link" aria-pressed={sendToApp.checked} onClick={() => sendToApp.onChange(!sendToApp.checked)}>
            <Smartphone size={15} aria-hidden="true" />
            {sendToApp.checked
              ? (party === "client" ? text("Sent to the client app on submit · undo", "Bij indienen naar de opdrachtgever-app · ongedaan maken")
                : party === "supplier" ? text("Sent to the supplier app on submit · undo", "Bij indienen naar de leverancier-app · ongedaan maken")
                : text("Sent to the contractor app on submit · undo", "Bij indienen naar de aannemer-app · ongedaan maken"))
              : (party === "client" ? text("Not on site? Send to client app", "Niet op de bouwplaats? Naar de opdrachtgever-app")
                : party === "supplier" ? text("Not on site? Send to supplier app", "Niet op de bouwplaats? Naar de leverancier-app")
                : text("Not on site? Send to contractor app", "Niet op de bouwplaats? Naar de aannemer-app"))}
          </button>
          <small>{note ?? (party === "client" ? text("Acknowledges agreement", "Erkent de afspraak")
            : party === "supplier" ? text("Optional · or attach the signed delivery note", "Optioneel · of voeg de getekende pakbon toe")
            : text("If required · receipt only, not acceptance of fault", "Indien nodig · alleen ontvangst, geen erkenning van schuld"))}</small>
        </div>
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
