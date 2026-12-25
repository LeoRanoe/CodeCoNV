"use client";

import { Check, KeyRound, Loader2, Lock, UserPlus, X, Save } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { LoadError } from "@/app/load-error";
import { useLanguage } from "@/lib/i18n";
import { userFacingError } from "@/lib/user-facing-error";
import { validAccessToken } from "@/lib/supabase/access-token";
import { roleAccess, roleName } from "@/lib/role-names";

type PinAccount = {
  userId: string;
  loginName: string;
  projectId: string;
  projectName: string;
  partyName: string | null;
  roleCode: string | null;
  roleName: string | null;
  status: string;
  locked: boolean;
  lastLoginAt: string | null;
};

type Kind = "contractor" | "client";
const roleFor: Record<Kind, string[]> = {
  contractor: ["contractor_representative", "contractor_readonly"],
  client: ["client_viewer", "client_reviewer", "client_approver"],
};

/** The route answers in Dutch. */
const englishFor: Record<string, string> = {
  "Accountbeheer is niet geconfigureerd.": "Account management is not configured.",
  "Aanmelden is vereist.": "Sign in first.",
  "Je sessie is verlopen.": "Your session has expired. Sign in again.",
  "Alleen een beheerder kan portaalaccounts aanmaken.": "Only an administrator can create portal accounts.",
  "Alleen een beheerder kan een pincode wijzigen.": "Only an administrator can change a PIN.",
  "De beveiligingslimiet kon niet worden gecontroleerd.": "The security limit could not be checked. Try again.",
  "Te veel wijzigingen aan accounts. Probeer het later opnieuw.": "Too many account changes. Try again later.",
  "Het account kon niet worden aangemaakt.": "The account could not be created.",
  "Deze naam is al in gebruik. Kies een andere naam.": "This name is already in use. Choose another name.",
  "Het account is niet aangemaakt. Controleer project, organisatie en rol.": "The account was not created. Check the project, organisation and role.",
  "De pincode kon niet worden gewijzigd.": "The PIN could not be changed.",
};

function callError(caught: unknown, text: (english: string, dutch: string) => string) {
  const dutch = caught instanceof Error ? caught.message : "";
  return englishFor[dutch] ? text(englishFor[dutch], dutch) : userFacingError(caught, text);
}

async function call(client: SupabaseClient, method: "POST" | "PATCH", body: unknown) {
  const response = await fetch("/api/admin/pin-accounts", {
    method,
    headers: { authorization: `Bearer ${await validAccessToken(client)}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) throw new Error(data?.error ?? "");
}

/**
 * Portal access without email (client request 11-12-2026): CODECO creates a contractor or client
 * account with a name and a PIN and hands both over in person.
 */
export function PinAccountPanel({ client, defaultProjectId, organizationId, projects, changed }: {
  client: SupabaseClient;
  defaultProjectId: string;
  organizationId: string;
  projects: Array<{ id: string; code: string; name: string }>;
  changed: () => void;
}) {
  const { language, text, locale } = useLanguage();
  const [kind, setKind] = useState<Kind>("contractor");
  const [projectId, setProjectId] = useState(projects.some((project) => project.id === defaultProjectId) ? defaultProjectId : projects[0]?.id ?? "");
  const [partyId, setPartyId] = useState("");
  const [roleCode, setRoleCode] = useState(roleFor.contractor[0]);
  const [loginName, setLoginName] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ name: string; pin: string } | null>(null);
  const [pinEdit, setPinEdit] = useState<{ userId: string; pin: string } | null>(null);
  const [pinError, setPinError] = useState("");
  const [pinSaved, setPinSaved] = useState("");

  const accountsQuery = useQuery({
    queryKey: ["pin-accounts", organizationId],
    queryFn: async () => {
      const result = await client.rpc("list_pin_accounts", { p_organization_id: organizationId });
      if (result.error) throw result.error;
      return (result.data ?? []) as PinAccount[];
    },
  });
  const partiesQuery = useQuery({
    queryKey: ["pin-parties", projectId],
    enabled: Boolean(projectId),
    queryFn: async () => {
      const result = await client.from("parties").select("id,name,party_type").eq("project_id", projectId).eq("active", true).order("name");
      if (result.error) throw result.error;
      return (result.data ?? []) as Array<{ id: string; name: string; party_type: string }>;
    },
  });
  const parties = (partiesQuery.data ?? []).filter((party) => kind === "client"
    ? party.party_type === "client"
    : ["contractor", "subcontractor", "supplier", "consultant", "other"].includes(party.party_type));
  // One organisation of the chosen kind needs no choice.
  const chosenPartyId = partyId || (parties.length === 1 ? parties[0].id : "");

  const chooseKind = (next: Kind) => {
    setKind(next);
    setRoleCode(roleFor[next][0]);
    setPartyId("");
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (loginName.trim().length < 2) return setError(text("Enter a name of at least 2 characters.", "Vul een naam van minimaal 2 tekens in."));
    if (!chosenPartyId) return setError(kind === "client" ? text("Choose the client.", "Kies de opdrachtgever.") : text("Choose the contractor.", "Kies de aannemer."));
    if (!/^[0-9]{4,8}$/.test(pin)) return setError(text("The PIN has 4 to 8 digits.", "De pincode heeft 4 tot 8 cijfers."));
    setBusy(true);
    try {
      await call(client, "POST", { organizationId, projectId, partyId: chosenPartyId, roleCode, loginName: loginName.trim(), pin });
      setDone({ name: loginName.trim(), pin });
      setLoginName("");
      setPin("");
      await accountsQuery.refetch();
      changed();
    } catch (caught) {
      setError(callError(caught, text));
    } finally {
      setBusy(false);
    }
  };

  const editPin = (userId: string) => {
    setPinEdit({ userId, pin: "" });
    setPinError("");
    setPinSaved("");
  };

  const savePin = async (name: string) => {
    if (!pinEdit) return;
    if (!/^[0-9]{4,8}$/.test(pinEdit.pin)) return setPinError(text("The PIN has 4 to 8 digits.", "De pincode heeft 4 tot 8 cijfers."));
    setBusy(true);
    setPinError("");
    try {
      await call(client, "PATCH", pinEdit);
      setPinEdit(null);
      setPinSaved(text(`The new PIN of ${name} is saved. Pass it on now; it is not shown again.`, `De nieuwe pincode van ${name} is opgeslagen. Geef hem nu door; hij wordt niet meer getoond.`));
      await accountsQuery.refetch();
    } catch (caught) {
      setPinError(callError(caught, text));
    } finally {
      setBusy(false);
    }
  };

  const accounts = accountsQuery.data ?? [];
  return (
    <section className="invite-panel pin-account-panel" aria-labelledby="pin-heading">
      <div className="section-heading"><KeyRound size={18} /><span><h3 id="pin-heading">{text("Portal account with name and PIN", "Portaalaccount met naam en pincode")}</h3><p>{text("For contractors and the client. No email is needed: give the person the name and PIN.", "Voor aannemers en de opdrachtgever. Er is geen e-mail nodig: geef de persoon de naam en pincode.")}</p></span></div>
      {done ? (
        <div className="invite-success" role="status"><span><Check size={24} /></span><div>
          <h3>{text("Account created", "Account aangemaakt")}</h3>
          <p>{text("Give this person:", "Geef deze persoon:")} <strong>{done.name}</strong> · {text("PIN", "pincode")} <strong>{done.pin}</strong>. {text("They sign in on the “With PIN” tab.", "Aanmelden gaat via het tabblad “Met pincode”.")}</p>
          <div className="button-row"><button className="ui-button ui-button--primary ui-button--md" type="button" onClick={() => setDone(null)}><UserPlus size={15} /> {text("Create another", "Nog een account")}</button></div>
        </div></div>
      ) : (
        <form className="form-grid pin-account-form" onSubmit={(event) => void create(event)} noValidate>
          <div className="form-field full"><span id="pin-kind-label">{text("Who is it for? *", "Voor wie? *")}</span>
            <div className="portal-steps" role="radiogroup" aria-labelledby="pin-kind-label">
              {(["contractor", "client"] as const).map((id) => (
                <button key={id} type="button" role="radio" aria-checked={kind === id} className={`ui-button ui-button--md ${kind === id ? "ui-button--primary" : "ui-button--secondary"}`} onClick={() => chooseKind(id)}>
                  {id === "contractor" ? text("Contractor", "Aannemer") : text("Client", "Opdrachtgever")}
                </button>
              ))}
            </div>
          </div>
          <label className="form-field"><span>Project *</span>
            <select value={projectId} onChange={(event) => { setProjectId(event.target.value); setPartyId(""); }}>
              {projects.map((project) => <option value={project.id} key={project.id}>{project.code} · {project.name}</option>)}
            </select>
          </label>
          <label className="form-field"><span>{kind === "client" ? text("Client organisation *", "Opdrachtgever *") : text("Contractor *", "Aannemer *")}</span>
            <select value={chosenPartyId} onChange={(event) => setPartyId(event.target.value)} disabled={partiesQuery.isLoading}>
              <option value="">{text("Choose", "Kies")}</option>
              {parties.map((party) => <option value={party.id} key={party.id}>{party.name}</option>)}
            </select>
            {!partiesQuery.isLoading && parties.length === 0 ? <small className="form-helper">{text("Add the organisation to the project's company register first.", "Voeg de organisatie eerst toe aan het bedrijvenregister van het project.")}</small> : null}
          </label>
          <label className="form-field"><span>{text("Rights *", "Rechten *")}</span>
            <select value={roleCode} onChange={(event) => setRoleCode(event.target.value)}>
              {roleFor[kind].map((code) => <option value={code} key={code}>{text(...roleAccess[code])}</option>)}
            </select>
          </label>
          <label className="form-field"><span>{text("Name (used to sign in) *", "Naam (om mee aan te melden) *")}</span>
            <input autoComplete="off" maxLength={60} value={loginName} onChange={(event) => setLoginName(event.target.value)} placeholder={text("e.g. Jan", "bijv. Jan")} />
          </label>
          <label className="form-field"><span>{text("PIN (4 to 8 digits) *", "Pincode (4 tot 8 cijfers) *")}</span>
            <input autoComplete="off" inputMode="numeric" maxLength={8} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))} />
          </label>
          {error ? <p className="access-message error full" role="alert">{error}</p> : null}
          <div className="invite-actions full"><span /><button className="ui-button ui-button--primary ui-button--md" type="submit" disabled={busy || !projects.length}>{busy ? <Loader2 className="spin" size={15} /> : <UserPlus size={15} />}{text("Create account", "Account aanmaken")}</button></div>
        </form>
      )}

      <div className="member-list-heading"><span><h3>{text("PIN accounts", "Pincode-accounts")}</h3><p>{text(`${accounts.length} account(s)`, `${accounts.length} account(s)`)}</p></span></div>
      {accountsQuery.isLoading ? <div className="empty-list-state"><Loader2 className="spin" size={22} /><strong>{text("Loading accounts", "Accounts laden")}</strong></div> : null}
      {accountsQuery.error ? <LoadError message={text("The accounts could not be loaded.", "De accounts konden niet worden geladen.")} retry={() => void accountsQuery.refetch()} /> : null}
      {pinSaved ? <p className="access-message success" role="status">{pinSaved}</p> : null}
      <div className="member-list">
        {accounts.map((account) => (
          <div className="member-access-card" key={account.userId}>
            <article className="member-row">
              <span className="avatar">{account.loginName.slice(0, 2).toUpperCase()}</span>
              <span className="member-copy">
                <strong>{account.loginName}</strong>
                <span>{[account.partyName, account.projectName].filter(Boolean).join(" · ")}</span>
                <small>{roleName(account.roleName, language)}{account.lastLoginAt ? ` · ${text("last sign-in", "laatst aangemeld")} ${new Date(account.lastLoginAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Paramaribo" })}` : ` · ${text("not signed in yet", "nog niet aangemeld")}`}</small>
                {account.locked ? <small>{text("Too many wrong PINs. Set a new PIN to unlock the account.", "Te vaak een verkeerde pincode. Stel een nieuwe pincode in om het account te ontgrendelen.")}</small> : null}
              </span>
              <span className="member-access-controls">
                {account.locked ? <span className="task-status ui-status-badge"><Lock size={12} /> {text("Locked", "Vergrendeld")}</span> : <span className={`task-status ui-status-badge ${account.status === "active" ? "ui-status-badge--green" : ""}`}>{account.status === "active" ? text("Active", "Actief") : account.status === "suspended" ? text("Suspended", "Opgeschort") : text("Revoked", "Ingetrokken")}</span>}
                <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => editPin(account.userId)}><KeyRound size={15} /> {text("New PIN", "Nieuwe pincode")}</button>
              </span>
            </article>
            {pinEdit?.userId === account.userId ? (
              <div className="member-status-form">
                <label className="form-field"><span>{text("New PIN (4 to 8 digits)", "Nieuwe pincode (4 tot 8 cijfers)")}</span><input autoComplete="off" inputMode="numeric" maxLength={8} value={pinEdit.pin} onChange={(event) => setPinEdit({ ...pinEdit, pin: event.target.value.replace(/\D/g, "") })} /><small className="form-helper">{text("Also unlocks the account after too many wrong tries.", "Heft ook de blokkade op na te veel foute pogingen.")}</small></label>
                {pinError ? <p className="access-message error" role="alert">{pinError}</p> : null}
                <div className="button-row"><button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => setPinEdit(null)}><X size={15} aria-hidden="true" /> {text("Cancel", "Annuleren")}</button><button className="ui-button ui-button--primary ui-button--md" type="button" disabled={busy} onClick={() => void savePin(account.loginName)}>{busy ? <Loader2 className="spin" size={14} /> : <Save size={14} />} {text("Save PIN", "Pincode opslaan")}</button></div>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
