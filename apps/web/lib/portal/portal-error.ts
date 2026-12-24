import { userFacingError } from "@/lib/user-facing-error";

/** What respond_in_portal, sign_in_portal, review_portal_share and share_to_portal answer when they refuse a step. */
const portalMessages: Record<string, string> = {
  "A comment is required": "Een opmerking is verplicht.",
  "A decision is already recorded": "Er is al een besluit vastgelegd.",
  "A reason is required": "Een reden is verplicht.",
  "Accept or verify the response before closing": "Accepteer of verifieer de reactie eerst; daarna kan het item worden gesloten.",
  "Add a response, details or a file": "Vul een reactie in of voeg een bestand toe.",
  "Approval needs the client approver role": "Goedkeuren kan alleen met de rol goedkeurder van de opdrachtgever.",
  "CODECO has accepted this item": "CODECO heeft dit item geaccepteerd.",
  "Only your own uploaded files can be attached": "Je kunt alleen bestanden toevoegen die je zelf hebt geüpload.",
  "Sign in the box first": "Teken eerst in het vak.",
  "There is no response to accept": "Er is geen reactie om te accepteren.",
  "There is no response to return": "Er is geen reactie om terug te sturen.",
  "There is no submitted work to verify": "Er is geen ingediend werk om te verifiëren.",
  "This item is already signed": "Dit item is al ondertekend.",
  "This item is closed": "Dit item is gesloten.",
  "This item is withdrawn": "Dit item is ingetrokken.",
  "Your portal role can view only": "Je portaalrol kan alleen bekijken.",
  "Your portal role is read-only": "Je portaalrol kan alleen bekijken.",
};

export function portalError(error: unknown, text: (english: string, dutch: string) => string) {
  const message = String((error as { message?: unknown } | null)?.message ?? "").trim();
  return portalMessages[message] ? text(`${message}.`, portalMessages[message]) : userFacingError(error, text);
}
