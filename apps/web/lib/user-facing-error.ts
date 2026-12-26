/**
 * Turns a failed save into a sentence a supervisor can act on, in the interface language.
 *
 * Database rules raise short English messages with a SQLSTATE code. Business-rule messages
 * (23514) say what is missing, so each one is translated; everything else is described by its
 * category. Raw Postgres/PostgREST/network wording never reaches the screen.
 */

type Translate = (english: string, dutch: string) => string;

const ruleMessages: Record<string, string> = {
  "The PDF service is not available right now": "De PDF-dienst is nu niet bereikbaar; het rapport is niet gemaakt. Probeer het zo opnieuw.",
  "The PDF service is not connected yet": "De PDF-dienst is nog niet aangesloten. Een voorbeeld, een PDF en publiceren werken hier daarom nog niet. Word downloaden werkt wel.",
  "A final corrective measure is required before verification": "Vul eerst de definitieve correctieve maatregel in; daarna kan worden geverifieerd.",
  "A report version must be frozen before approval": "Zet eerst een rapportversie vast; daarna kan het rapport worden goedgekeurd.",
  "Only the administrator can archive, delete or restore a project": "Alleen de beheerder kan een project archiveren, verwijderen of terugzetten.",
  "The typed name is not the name of this project": "De naam klopt niet. Het project is niet verwijderd.",
  "Access already has the requested status": "Deze toegang heeft die status al.",
  "Administrators cannot change their own access status": "Een beheerder kan de eigen toegang niet wijzigen.",
  "An available JPEG, PNG or WebP project image is required": "Kies een beschikbare projectfoto (JPEG, PNG of WebP).",
  "An available PDF, JPEG, PNG or WebP drawing is required": "Kies een beschikbare tekening (PDF, JPEG, PNG of WebP).",
  "At least one building is required": "Kies minimaal één gebouw.",
  "Checklist item is not part of this inspection": "Dit checklistpunt hoort niet bij deze inspectie.",
  "A PIN account is a contractor or client portal account": "Een account met een pincode hoort bij het portaal van een aannemer of de opdrachtgever.",
  "A client account belongs to the client, a contractor account to a contractor": "Een opdrachtgeversaccount hoort bij de opdrachtgever, een aannemersaccount bij een aannemer.",
  "A file that belongs to a record cannot be removed": "Een bestand dat bij een registratie hoort, kan niet worden verwijderd.",
  "A signed document keeps its signature": "Een ondertekend document behoudt zijn handtekening. De wijziging is niet opgeslagen.",
  "A completed inspection keeps its result": "Een afgeronde inspectie behoudt haar resultaat. Plan een herkeuring als het resultaat moet veranderen.",
  "A signed record keeps its signature": "Een ondertekende registratie behoudt haar handtekening. De wijziging is niet opgeslagen.",
  "The recorded response can only change through a formal response": "Dit document is intussen beantwoord. Open het opnieuw en bewerk het vanaf de actuele versie.",
  "The issuer has to sign the document before the recipient": "Het document moet eerst door de uitgever zijn ondertekend.",
  "The recipient cannot be the issuer of the document": "De ontvanger kan niet de uitgever van het document zijn.",
  "This record was changed by someone else": "Dit document is intussen door iemand anders gewijzigd. Open het opnieuw en bewerk het vanaf de actuele versie.",
  "Closed controlled documents cannot be changed": "Een gesloten document kan niet meer worden gewijzigd.",
  "Daily closeout is required": "De dagafsluiting ontbreekt nog; vul eerst het daglog in.",
  "This day report is approved. Start a revision before changing the day": "Dit dagrapport is goedgekeurd. Start eerst een revisie; daarna kan de dag worden gewijzigd.",
  "Drawing must belong to a building": "De tekening moet bij een gebouw horen.",
  "Final findings cannot receive progress updates": "Een afgeronde bevinding kan geen voortgang meer krijgen.",
  "Frozen report version is required": "Zet eerst een rapportversie vast.",
  "Only a signed report can be distributed": "Alleen een ondertekend rapport kan worden verzonden.",
  "Only an active drawing pin can be moved": "Alleen een actieve tekeningpin kan worden verplaatst.",
  "Only suspended access can be reactivated": "Alleen opgeschorte toegang kan opnieuw worden geactiveerd.",
  "Only the latest frozen report version can be signed": "Alleen de nieuwste vastgezette rapportversie kan worden ondertekend.",
  "Only the latest report version can be distributed": "Alleen de nieuwste rapportversie kan worden verzonden.",
  "Project start check is required": "De projectstart ontbreekt nog; start eerst de werkdag.",
  "Report is not available for signing": "Dit rapport kan nu niet worden ondertekend.",
  "Report must be in review before approval": "Zet het rapport eerst in beoordeling; daarna kan het worden goedgekeurd.",
  "Report snapshot checksum is invalid": "De rapportgegevens zijn onderweg gewijzigd. Vernieuw en probeer opnieuw.",
  "Report snapshot does not match the current central report data": "Het rapport is intussen gewijzigd. Vernieuw de pagina en zet de versie opnieuw vast.",
  "Review decision does not match the central report status": "De rapportstatus is intussen gewijzigd. Vernieuw de pagina.",
  "Review version does not belong to this report": "Deze versie hoort niet bij dit rapport.",
  "Revoked access cannot be reactivated": "Ingetrokken toegang kan niet opnieuw worden geactiveerd.",
  "The quality-control signature is required to close an NCR": "Een NCR sluiten vraagt de handtekening van kwaliteitscontrole.",
  "The daily backup check failed": "De dagelijkse back-upcontrole is mislukt.",
  "Too many backup downloads. Try again in an hour": "De exportlimiet is bereikt. Probeer het over een uur opnieuw.",
  "Too many restore tests. Try again later": "De limiet voor hersteltests is bereikt. Probeer het later opnieuw.",
  "The day report has no fixed version": "Dit dagrapport heeft geen vastgezette versie.",
  "The selected media folder does not belong to this project/building": "De gekozen map hoort niet bij dit project of gebouw.",
  // Longer sentences first: a message is matched on how it starts.
  "Not accepted: a delivery of this material group is accepted only after a compliance check that complies": "Niet geaccepteerd: deze materiaalgroep vraagt eerst een controle die aan de specificatie voldoet.",
  "The person who carries out the inspection must be able to manage inspections on this project": "Deze persoon mag in dit project geen inspecties uitvoeren. Kies iemand anders.",
  "Not accepted: the compliance check of this delivery does not comply with the specification": "Niet geaccepteerd: de controle van deze levering voldoet niet aan de specificatie.",
  "This revision already exists; a new revision needs its own revision mark": "Deze revisie bestaat al. Geef de nieuwe revisie een eigen aanduiding.",
  "A contractor is not asked to approve; a submission is not authorisation": "Een aannemer kan niets goedkeuren; indienen is geen goedkeuring.",
  "The checked file is not a revision of the Project Documents register": "Het gecontroleerde bestand staat niet als revisie in Projectdocumenten.",
  "The contractor portal is for a contractor, supplier or consultant": "Het aannemersportaal is voor een aannemer, leverancier of adviseur.",
  "This record is already open for this organisation in the portal": "Deze registratie staat al open voor deze organisatie in het portaal.",
  "This record was already submitted; resubmit it after a return": "Deze registratie is al ingediend. Opnieuw indienen kan nadat ze is teruggestuurd.",
  "A client decision is not reviewed like a contractor response": "Een besluit van de opdrachtgever wordt niet beoordeeld als een reactie van de aannemer.",
  "The position of the signatory is required with a signature": "Vul de functie van de ondertekenaar in.",
  "There is no Supervision review step; a submission is final": "Een inzending is definitief; er volgt geen beoordeling door Supervisie.",
  "The organisation is not an active party of this project": "Deze organisatie is niet actief in dit project.",
  "A transition note of at least 5 characters is required": "Vul een toelichting in van minimaal 5 tekens.",
  "This revision is already released to this organisation": "Deze revisie is al aan deze organisatie vrijgegeven.",
  "A void reason of at least five characters is required": "Vul een reden voor het vervallen in van minimaal 5 tekens.",
  "The contact is not a portal user of this organisation": "Deze contactpersoon heeft geen portaalaccount bij deze organisatie.",
  "Controlled document fields are incomplete or invalid": "Het document is nog niet volledig ingevuld.",
  "An exchange rate needs a positive rate and its date": "Vul een wisselkoers boven nul en de datum ervan in.",
  "Only a failed or waiting delivery can be sent again": "Alleen een mislukte of wachtende verzending kan opnieuw worden verstuurd.",
  "The level is not a floor of this drawing's building": "Deze verdieping hoort niet bij het gebouw van de tekening.",
  "This step is not available in the contractor portal": "Deze stap is niet beschikbaar in het aannemersportaal.",
  "A document release is only withdrawn, never edited": "Een vrijgegeven document kan alleen worden ingetrokken, niet gewijzigd.",
  "Share a document by releasing an approved revision": "Deel een document door een goedgekeurde revisie vrij te geven.",
  "The next responsible person is not on this project": "De volgende verantwoordelijke zit niet in dit project.",
  "Only a document share receives document revisions": "Kies voor documenten een documentdeling.",
  "Only a submittal that does not comply is returned": "Alleen een inzending die niet voldoet kan worden teruggestuurd.",
  "The file is not an available file of this project": "Dit bestand is niet beschikbaar in dit project.",
  "This document has no approved revision to release": "Dit document heeft nog geen goedgekeurde revisie.",
  "This record is waiting for verification by CODECO": "Deze registratie wacht op verificatie door CODECO.",
  "A valid review decision and comment are required": "Kies een besluit en vul een opmerking in.",
  "You already recorded this approval in this round": "Je hebt deze goedkeuring in deze ronde al gegeven.",
  "A file is not an available file of this project": "Een gekozen bestand is niet beschikbaar in dit project.",
  "BOQ import must contain between 1 and 5000 rows": "Een BOQ-import heeft 1 tot 5000 regels.",
  "The organisation is not a party of this project": "Deze organisatie hoort niet bij dit project.",
  "This step is not available in the client portal": "Deze stap is niet beschikbaar in het opdrachtgeversportaal.",
  "A signed record keeps its contractor signature": "Een ondertekende registratie behoudt de handtekening van de aannemer.",
  "Add at least one requirement to the comparison": "Voeg minimaal één eis toe aan de vergelijking.",
  "A checklist requires between 1 and 100 prompts": "Een checklist heeft 1 tot 100 punten.",
  "The client portal is for a client organisation": "Het opdrachtgeversportaal is alleen voor een opdrachtgever.",
  "A reason of at least 5 characters is required": "Vul een reden in van minimaal 5 tekens.",
  "Every BOQ row requires a code and description": "Elke BOQ-regel heeft een code en een omschrijving nodig.",
  "Display name must contain 2 to 120 characters": "De naam heeft 2 tot 120 tekens.",
  "Accept or verify the response before closing": "Accepteer of verifieer eerst de reactie; daarna kan dit worden gesloten.",
  "The building does not belong to this project": "Dit gebouw hoort niet bij dit project.",
  "A checklist requires between 1 and 300 items": "Een checklist heeft 1 tot 300 punten.",
  "Only a current approved revision is released": "Alleen de actuele goedgekeurde revisie kan worden vrijgegeven.",
  "Only a planned inspection can be rescheduled": "Alleen een geplande inspectie kan worden verzet.",
  "Only your own uploaded files can be attached": "Je kunt alleen bestanden toevoegen die je zelf hebt geüpload.",
  "A period report may cover at most 367 days": "Een periode mag maximaal 367 dagen beslaan.",
  "Finding title and description are required": "Vul een titel en een omschrijving in.",
  "Reports are published to the client portal": "Rapporten worden alleen in het opdrachtgeversportaal gepubliceerd.",
  "Only an active drawing pin can be changed": "Alleen een actieve tekeningpin kan worden gewijzigd.",
  "Progress must be 0-100 and include a note": "Vul een voortgang van 0 tot 100 en een toelichting in.",
  "Respondent name and comments are required": "Vul je naam en een opmerking in.",
  "This record is closed to external answers": "Op deze registratie kan niet meer extern worden gereageerd.",
  "Building does not belong to this project": "Dit gebouw hoort niet bij dit project.",
  "The building is not part of this project": "Dit gebouw hoort niet bij dit project.",
  "The follow-up belongs to another project": "Deze opvolging hoort bij een ander project.",
  "The location is not part of this project": "Deze locatie hoort niet bij dit project.",
  "Published inspection template not found": "Dit inspectiesjabloon is niet meer beschikbaar.",
  "The action owner is not on this project": "De gekozen verantwoordelijke zit niet in dit project.",
  "A building is not part of this project": "Een gekozen gebouw hoort niet bij dit project.",
  "A superseded revision keeps its status": "Een vervangen revisie behoudt haar status.",
  "A valid status and reason are required": "Kies een status en vul een reden in.",
  "Day report not found or not accessible": "Dit dagrapport bestaat niet meer, of je mag het niet openen.",
  "Report cannot be submitted from status": "Dit rapport kan in de huidige status niet worden ingediend.",
  "The company belongs to another project": "Dit bedrijf hoort bij een ander project.",
  "The record is not part of this project": "Deze registratie hoort niet bij dit project.",
  "This item does not ask for a signature": "Hiervoor is geen handtekening gevraagd.",
  "A photo is not a file of this project": "Een gekozen foto hoort niet bij dit project.",
  "Choose a result for every requirement": "Kies bij elke eis een resultaat.",
  "Only a returned record is resubmitted": "Alleen een teruggestuurde registratie kan opnieuw worden ingediend.",
  "Report cannot be returned from status": "Dit rapport kan in de huidige status niet worden teruggestuurd.",
  "The attachment is a Word (.docx) file": "De bijlage moet een Word-bestand (.docx) zijn.",
  "This item was not routed for approval": "Dit is niet ter goedkeuring voorgelegd.",
  "Checklist code and name are required": "Vul een code en een naam voor de checklist in.",
  "External response rate limit reached": "Er zijn te veel reacties verstuurd. Probeer het later opnieuw.",
  "Inspection is not editable in status": "Deze inspectie kan in de huidige status niet meer worden gewijzigd.",
  "There is no submitted work to verify": "Er is nog geen ingediend werk om te verifiëren.",
  "A planned date and time is required": "Vul een geplande datum en tijd in.",
  "Every requirement needs a parameter": "Elke eis heeft een onderdeel nodig.",
  "The check is signed by the verifier": "De controle moet door de controleur worden ondertekend.",
  "Evidence file not found in project": "Dit bewijsbestand hoort niet bij dit project.",
  "Say how the comments were resolved": "Beschrijf hoe de opmerkingen zijn verwerkt.",
  "This portal item is no longer open": "Dit staat niet meer open in het portaal.",
  "Add a response, details or a file": "Vul een reactie in of voeg een bestand toe.",
  "Checklist prompts cannot be empty": "Een checklistpunt mag niet leeg zijn.",
  "This release is already withdrawn": "Deze vrijgave is al ingetrokken.",
  "Completion evidence is required": "Voeg bewijs van de uitvoering toe.",
  "The logo is a PNG or JPEG image": "Het logo moet een PNG- of JPEG-afbeelding zijn.",
  "The name has 2 to 60 characters": "De naam heeft 2 tot 60 tekens.",
  "This user is not on the project": "Deze gebruiker zit niet in dit project.",
  "Title and location are required": "Vul een titel en een locatie in.",
  "A decision is already recorded": "Er is al een besluit vastgelegd.",
  "Marker description is required": "Vul een omschrijving bij de markering in.",
  "The delivery is not being sent": "Deze verzending loopt niet.",
  "There is no response to accept": "Er is nog geen reactie om te accepteren.",
  "There is no response to return": "Er is nog geen reactie om terug te sturen.",
  "This photo is no longer active": "Deze foto is niet meer actief.",
  "A transition note is required": "Vul een toelichting in.",
  "An area needs 3 to 200 points": "Een vlak heeft 3 tot 200 punten nodig.",
  "CODECO has accepted this item": "CODECO heeft dit al geaccepteerd.",
  "Describe what is not in order": "Beschrijf wat niet in orde is.",
  "Invalid day report transition": "Deze statuswijziging is vanuit de huidige status niet toegestaan.",
  "Project and date are required": "Kies een project en een datum.",
  "Share link expired or revoked": "Deze link is verlopen of ingetrokken.",
  "A register title is required": "Vul een titel in.",
  "A return names who acts next": "Kies wie na het terugsturen aan zet is.",
  "A written signature must be": "De handtekening kon niet worden gelezen. Teken opnieuw.",
  "Assignment note is required": "Vul een toelichting bij de toewijzing in.",
  "Revision reason is required": "Vul de reden voor de revisie in.",
  "This item is already signed": "Dit is al ondertekend.",
  "This name is already in use": "Deze naam is al in gebruik.",
  "The logo is at most 1.5 MB": "Het logo mag maximaal 1,5 MB zijn.",
  "A void reason is required": "Vul een reden voor het vervallen in.",
  "Invalid action transition": "Deze statuswijziging is vanuit de huidige status niet toegestaan.",
  "Visual capture not found": "Deze foto bestaat niet meer, of je mag haar niet openen.",
  "A PIN has 4 to 8 digits": "De pincode heeft 4 tot 8 cijfers.",
  "Invalid signature image": "De handtekening kon niet worden gelezen. Teken opnieuw.",
  "This item is withdrawn": "Dit is ingetrokken.",
  "A comment is required": "Vul een opmerking in.",
  "Invalid report period": "Kies een geldige periode.",
  "PIN account not found": "Dit pincode-account bestaat niet meer.",
  "Sign in the box first": "Zet eerst een handtekening in het vak.",
  "A reason is required": "Vul een reden in.",
  "BOQ progress must be": "De voortgang is een getal van 0 tot 100.",
  "The text is too long": "De tekst is te lang.",
  "Record not found in": "Deze registratie bestaat niet meer in dit project.",
  "This item is closed": "Dit is al gesloten.",
  "Delivery not found": "Deze levering bestaat niet meer.",
  "Project not found": "Dit project bestaat niet meer, of je hebt er geen toegang toe.",
  "Title is required": "Vul een titel in.",
  "A project with this code already exists": "Er bestaat al een project met deze code. Gebruik een andere code.",
  "This project has no settings yet. Ask the CODECO administrator": "Dit project heeft nog geen instellingen. Vraag het de CODECO-beheerder.",
  "Nothing was saved. Changing this needs the right to set up the project": "Er is niets opgeslagen. Wijzigen vraagt het recht om het project in te richten.",
  "The access of this person was changed in the meantime": "De toegang van deze persoon is intussen gewijzigd. Laad de pagina opnieuw en probeer het nog eens.",
  "Action not found": "Deze actie bestaat niet meer, of je mag haar niet openen.",
  "File not found": "Dit bestand bestaat niet meer.",
  // Sign-in service: password and two-step code.
  "Invalid TOTP code entered": "Deze code klopt niet. Vul de nieuwste code uit de app in.",
  "New password should be different from the old password": "Kies een ander wachtwoord dan het huidige.",
  "Password should be at least": "Dit wachtwoord is te kort.",
  "Password should contain at least": "Dit wachtwoord mist een verplicht soort teken.",
  "Password is known to be weak": "Dit wachtwoord is te makkelijk te raden. Kies een ander.",
  // Raised in the browser: files, location, clipboard, drawings.
  "Choose a non-empty document up to 25 MB": "Kies een document met inhoud van maximaal 25 MB.",
  "Only PDF or plain text sources are supported": "Alleen pdf- en tekstbestanden worden ondersteund.",
  "This file contains binary data, not plain text": "Dit bestand bevat geen leesbare tekst.",
  "Text source is empty or too large. Split it first": "Het tekstbestand is leeg of te groot. Splits het eerst.",
  "This file is not a PDF document": "Dit bestand is geen pdf.",
  "This is not a Word file": "Dit is geen Word-bestand.",
  "The selected file is not a supported image": "Dit bestand is geen ondersteunde afbeelding.",
  "The report could not be prepared": "Het rapport kon niet worden gemaakt.",
  "Clipboard unavailable. Select and copy the text manually": "Kopiëren lukt niet in deze browser. Selecteer en kopieer de tekst zelf.",
  "Location unavailable. Enter the coordinates": "Locatie niet beschikbaar. Vul de coördinaten in.",
  "Location timed out. Enter the coordinates": "Locatie bepalen duurde te lang. Vul de coördinaten in.",
  "Location coordinates were invalid. Enter them manually": "De coördinaten kloppen niet. Vul ze zelf in.",
  "Location could not be read. Enter the coordinates": "De locatie kon niet worden bepaald. Vul de coördinaten in.",
  "Complete the dialog before confirming": "Vul het venster in voordat je bevestigt.",
  "Sign in before saving this pin": "Meld je aan voordat je deze pin opslaat.",
  "The signed-in account changed": "Er is intussen een ander account aangemeld. Meld je opnieuw aan en probeer het nog eens.",
  "Drawing canvas is unavailable": "De tekening kan in deze browser niet worden getoond.",
};

/** Rules that name what is missing after the colon. The field names stay as the form writes them. */
const detailedRules: Array<[string, string]> = [
  ["Complete the form before submitting: ", "Vul het formulier aan voordat je indient: "],
  ["Complete the inspection before it is completed: ", "Vul de inspectie aan voordat je haar afrondt: "],
  ["Complete the restricted HSE fields: ", "Vul de afgeschermde HSE-velden in: "],
  ["Choose before the checklist starts: ", "Kies eerst, voordat de checklist start: "],
  ["The form cannot be saved: ", "Het formulier kan niet worden opgeslagen: "],
];

/** What the account routes under app/api/admin and the browser code of this app answer in Dutch; the screen may be English. */
const dutchMessages: Record<string, string> = {
  "Aanmelden is vereist.": "Sign in first.",
  "Je sessie is verlopen.": "Your session has expired.",
  "De beveiligingslimiet kon niet worden gecontroleerd.": "The security limit could not be checked.",
  "Accountbeheer is niet geconfigureerd.": "Account management is not configured.",
  "Te veel wijzigingen aan accounts. Probeer het later opnieuw.": "Too many account changes. Try again later.",
  "Controleer de gegevens.": "Check the details.",
  "Controleer de pincode.": "Check the PIN.",
  "Alleen een beheerder kan portaalaccounts aanmaken.": "Only an administrator can create portal accounts.",
  "Alleen een beheerder kan een pincode wijzigen.": "Only an administrator can change a PIN.",
  "De pincode kon niet worden gewijzigd.": "The PIN could not be changed.",
  "Bevestig eerst je eigen tweestapsverificatie.": "Confirm your own two-step verification first.",
  "Je kunt de tweestapsverificatie van deze persoon niet resetten.": "You cannot reset the two-step verification of this person.",
  "De tweestapsverificatie kon niet worden gereset.": "Two-step verification could not be reset.",
  "Deze persoon heeft geen tweestapsverificatie ingesteld.": "This person has not set up two-step verification.",
  "De pincode heeft 4 tot 8 cijfers.": "The PIN has 4 to 8 digits.",
  "De naam heeft minimaal 2 tekens.": "The name has at least 2 characters.",
  "De naam heeft maximaal 60 tekens.": "The name has at most 60 characters.",
  "Kies de organisatie.": "Choose the organization.",
  "Kies een portaalrol.": "Choose a portal role.",
  "Het account kon niet worden aangemaakt.": "The account could not be created.",
  "Deze naam is al in gebruik. Kies een andere naam.": "This name is already in use. Choose another name.",
  "Het account is niet aangemaakt. Controleer project, organisatie en rol.": "The account was not created. Check project, organization and role.",
  "De beveiligde rechtenservice is niet geconfigureerd.": "The access service is not configured.",
  "Controleer de rechtenwijziging.": "Check the access change.",
  "Alleen de eigenaar of organisatiebeheerder kan projectrechten aanpassen.": "Only the owner or an organization administrator can change project rights.",
  "Te veel rechtenwijzigingen. Probeer het later opnieuw.": "Too many access changes. Try again later.",
  "Het project behoort niet tot deze organisatie.": "The project does not belong to this organization.",
  "De geselecteerde projectrol bestaat niet of is niet actief.": "The selected project role does not exist or is not active.",
  "Deze gebruiker heeft geen toegang tot het geselecteerde project.": "This user has no access to the selected project.",
  "De huidige projectrol kon niet worden gecontroleerd.": "The current project role could not be checked.",
  "Deze account heeft een afwijkende rolconfiguratie. Herstel deze eerst onder databasebeheer.": "This account has an irregular role configuration. Correct it in database management first.",
  "De projectrol kon niet veilig worden aangepast.": "The project role could not be changed.",
  "De rechtenwijziging is teruggedraaid omdat de auditregel niet kon worden opgeslagen.": "The access change was reversed because the audit entry could not be saved.",
  "De beveiligde uitnodigingsservice is niet geconfigureerd.": "The invitation service is not configured.",
  "Controleer de uitnodigingsgegevens.": "Check the invitation details.",
  "Alleen een organisatiebeheerder kan accounts uitnodigen.": "Only an organization administrator can invite accounts.",
  "De beveiligde uitnodigingslimiet kon niet worden gecontroleerd.": "The invitation limit could not be checked.",
  "Er zijn te veel uitnodigingen verstuurd. Probeer het over een uur opnieuw.": "Too many invitations were sent. Try again in an hour.",
  "De geselecteerde rol bestaat niet.": "The selected role does not exist.",
  "Kies een project voor deze projectrol.": "Choose a project for this project role.",
  "Een organisatierol kan niet aan één project worden beperkt.": "An organization role cannot be limited to one project.",
  "Ongeldige organisatie voor de back-upcontrole.": "Invalid organization for the backup check.",
  "Geen toegang tot deze organisatie.": "No access to this organization.",
  "Back-upbeheer is niet toegestaan.": "You are not allowed to manage backups.",
  "De private back-upopslag is niet geconfigureerd.": "The private backup storage is not configured.",
  "Voor dit e-mailadres bestaat al een account.": "An account already exists for this email address.",
  "De uitnodigingsmail kon niet worden verzonden.": "The invitation email could not be sent.",
  "De uitnodiging kon niet worden verzonden.": "The invitation could not be sent.",
  "Het account is niet aangemaakt omdat de projectrechten niet konden worden vastgelegd.": "The account was not created because the project rights could not be saved.",
  // The file store, dictation, weather and notifications.
  "Alleen de uploader kan deze upload afronden.": "Only the person who started this upload can finish it.",
  "Controleer het bestandstype en de bestandsgegevens.": "Check the file type and the file details.",
  "De Blob-locatie hoort niet bij deze upload.": "The stored file does not belong to this upload. Upload it again.",
  "De bestaande upload kon niet worden hervat.": "The earlier upload could not be continued. Upload the file again.",
  "De bestandsinhoud is niet gevonden.": "The contents of this file were not found.",
  "De geplande rapporten konden niet worden verwerkt.": "The scheduled reports could not be processed.",
  "De geplande taak is niet geconfigureerd.": "The scheduled task is not configured.",
  "De geselecteerde map hoort niet bij dit project of gebouw.": "The chosen folder does not belong to this project or building.",
  "De opgeslagen bestandsinhoud komt niet overeen met de checksum van dit apparaat. Upload het bestand opnieuw.": "The stored file differs from the one on this device. Upload the file again.",
  "De private beeldopslag is nog niet gekoppeld.": "The file storage is not connected yet.",
  "De pushbeveiligingslimiet kon niet worden gecontroleerd.": "The limit for push notifications could not be checked.",
  "De upload-ID hoort bij andere bestandsgegevens.": "This upload belongs to another file. Upload the file again.",
  "De upload-checksum wijkt af van de reservering.": "The file changed during the upload. Upload it again.",
  "De uploadbevestiging is ongeldig.": "The upload could not be confirmed. Upload the file again.",
  "De uploadlimiet is bereikt. Probeer het later opnieuw.": "The upload limit has been reached. Try again later.",
  "De weerbeveiligingslimiet kon niet worden gecontroleerd.": "The limit for weather requests could not be checked.",
  "Deze upload kan niet meer worden afgerond.": "This upload can no longer be finished. Upload the file again.",
  "Deze upload kan niet veilig worden hervat.": "This upload cannot be continued. Upload the file again.",
  "Dicteren is even niet beschikbaar.": "Dictation is not available right now.",
  "Dit bestand staat niet in de gekoppelde Vercel Blob-store.": "This file is not in the connected file storage.",
  "Geen bruikbare opname ontvangen.": "No usable recording was received.",
  "Geen toegang tot dit project.": "No access to this project.",
  "Het actuele weer kon niet automatisch worden geladen. Controleer het handmatig.": "The current weather could not be loaded. Check it yourself.",
  "Het bestand bestaat niet of is niet toegankelijk.": "This file does not exist or you have no access to it.",
  "Het geselecteerde gebouw hoort niet bij dit project.": "The chosen building does not belong to this project.",
  "Je bestandsrecht voor dit project is ingetrokken.": "Your right to use files in this project was withdrawn.",
  "Je hebt geen bestandsrecht voor dit project.": "You have no right to use files in this project.",
  "Je hebt geen toegang tot dit project.": "You have no access to this project.",
  "Kies een geldige projectlocatie.": "Choose a valid project location.",
  "Ongeldig bestand-ID.": "This file link is not valid.",
  "Ongeldig project voor meldingen.": "This project cannot be used for notifications.",
  "Ongeldige geplande taak.": "This scheduled task is not valid.",
  "Ongeldige pushprovider.": "This push service is not supported.",
  "Ongeldige pushregistratie.": "This push registration is not valid.",
  "Organisaties konden niet worden geladen.": "The organizations could not be loaded.",
  "Te veel dicteerverzoeken. Probeer het over een paar minuten opnieuw.": "Too many dictation requests. Try again in a few minutes.",
  "Te veel meldingsverzoeken. De geplande taak probeert automatisch opnieuw.": "Too many notification requests. They are tried again automatically.",
  "Te veel pushregistraties. Probeer het later opnieuw.": "Too many push registrations. Try again later.",
  "Te veel weerverzoeken. Probeer het later opnieuw.": "Too many weather requests. Try again later.",
  "Uploaden is nu niet beschikbaar; je foto blijft op dit apparaat.": "Uploading is not available right now. Your photo stays on this device.",
  "Vercel Blob bevestigde niet dezelfde bestandsinhoud en metadata.": "The stored file could not be confirmed. Upload the file again.",
  // Raised in the browser: storage on the device, push notifications, uploads.
  "Kopiëren wordt niet ondersteund door deze browser.": "This browser does not support copying.",
  "Het CSV-bestand is te groot (maximaal 5 MB).": "The CSV file is too large (5 MB at most).",
  "De pushsleutel is nog niet geconfigureerd.": "The push key is not configured yet.",
  "Deze browser ondersteunt geen pushmeldingen.": "This browser does not support push notifications.",
  "Installeer de app eerst op het beginscherm.": "Install the app on the home screen first.",
  "Pushmeldingen zijn niet toegestaan in deze browser.": "Push notifications are not allowed in this browser.",
  "De serviceworker is niet beschikbaar. Herlaad de app en probeer opnieuw.": "The app is not ready for notifications yet. Reload it and try again.",
  "Het apparaat gaf geen volledige pushregistratie terug.": "The device did not return a complete push registration.",
  "De server voor pushmeldingen is nog niet volledig geconfigureerd.": "Push notifications are not fully configured on the server yet.",
  "De pushregistratie is opgeslagen, maar de verificatiemelding kon niet worden bezorgd. Controleer of het VAPID-sleutelpaar bij elkaar hoort.": "The push registration is saved, but the test notification could not be delivered. Check that the VAPID keys belong together.",
  "Uitkomst is te groot of ongeldig.": "The result is too large or invalid.",
  "Te veel geneste haakjes of tekens.": "Too many nested brackets or signs.",
  "Ontbrekend sluithaakje.": "A closing bracket is missing.",
  "Ongeldige berekening.": "This calculation is not valid.",
  "Delen door nul is niet toegestaan.": "Dividing by zero is not possible.",
  "Berekening is te lang.": "The calculation is too long.",
  "Ongeldige spatie in een getal.": "There is a space inside a number.",
  "Offline opslag wordt niet ondersteund door deze browser.": "This browser does not support offline storage.",
  "Offline opslag is geblokkeerd. Sluit andere app-tabbladen en probeer opnieuw.": "Offline storage is blocked. Close other tabs of this app and try again.",
  "Offline opslag kon niet worden geopend.": "Offline storage could not be opened.",
  "Offline werk kan alleen worden opgeslagen terwijl je bent aangemeld.": "Offline work can only be saved while you are signed in.",
  "Offline gegevens konden niet worden opgeslagen.": "The data could not be saved on this device.",
  "Offline gegevens konden niet worden gelezen.": "The data on this device could not be read.",
  "Offline gegeven kon niet worden verwijderd.": "The item could not be removed from this device.",
  "Offline gegevens konden niet worden gewist.": "The data on this device could not be cleared.",
  "De bijbehorende registratie wacht nog op verzending.": "Its record is still waiting to be sent.",
  "De bijbehorende registratie is nog niet aangemaakt.": "Its record has not been created yet.",
  "De upload duurde te lang. Probeer opnieuw.": "The upload took too long. Try again.",
  "De verbinding met Vercel Blob is tijdens de upload verbroken.": "The connection was lost during the upload. Try again.",
  "De upload is afgebroken.": "The upload was cancelled.",
  "De beveiligde upload-URL ontbreekt.": "The upload could not be started. Try again.",
  "Pushregistratie kon niet worden opgeslagen.": "Notifications could not be turned on for this device.",
  "Synchronisatie mislukt.": "Sending failed.",
};

function codeOf(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "";
}

function messageOf(error: unknown) {
  if (error instanceof Error) return error.message;
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === "string" ? message : "";
}

/** `fallback` replaces "Saving did not work" where nothing was being saved, such as loading a drawing. */
export function userFacingError(error: unknown, text: Translate, fallback?: string) {
  const message = messageOf(error).trim();
  const code = codeOf(error);

  const detailed = detailedRules.find(([english]) => message.startsWith(english));
  if (detailed) return text(message, `${detailed[1]}${message.slice(detailed[0].length)}`);
  const rule = Object.keys(ruleMessages).find((english) => message.startsWith(english));
  const sentence = message.endsWith(".") ? message : `${message}.`;
  if (rule) return text(sentence, ruleMessages[rule]);
  if (dutchMessages[message]) return text(dutchMessages[message], message);
  if ((error as { name?: unknown } | null)?.name === "QuotaExceededError") {
    return text("This device is full. Free up some space and save again.", "Dit apparaat is vol. Maak ruimte vrij en sla opnieuw op.");
  }
  if (/^Invalid finding transition/i.test(message)) {
    return text("This status change is not allowed from the current status.", "Deze statuswijziging is vanuit de huidige status niet toegestaan.");
  }

  const technical = /[_{}]|SQL|PGRST|relation |column |violates|duplicate key|null value|invalid input/i.test(message);
  // A business rule without a translation still says what is wrong; the general sentence alone leaves someone guessing.
  if (["22023", "23514", "55000", "P0001"].includes(code) && message && !technical) {
    return text(sentence, `Niet opgeslagen. De server meldt: ${message}`);
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    if (fallback) return `${fallback} ${text("There is no connection.", "Er is geen verbinding.")}`;
    return text("No connection. Your input is still in the form; try again once you are online.", "Geen verbinding. Je invoer staat nog in het formulier; probeer opnieuw zodra je online bent.");
  }
  if (/failed to fetch|network|load failed|timeout|ECONN/i.test(message)) {
    if (fallback) return `${fallback} ${text("The server cannot be reached.", "De server is niet bereikbaar.")}`;
    return text("The server cannot be reached. Nothing was marked as saved; try again.", "De server is niet bereikbaar. Er is niets als opgeslagen gemarkeerd; probeer opnieuw.");
  }
  if (code === "42501" || /permission|not allowed|may not|only a|only an/i.test(message)) {
    return text("You do not have permission for this action in this project.", "Je hebt in dit project geen recht voor deze handeling.");
  }
  if (code === "28000" || /JWT|session|authentication required/i.test(message)) {
    return text("Your session has expired. Sign in again; your input is still in the form.", "Je sessie is verlopen. Meld je opnieuw aan; je invoer staat nog in het formulier.");
  }
  if (code === "P0002" || code === "PGRST116") {
    // The database answers "not found" both for a removed row and for a row the role may see but not
    // change, so the sentence has to hold for both.
    return text("This record was removed, or your role cannot change it.", "Deze registratie is verwijderd, of je rol mag haar niet wijzigen.");
  }
  if (code === "23505") {
    return text("This already exists. Refresh to see the current version.", "Dit bestaat al. Vernieuw om de actuele versie te zien.");
  }
  if (code === "23503") {
    return text("A linked record no longer exists. Refresh and choose again.", "Een gekoppelde registratie bestaat niet meer. Vernieuw en kies opnieuw.");
  }
  if (code === "22023" || code === "22001" || code === "22007" || code === "23514") {
    return text("Some input does not meet the requirements. Check the highlighted fields and try again.", "Een deel van de invoer voldoet niet aan de eisen. Controleer de velden en probeer opnieuw.");
  }
  // A sentence this app wrote itself (Dutch, no technical markers) may be shown as it is.
  if (message && !technical && /[a-z]{3}/.test(message) && !code) {
    return message;
  }
  return fallback ?? text("Saving did not work. Nothing was marked as saved; try again.", "Opslaan is niet gelukt. Er is niets als opgeslagen gemarkeerd; probeer opnieuw.");
}
