"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Loader2, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { useState } from "react";
import { askConfirm } from "@/app/ask-dialog";
import { LoadError } from "@/app/load-error";
import { useLanguage } from "@/lib/i18n";
import { partyTypeLabels, partyTypeText } from "@/lib/status-labels";
import { createProjectParty } from "@/lib/supabase/operations";
import { userFacingError } from "@/lib/user-facing-error";

type Party = { id: string; code: string; name: string; party_type: string };
type Contact = { id: string; party_id: string; name: string; job_title: string | null; email: string | null; phone: string | null; is_primary: boolean };

const emptyDraft = { partyId: "", name: "", jobTitle: "", email: "", phone: "" };
const emptyCompany = { name: "", code: "", type: "contractor" };

/**
 * Management → Contractors & Consultants (Word 13), the Project Company Register: the companies of the
 * project with their contacts. The dropdowns Responsible party, Issued to, Workforce contractor and
 * Supplier read the companies; the contacts are the people a record is addressed to.
 */
export function CompanyRegister({ client, organizationId, projectId, canEdit }: { client: SupabaseClient; organizationId: string; projectId: string; canEdit: boolean }) {
  const { text } = useLanguage();
  const queryClient = useQueryClient();
  const key = ["company-register", projectId];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [parties, contacts] = await Promise.all([
        client.from("parties").select("id,code,name,party_type").eq("project_id", projectId).eq("active", true).order("name"),
        client.from("party_contacts").select("id,party_id,name,job_title,email,phone,is_primary").eq("project_id", projectId).eq("active", true).order("name"),
      ]);
      if (parties.error) throw parties.error;
      if (contacts.error) throw contacts.error;
      return { parties: (parties.data ?? []) as Party[], contacts: (contacts.data ?? []) as Contact[] };
    },
  });
  const [draft, setDraft] = useState(emptyDraft);
  /** One draft: starting at another company begins an empty contact there. */
  const type = (partyId: string, patch: Partial<typeof emptyDraft>) => setDraft((current) => ({ ...(current.partyId === partyId ? current : emptyDraft), partyId, ...patch }));
  const [company, setCompany] = useState(emptyCompany);
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  /** The answer stands at the company it is about, or at the form for a new one (no company). */
  const [answer, setAnswer] = useState({ partyId: "", error: "", done: "" });
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  /** The other screens read the companies on their own. */
  const refreshCompanies = () => Promise.all([refresh(), ...["project-day", "portal-parties", "pin-parties"].map((name) => queryClient.invalidateQueries({ queryKey: [name, projectId] }))]);

  const addCompany = async () => {
    setBusy(true);
    setAnswer({ partyId: "", error: "", done: "" });
    try {
      await createProjectParty(client, { organizationId, projectId, ...company });
      setCompany(emptyCompany);
      setAnswer({ partyId: "", error: "", done: text("Company added.", "Bedrijf toegevoegd.") });
      await refreshCompanies();
    } catch (caught) {
      setAnswer({ partyId: "", error: userFacingError(caught, text), done: "" });
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    if (!rename || rename.name.trim().length < 2) return;
    setBusy(true);
    // Without the right the update reaches no row; asking the row back makes that an error.
    const result = await client.from("parties").update({ name: rename.name.trim() }).eq("id", rename.id).select("id").single();
    setBusy(false);
    setAnswer({ partyId: rename.id, error: result.error ? userFacingError(result.error, text) : "", done: result.error ? "" : text("Name changed.", "Naam gewijzigd.") });
    if (result.error) return;
    setRename(null);
    await refreshCompanies();
  };

  const add = async (partyId: string) => {
    if (draft.partyId !== partyId || draft.name.trim().length < 2) return;
    setBusy(true);
    setAnswer({ partyId, error: "", done: "" });
    const existing = query.data?.contacts.filter((contact) => contact.party_id === partyId) ?? [];
    const result = await client.from("party_contacts").insert({
      project_id: projectId,
      party_id: partyId,
      name: draft.name.trim(),
      job_title: draft.jobTitle.trim() || null,
      email: draft.email.trim() || null,
      phone: draft.phone.trim() || null,
      is_primary: existing.length === 0,
    });
    setBusy(false);
    if (result.error) { setAnswer({ partyId, error: userFacingError(result.error, text), done: "" }); return; }
    setDraft(emptyDraft);
    setAnswer({ partyId, error: "", done: text("Contact added.", "Contactpersoon toegevoegd.") });
    await refresh();
  };

  const remove = async (partyId: string, id: string, name: string) => {
    if (!await askConfirm({ title: text(`Remove ${name}?`, `${name} verwijderen?`), action: text("Remove", "Verwijderen"), danger: true })) return;
    setBusy(true);
    setAnswer({ partyId, error: "", done: "" });
    const result = await client.from("party_contacts").update({ active: false }).eq("id", id).select("id").single();
    setBusy(false);
    if (result.error) setAnswer({ partyId, error: userFacingError(result.error, text), done: "" });
    await refresh();
  };

  if (query.isLoading) return <p className="portal-loading"><Loader2 className="spin" size={15} /> {text("Loading…", "Laden…")}</p>;
  if (query.error) return <LoadError message={text("The companies could not be loaded.", "De bedrijven konden niet worden geladen.")} retry={() => void query.refetch()} />;
  const { parties = [], contacts = [] } = query.data ?? {};
  const answerAt = (partyId: string) => answer.partyId !== partyId ? null
    : answer.error ? <p className="field-error" role="alert">{answer.error}</p>
      : answer.done ? <p className="portal-note" role="status">{answer.done}</p> : null;

  return (
    <section className="operation-panel company-register" aria-label={text("Contractors & consultants", "Aannemers & adviseurs")}>
      <div className="operation-form-heading"><div><h2><Building2 size={18} aria-hidden="true" /> {text("Contractors & consultants", "Aannemers & adviseurs")}</h2></div></div>
      <p className="form-intro">{text("The companies of this project and their contacts. The lists Responsible party, Issued to, Workforce contractor and Supplier use this register.", "De bedrijven van dit project en hun contactpersonen. De lijsten Verantwoordelijke partij, Uitgegeven aan, Aannemer personeel en Leverancier gebruiken dit register.")}</p>
      {!parties.length ? <p className="form-helper">{canEdit ? text("No companies yet. Add the first one below.", "Nog geen bedrijven. Voeg hieronder het eerste toe.") : text("No companies yet.", "Nog geen bedrijven.")}</p> : null}
      <ul className="company-register-list">
        {parties.map((party) => {
          const own = contacts.filter((contact) => contact.party_id === party.id);
          return (
            <li key={party.id}>
              <header>
                <strong>{party.name}</strong><span>{party.code} · {partyTypeText(party.party_type, text)}</span>
                {canEdit && rename?.id !== party.id ? <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => setRename({ id: party.id, name: party.name })}><Pencil size={14} aria-hidden="true" /> {text("Rename", "Naam wijzigen")}</button> : null}
              </header>
              {rename?.id === party.id ? (
                <div className="company-contact-form">
                  <input aria-label={text("Company name", "Bedrijfsnaam")} value={rename.name} maxLength={180} autoFocus onChange={(event) => setRename({ ...rename, name: event.target.value })} />
                  <div className="button-row">
                    <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setRename(null)}><X size={14} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button>
                    <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || rename.name.trim().length < 2} onClick={() => void saveName()}><Save size={14} aria-hidden="true" /> {text("Save name", "Naam opslaan")}</button>
                  </div>
                </div>
              ) : null}
              {own.length ? (
                <ul>
                  {own.map((contact) => (
                    <li key={contact.id}>
                      <span><strong>{contact.name}</strong>{contact.is_primary ? ` · ${text("primary", "hoofdcontact")}` : ""}{contact.job_title ? ` · ${contact.job_title}` : ""}</span>
                      <small>{[contact.email, contact.phone].filter(Boolean).join(" · ")}</small>
                      {canEdit ? <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => void remove(party.id, contact.id, contact.name)} aria-label={text(`Remove ${contact.name}`, `${contact.name} verwijderen`)}><Trash2 size={14} /></button> : null}
                    </li>
                  ))}
                </ul>
              ) : <small>{text("No contacts yet.", "Nog geen contactpersonen.")}</small>}
              {canEdit ? (
                <div className="company-contact-form">
                  <input aria-label={text("Contact name", "Naam contactpersoon")} placeholder={text("Name", "Naam")} value={draft.partyId === party.id ? draft.name : ""} maxLength={120} onChange={(event) => type(party.id, { name: event.target.value })} />
                  <input aria-label={text("Job title", "Functie")} placeholder={text("Job title", "Functie")} value={draft.partyId === party.id ? draft.jobTitle : ""} maxLength={120} onChange={(event) => type(party.id, { jobTitle: event.target.value })} />
                  <input aria-label="E-mail" type="email" placeholder="E-mail" value={draft.partyId === party.id ? draft.email : ""} maxLength={160} onChange={(event) => type(party.id, { email: event.target.value })} />
                  <input aria-label={text("Phone", "Telefoon")} placeholder={text("Phone", "Telefoon")} value={draft.partyId === party.id ? draft.phone : ""} maxLength={40} onChange={(event) => type(party.id, { phone: event.target.value })} />
                  <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || draft.partyId !== party.id || draft.name.trim().length < 2} onClick={() => void add(party.id)}><Plus size={14} /> {text("Add contact", "Contact toevoegen")}</button>
                </div>
              ) : null}
              {answerAt(party.id)}
            </li>
          );
        })}
      </ul>
      {canEdit ? (
        <div className="company-add">
          <h3>{text("Add company", "Bedrijf toevoegen")}</h3>
          <div className="company-contact-form">
            <label className="form-field"><span>{text("Name", "Naam")}</span><input value={company.name} maxLength={180} onChange={(event) => setCompany({ ...company, name: event.target.value })} /></label>
            <label className="form-field"><span>{text("Code", "Code")}</span><input value={company.code} maxLength={40} onChange={(event) => setCompany({ ...company, code: event.target.value })} /></label>
            <label className="form-field"><span>{text("Kind", "Soort")}</span><select value={company.type} onChange={(event) => setCompany({ ...company, type: event.target.value })}>{Object.keys(partyTypeLabels).map((code) => <option value={code} key={code}>{partyTypeText(code, text)}</option>)}</select></label>
          </div>
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || company.name.trim().length < 2 || !company.code.trim()} onClick={() => void addCompany()}><Plus size={14} aria-hidden="true" /> {text("Add company", "Bedrijf toevoegen")}</button>
          {answerAt("")}
        </div>
      ) : null}
    </section>
  );
}
