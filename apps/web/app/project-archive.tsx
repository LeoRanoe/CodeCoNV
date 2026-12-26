"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { Archive, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { askConfirm, askText } from "@/app/ask-dialog";
import { MoreActions } from "@/app/forms/more-actions";
import { useLanguage } from "@/lib/i18n";
import type { PutAwayProject } from "@/lib/supabase/data";
import { userFacingError } from "@/lib/user-facing-error";

export type ProjectOutcome = { message: string; tone: "success" | "error" };
type Changed = (outcome: ProjectOutcome) => Promise<void>;

/** Rename, archive and delete, for the administrator. The database checks the right again (202612250001). */
export function ProjectMenu({ client, project, unsent, changed }: {
  client: SupabaseClient; project: { id: string; name: string }; /** Records of this project still on this device. */ unsent: number; changed: Changed;
}) {
  const { text } = useLanguage();
  const [busy, setBusy] = useState(false);
  const run = async (request: PromiseLike<{ error: unknown }>, done: string) => {
    setBusy(true);
    try {
      const { error } = await request;
      await changed(error ? { message: userFacingError(error, text), tone: "error" } : { message: done, tone: "success" });
    } finally {
      setBusy(false);
    }
  };
  const waiting = unsent ? text(` ${unsent} not sent yet from this device: open the project and send first.`, ` Op dit apparaat ${unsent === 1 ? "wacht nog 1 registratie" : `wachten nog ${unsent} registraties`}: open het project en verstuur eerst.`) : "";

  const rename = async () => {
    const answer = await askText({ title: text("Rename project", "Projectnaam wijzigen"), action: text("Save", "Opslaan"), fields: [{ label: text("Project name", "Projectnaam"), value: project.name, minimum: 2 }] });
    if (answer && answer[0] !== project.name) await run(client.from("projects").update({ name: answer[0] }).eq("id", project.id).select("id").single(), text("The name has been changed.", "De naam is gewijzigd."));
  };
  const archive = async () => {
    if (!await askConfirm({
      title: text(`Archive ${project.name}?`, `${project.name} archiveren?`),
      note: text("The project leaves this list. Everything is kept and you can restore it below. Scheduled reports stop.", "Het project gaat uit deze lijst. Alles blijft bewaard en je kunt het hieronder terugzetten. Geplande rapporten stoppen.") + waiting,
      action: text("Archive", "Archiveren"),
    })) return;
    await run(client.rpc("archive_project", { p_project_id: project.id }), text(`${project.name} is archived.`, `${project.name} is gearchiveerd.`));
  };
  const remove = async () => {
    const answer = await askText({
      title: text(`Delete ${project.name}?`, `${project.name} verwijderen?`),
      note: text("Nobody can open the project any more, not in the portals either. Shared links and scheduled reports stop. The project code is free for a new project. As administrator you can restore it below.", "Niemand kan het project nog openen, ook niet in de portalen. Gedeelde links en geplande rapporten stoppen. De projectcode komt vrij voor een nieuw project. Als beheerder kun je het hieronder terugzetten.") + waiting,
      action: text("Delete project", "Project verwijderen"),
      danger: true,
      fields: [{ label: text(`Type the project name: ${project.name}`, `Typ de projectnaam: ${project.name}`), minimum: 1 }],
    });
    if (answer) await run(client.rpc("delete_project", { p_project_id: project.id, p_confirm_name: answer[0] }), text(`${project.name} is deleted. You can start a new project.`, `${project.name} is verwijderd. Je kunt een nieuw project beginnen.`));
  };

  return (
    <fieldset className="project-menu" disabled={busy} aria-label={text(`Manage ${project.name}`, `${project.name} beheren`)}>
      <MoreActions label={text("Manage", "Beheren")}>
        <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => void rename()}><Pencil size={15} aria-hidden="true" /> {text("Rename", "Naam wijzigen")}</button>
        <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => void archive()}><Archive size={15} aria-hidden="true" /> {text("Archive", "Archiveren")}</button>
        <button className="ui-button ui-button--danger ui-button--md" type="button" onClick={() => void remove()}><Trash2 size={15} aria-hidden="true" /> {text("Delete", "Verwijderen")}</button>
      </MoreActions>
    </fieldset>
  );
}

/** What is no longer in the list of running projects, with the way back. */
export function PutAwayProjects({ client, projects, online, changed }: { client: SupabaseClient; projects: PutAwayProject[]; online: boolean; changed: Changed }) {
  const { locale, text } = useLanguage();
  const [busyId, setBusyId] = useState("");
  const restore = async (project: PutAwayProject) => {
    setBusyId(project.id);
    try {
      const { data, error } = await client.rpc("restore_project", { p_project_id: project.id });
      await changed(error ? { message: userFacingError(error, text), tone: "error" } : {
        message: text(`${project.name} is back in the list${data === project.code ? "" : ` with code ${data}`}. Turn on scheduled reports and shared links again yourself.`, `${project.name} staat weer in de lijst${data === project.code ? "" : ` met code ${data}`}. Geplande rapporten en gedeelde links zet je zelf weer aan.`),
        tone: "success",
      });
    } finally {
      setBusyId("");
    }
  };
  const state = (project: PutAwayProject) => project.state === "deleted"
    ? text("Deleted", "Verwijderd") + (project.deletedAt ? ` ${new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "America/Paramaribo" }).format(new Date(project.deletedAt))}` : "")
    : project.state === "archived" ? text("Archived", "Gearchiveerd") : text("Completed", "Afgerond");
  return (
    <details className="put-away-projects">
      <summary>{text(`Completed, archived and deleted (${projects.length})`, `Afgerond, gearchiveerd en verwijderd (${projects.length})`)}</summary>
      <ul>
        {projects.map((project) => (
          <li key={project.id}>
            <span><strong>{project.name}</strong><small>{project.code} · {state(project)}</small></span>
            <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={!online || busyId !== ""} aria-label={text(`Restore ${project.name}`, `${project.name} terugzetten`)} onClick={() => void restore(project)}><RotateCcw size={15} aria-hidden="true" /> {text("Restore", "Terugzetten")}</button>
          </li>
        ))}
      </ul>
    </details>
  );
}
