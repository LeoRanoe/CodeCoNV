/**
 * The database writes a notification's title in Dutch when it creates it ("Actie nadert
 * deadline: ACT-2026-0003"). The interface says it in the language it is set to; a title it
 * does not know stays as stored.
 */
export function notificationTitle(stored, text) {
  const exact = {
    "Dagrapport wacht op review": text("Daily report waiting for review", "Dagrapport wacht op beoordeling"),
    "Automatische back-up mislukt": text("Automatic backup failed", "Automatische back-up mislukt"),
    "Voorgestelde correctieve actie ontvangen": text("Proposed repair received", "Voorstel voor herstel ontvangen"),
  };
  if (exact[stored]) return exact[stored];
  const prefixes = [
    ["Urgente HSE-melding ", text("Urgent HSE report ", "Urgente HSE-melding ")],
    ["Actie verlopen: ", text("Action overdue: ", "Actie verlopen: ")],
    ["Actie nadert deadline: ", text("Action due soon: ", "Actie nadert deadline: ")],
    ["Bevinding nadert deadline: ", text("Finding due soon: ", "Bevinding nadert deadline: ")],
    ["Kritieke bevinding ", text("Critical finding ", "Kritieke bevinding ")],
    ["Actie aan jou toegewezen: ", text("Action assigned to you: ", "Actie aan jou toegewezen: ")],
    ["Issue aan jou toegewezen: ", text("Issue assigned to you: ", "Issue aan jou toegewezen: ")],
    ["Inspectie ingepland: ", text("Inspection planned: ", "Inspectie ingepland: ")],
    ["Inspectie bijgewerkt: ", text("Inspection updated: ", "Inspectie bijgewerkt: ")],
    ["Wijzigingsopdracht wacht op goedkeuring: ", text("Change order waiting for approval: ", "Wijzigingsopdracht wacht op goedkeuring: ")],
    ["Report sent: ", text("Report sent: ", "Rapport verzonden: ")],
    ["Document status: ", text("Document status: ", "Documentstatus: ")],
    ["Document released: ", text("Document released: ", "Document vrijgegeven: ")],
    ["Overdue at ", text("Overdue at ", "Te laat bij ")],
    ["Sign-off escalated: ", text("Sign-off overdue: ", "Goedkeuring te laat: ")],
    ["Day not finished: ", text("Day not finished: ", "Dag niet afgerond: ")],
    ["Extern werk gereed voor verificatie", text("Outside work ready for verification", "Extern werk gereed voor verificatie")],
    ["Extern probleem teruggemeld", text("Problem reported from outside", "Extern probleem teruggemeld")],
    ["Portal acknowledge: ", text("Portal, acknowledged: ", "Portaal, bevestigd: ")],
    ["Portal comment: ", text("Portal, comment: ", "Portaal, opmerking: ")],
    ["Portal sign: ", text("Portal, signed: ", "Portaal, ondertekend: ")],
    ["Portal mark complete: ", text("Portal, reported complete: ", "Portaal, gereedgemeld: ")],
    ["Portal respond: ", text("Portal, answered: ", "Portaal, beantwoord: ")],
    ["Portal resubmit: ", text("Portal, answered again: ", "Portaal, opnieuw beantwoord: ")],
    ["Portal submit evidence: ", text("Portal, evidence added: ", "Portaal, bewijs toegevoegd: ")],
    ["Portal request clarification: ", text("Portal, question: ", "Portaal, vraag: ")],
    ["Client portal: new item", text("Client portal: new item", "Portaal opdrachtgever: nieuw item")],
    ["Contractor portal: new item", text("Contractor portal: new item", "Portaal aannemer: nieuw item")],
    ["Client portal: signature requested", text("Client portal: signature requested", "Portaal opdrachtgever: handtekening gevraagd")],
    ["Contractor portal: signature requested", text("Contractor portal: signature requested", "Portaal aannemer: handtekening gevraagd")],
    ["Document review overdue: ", text("Document review overdue: ", "Documentbeoordeling te laat: ")],
    ["Document review: ", text("Document review: ", "Document beoordelen: ")],
    ["Portal item closed", text("Portal item finished", "Portaalitem afgerond")],
    ["Portal item cancelled", text("Portal item cancelled", "Portaalitem geannuleerd")],
    ["Portal item withdrawn", text("Portal item withdrawn", "Portaalitem ingetrokken")],
    ["Portal item overdue", text("Portal item overdue", "Portaalitem te laat")],
    ["Portal item due soon", text("Portal item due soon", "Portaalitem moet bijna klaar zijn")],
    ["Portal answer waiting for review", text("Portal answer waiting for review", "Portaalantwoord wacht op beoordeling")],
    ["Portal update", text("Portal update", "Portaal bijgewerkt")],
    ["Portal approve: ", text("Portal, approved: ", "Portaal, goedgekeurd: ")],
    ["Portal reject: ", text("Portal, rejected: ", "Portaal, afgekeurd: ")],
  ];
  for (const [dutch, shown] of prefixes) if (stored.startsWith(dutch)) return shown + stored.slice(dutch.length);
  return stored;
}

/** The sentence under the title, written by the database in one language. What a person typed stays as typed. */
export function notificationBody(stored, text) {
  const exact = {
    "Sign in to the portal to open it.": text("Sign in to the portal to open it.", "Log in op het portaal om het te openen."),
    "Sign in to the portal to see the update.": text("Sign in to the portal to see the update.", "Log in op het portaal om de wijziging te zien."),
    "Sign in to the portal to see the verification.": text("Sign in to the portal to see the verification.", "Log in op het portaal om de verificatie te zien."),
    "This item is no longer available in the portal.": text("This item is no longer available in the portal.", "Dit item staat niet meer in het portaal."),
    "A new revision is available in the portal.": text("A new revision is available in the portal.", "Er staat een nieuwe revisie in het portaal."),
  };
  if (exact[stored]) return exact[stored];
  const answered = /^(.+) answered in the (client|contractor) portal\.$/.exec(stored);
  if (answered) return text(stored, `${answered[1]} heeft geantwoord in het portaal van de ${answered[2] === "client" ? "opdrachtgever" : "aannemer"}.`);
  const revision = /^Revision (.+) is (available in the portal|waiting for review)\.$/.exec(stored);
  if (revision) return text(stored, revision[2] === "waiting for review" ? `Revisie ${revision[1]} wacht op beoordeling.` : `Revisie ${revision[1]} staat in het portaal.`);
  const overdue = /^Overdue since (\S+ \S+)(?: · waiting for (.+))?$/.exec(stored);
  if (overdue) return text(stored, `Te laat sinds ${overdue[1]}${overdue[2] ? ` · wacht op ${overdue[2]}` : ""}`);
  const waiting = /^(.+) wacht op goedkeuring van de Project Manager\.$/.exec(stored);
  if (waiting) return text(`${waiting[1]} is waiting for approval by the Project Manager.`, stored);
  const sent = /^The scheduled report "(.*)" was sent to (.+) as (.+)\.$/.exec(stored);
  if (sent) return text(stored, `Het geplande rapport "${sent[1]}" is verzonden naar ${sent[2] === "you" ? "jou" : sent[2]} als ${sent[3] === "a file" ? "een bestand" : sent[3]}.`);
  return stored;
}
