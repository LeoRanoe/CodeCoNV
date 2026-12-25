"use client";

import {
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  CloudSun,
  DatabaseBackup,
  FileCheck2,
  FileText,
  HelpCircle,
  House,
  ListChecks,
  Menu,
  PackageCheck,
  Settings,
  ShieldCheck,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "@/lib/i18n";
import { VisualWalkthrough, type GuideTarget } from "./visual-walkthrough";

const guideStorageKey = "codeco-field-guide-seen-v3";

export type FieldGuideDestination = "today" | "photo" | "inspection" | "finding" | "reports";

type FieldGuideProps = {
  canManage: boolean;
  onOpenDestination: (destination: FieldGuideDestination) => void;
  /** Opens the real screen for a guided-tour step. It must only navigate, never submit anything. */
  onNavigateGuide?: (target: GuideTarget) => void;
  /** Opens the first-use tour by itself once the account is known to be internal (default: yes). */
  autoOpen?: boolean;
};

type GuideTask = {
  id: FieldGuideDestination | "finish";
  icon: LucideIcon;
  title: string;
  summary: string;
  steps: string[];
  action: string;
  destination: FieldGuideDestination;
};

type GuideReferenceSection = {
  icon: LucideIcon;
  title: string;
  summary: string;
  items: Array<{ title: string; copy: string }>;
};

export function FieldGuide({ canManage, onOpenDestination, onNavigateGuide, autoOpen = true }: FieldGuideProps) {
  const { text } = useLanguage();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"tours" | "quick">("tours");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [activeTask, setActiveTask] = useState<GuideTask["id"]>("today");

  useEffect(() => {
    // The first-use tour waits until the account is known to be an internal one: a portal account gets its own tour.
    if (!autoOpen) return;
    let seen = false;
    try {
      seen = window.localStorage.getItem(guideStorageKey) === "yes";
    } catch {
      // The guide still works when private browsing blocks localStorage.
    }
    if (seen) return;
    // The shared dialog manager returns focus to whatever had it, so the Help button must have it.
    const timer = window.setTimeout(() => { triggerRef.current?.focus(); setOpen(true); }, 700);
    return () => window.clearTimeout(timer);
  }, [autoOpen]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Escape is a close like the X: the first-use tour must not come back on the next visit.
      try { window.localStorage.setItem(guideStorageKey, "yes"); } catch { /* private browsing */ }
      setOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const rememberGuide = () => {
    try {
      window.localStorage.setItem(guideStorageKey, "yes");
    } catch {
      // Closing the guide must never depend on browser storage.
    }
  };

  const close = () => {
    rememberGuide();
    setOpen(false);
  };

  const openTask = (destination: FieldGuideDestination) => {
    close();
    onOpenDestination(destination);
  };

  const openGuideTarget = (target: GuideTarget) => {
    close();
    onNavigateGuide?.(target);
  };

  const tasks: GuideTask[] = [
    {
      id: "today",
      icon: CloudSun,
      title: text("Start the workday", "Werkdag starten"),
      summary: text("Choose your project and record how the day starts.", "Kies je project en leg vast hoe de dag begint."),
      steps: [
        text("Check the project and building at the top of the screen.", "Controleer bovenaan het project en het gebouw."),
        text("On Overview, tap Start today. The weather loads by itself; check it and change it if it differs on site.", "Tik bij Overzicht op Werkdag starten. Het weer wordt vanzelf geladen; controleer het en pas het aan als het op de bouw anders is."),
        text("Fill in the working hours, the number of workers expected and the plan for today. Then tap Start daily report centrally.", "Vul de werktijden, het verwachte aantal mensen en de planning voor vandaag in. Tik daarna op Werkdag starten."),
      ],
      action: text("Open overview", "Open overzicht"),
      destination: "today",
    },
    {
      id: "photo",
      icon: Camera,
      title: text("Take a field photo", "Veldfoto maken"),
      summary: text("Take the photo, describe it and save.", "Maak de foto, omschrijf hem en sla op."),
      steps: [
        text("Tap Photo at the bottom of the screen. On a computer, tap Take photo at the top.", "Tik onderaan op Foto. Op een computer tik je bovenaan op Foto maken."),
        text("Choose what the photo is for and add a short description. Then save.", "Kies waarvoor de foto is en schrijf er kort bij wat je ziet. Sla daarna op."),
        text("Tap the photo to mark the spot of the problem on it.", "Tik op de foto om aan te wijzen waar het probleem zit."),
        text("With no signal the photo waits on your phone. It is sent when you are online again.", "Zonder bereik wacht de foto op je telefoon. Hij wordt verstuurd zodra je weer online bent."),
      ],
      action: text("Open camera", "Open camera"),
      destination: "photo",
    },
    {
      id: "inspection",
      icon: ClipboardCheck,
      title: text("Complete an inspection", "Inspectie uitvoeren"),
      summary: text("Work through a checklist point by point.", "Loop een checklist punt voor punt na."),
      steps: [
        text("Open Workspace, choose Inspections and tap New. Choose the checklist and fill in the required fields.", "Open Werkruimte, kies Inspecties en tik op Nieuw. Kies de checklist en vul de verplichte velden in."),
        text("Answer each point, for example Pass, Fail or N/A (not applicable). Write what is wrong when a point fails.", "Beantwoord elk punt, bijvoorbeeld met Akkoord, Niet akkoord of N.v.t. (niet van toepassing). Schrijf erbij wat er mis is als een punt niet akkoord is."),
        text("Add photos where needed, then tap Sign, submit & notify.", "Voeg waar nodig foto’s toe en tik dan op Ondertekenen, indienen & melden."),
      ],
      action: text("Open inspections", "Open inspecties"),
      destination: "inspection",
    },
    {
      id: "finding",
      icon: AlertTriangle,
      title: text("Report a problem", "Probleem melden"),
      summary: text("Keep the problem, its photos and the follow-up in one record.", "Houd het probleem, de foto’s en de opvolging bij elkaar in één registratie."),
      steps: [
        text("Open Workspace, choose Issues and tap New.", "Open Werkruimte, kies Issues en tik op Nieuw."),
        text("Choose the type and priority, then fill in the other fields marked *. Add photos of the problem.", "Kies het type en de prioriteit en vul de andere velden met * in. Voeg foto’s van het probleem toe."),
        text("Name who must fix it and by what date. The issue stays open until the repair has been checked.", "Geef aan wie het moet herstellen en voor welke datum. Het issue blijft open tot het herstel is gecontroleerd."),
      ],
      action: text("Open issues", "Open issues"),
      destination: "finding",
    },
    {
      id: "finish",
      icon: FileCheck2,
      title: text("Finish the day", "Werkdag afronden"),
      summary: text("See what is still missing before you go home.", "Kijk wat nog ontbreekt voordat je naar huis gaat."),
      steps: [
        text("On Overview, open the Day log. Fill in what was done and the plan for tomorrow, then save.", "Open bij Overzicht het Daglog. Vul in wat er is gedaan en de planning voor morgen en sla op."),
        text("Tap Check report on Overview. Tap Fill in next to anything that is missing.", "Tik bij Overzicht op Rapport controleren. Tik op Aanvullen bij wat nog ontbreekt."),
        text("Open Actions to see follow-up that is still open.", "Open Acties om te zien welke opvolging nog open staat."),
      ],
      action: text("Open reports", "Open rapporten"),
      destination: "reports",
    },
  ];
  const selectedTask = tasks.find((task) => task.id === activeTask) ?? tasks[0];
  const SelectedIcon = selectedTask.icon;
  const navigationItems = [
    { icon: House, label: text("Overview", "Overzicht"), copy: text("Today", "Vandaag") },
    { icon: Wrench, label: text("Workspace", "Werkruimte"), copy: text("Do work", "Werk uitvoeren") },
    { icon: Camera, label: text("Photo", "Foto"), copy: text("Direct camera", "Directe camera"), featured: true },
    { icon: ListChecks, label: text("Actions", "Acties"), copy: text("Follow up", "Opvolgen") },
    { icon: Menu, label: text("More", "Meer"), copy: text("All other screens", "Alle andere schermen") },
  ];
  const referenceSections: GuideReferenceSection[] = [
    {
      icon: House,
      title: text("Project, workday and overview", "Project, werkdag en overzicht"),
      summary: text("What you do at the start and end of the day.", "Wat je aan het begin en einde van de dag doet."),
      items: [
        {
          title: text("Project and building", "Project en gebouw"),
          copy: text("The project and building are shown at the top of the screen; tap them to change. Forms ask which building the record belongs to.", "Het project en gebouw staan bovenaan; tik erop om te wisselen. In de formulieren kies je bij welk gebouw de registratie hoort."),
        },
        {
          title: text("Start today", "Werkdag starten"),
          copy: text("Tap Start today on Overview and check the weather and working hours. This starts the daily report.", "Tik bij Overzicht op Werkdag starten en controleer het weer en de werktijden. Daarmee start je het dagrapport."),
        },
        {
          title: text("Overview", "Overzicht"),
          copy: text("Overview shows what was recorded today and what still needs follow-up. Tap an item to open it.", "Overzicht laat zien wat vandaag is vastgelegd en wat nog opvolging nodig heeft. Tik op een punt om het te openen."),
        },
        {
          title: text("Workforce", "Workforce"),
          copy: text("Open Workspace and choose Workforce. Add the people per company and trade, fill in shift and attendance, and sign.", "Open Werkruimte en kies Workforce. Voeg de mensen per bedrijf en vak toe, vul dienst en aanwezigheid in en onderteken."),
        },
        {
          title: text("Day log and report check", "Daglog en rapportcontrole"),
          copy: text("The day log holds the work of the day, delays and the plan for tomorrow. Check report shows what is still missing.", "In het daglog staan het werk van de dag, vertragingen en de planning voor morgen. Rapport controleren laat zien wat nog ontbreekt."),
        },
      ],
    },
    {
      icon: Camera,
      title: text("Photos, folders, offline use and 360°", "Foto’s, mappen, offline gebruik en 360°"),
      summary: text("Taking photos and working without signal.", "Foto’s maken en werken zonder bereik."),
      items: [
        {
          title: text("Direct camera", "Directe camera"),
          copy: text("Tap Photo, take the picture, describe it and save. The photo belongs to the project and building you have open.", "Tik op Foto, maak de foto, omschrijf hem en sla op. De foto hoort bij het project en gebouw dat open staat."),
        },
        {
          title: text("Several photos for one situation", "Meerdere foto’s voor één situatie"),
          copy: text("In an issue, inspection or HSE record (health, safety and environment) you can add up to 12 photos. They stay together in that record.", "In een issue, inspectie of HSE-registratie (veiligheid, gezondheid en milieu) kun je tot 12 foto’s toevoegen. Ze blijven bij die registratie."),
        },
        {
          title: text("Mark the problem on the photo", "Het probleem op de foto aanwijzen"),
          copy: text("Tap the photo, tap the spot and write what is wrong there. You can also draw an arrow or a frame.", "Tik op de foto, tik op de plek en schrijf wat daar mis is. Je kunt ook een pijl of kader tekenen."),
        },
        {
          title: text("Assets & folders", "Middelen & mappen"),
          copy: text("Photos are shown by the day they were taken. For documents and drawings you can make your own folder: open Project Documents and choose Create a folder and upload.", "Foto’s staan op de dag waarop ze zijn gemaakt. Voor documenten en tekeningen kun je een eigen map maken: open Projectdocumenten en kies Map maken en uploaden."),
        },
        {
          title: text("Offline and sending", "Offline en versturen"),
          copy: text("With no signal, new photos wait on your phone and are sent when you are online. If sending fails, tap Send now.", "Zonder bereik wachten nieuwe foto’s op je telefoon en worden ze verstuurd zodra je online bent. Lukt het versturen niet, tik dan op Nu verzenden."),
        },
        {
          title: text("Save mobile data", "Mobiele data besparen"),
          copy: text("Turn on Save mobile data in the photo library to pause automatic sending on a mobile data bundle. Your photos keep their full size.", "Zet in de fotobibliotheek Mobiele data besparen aan om automatisch versturen op een databundel te pauzeren. Je foto’s houden hun volle grootte."),
        },
        {
          title: text("360° images", "360°-beelden"),
          copy: text("In the photo library, tap Upload 360° and choose the file from your 360° camera. You can set its position in a tour.", "Tik in de fotobibliotheek op 360° uploaden en kies het bestand van je 360°-camera. Je kunt de volgorde in een rondgang opgeven."),
        },
      ],
    },
    {
      icon: ClipboardCheck,
      title: text("Inspections and checklists", "Inspecties en checklisten"),
      summary: text("Start, answer and complete an inspection.", "Een inspectie starten, invullen en afronden."),
      items: [
        {
          title: text("Choose a checklist", "Checklist kiezen"),
          copy: text("Open Workspace, choose Inspections and tap New. Pick a checklist; if the one you need is missing, ask your administrator.", "Open Werkruimte, kies Inspecties en tik op Nieuw. Kies een checklist; staat de juiste er niet bij, vraag het je beheerder."),
        },
        {
          title: text("Answering points", "Punten beantwoorden"),
          copy: text("Tap Approve section when every point in that part is good. Check points filled in from the weather before you accept them.", "Tik op Sectie akkoord als alle punten in dat deel goed zijn. Controleer punten die vanuit het weer zijn ingevuld voordat je ze overneemt."),
        },
        {
          title: text("Saving and submitting", "Opslaan en indienen"),
          copy: text("Save draft keeps your answers so you can continue later. Sign, submit & notify completes the inspection; this needs signal.", "Met Concept opslaan bewaar je je antwoorden om later verder te gaan. Met Ondertekenen, indienen & melden rond je de inspectie af; daarvoor heb je bereik nodig."),
        },
        {
          title: text("Failed points", "Afgekeurde punten"),
          copy: text("When you submit, every failed point becomes an issue with its own number. It stays open until the repair has been checked.", "Bij het indienen wordt elk afgekeurd punt een issue met een eigen nummer. Het blijft open tot het herstel is gecontroleerd."),
        },
      ],
    },
    {
      icon: AlertTriangle,
      title: text("Issues, NCR, HSE and actions", "Issues, NCR, HSE en acties"),
      summary: text("Record a problem and see who has to do what.", "Een probleem vastleggen en zien wie wat moet doen."),
      items: [
        {
          title: text("Issue or NCR", "Issue of NCR"),
          copy: text("Use Issues for something that needs follow-up. Use NCR (non-conformance report) when work does not meet the agreed requirement.", "Gebruik Issues voor iets dat opvolging nodig heeft. Gebruik NCR (afwijkingsrapport) als werk niet voldoet aan de afgesproken eis."),
        },
        {
          title: text("Repair and check", "Herstel en controle"),
          copy: text("When the work is fixed, tap Mark repair ready and add a photo. Someone allowed to verify then accepts it or sends it back.", "Is het hersteld, tik dan op Herstel gereedmelden en voeg een foto toe. Iemand die mag verifiëren keurt het goed of stuurt het terug."),
        },
        {
          title: text("Send to an external party without an account", "Stuur naar een externe partij zonder account"),
          copy: text("On the issue, tap More actions, then Send to external party, and send the link by WhatsApp, SMS or email. The receiver can report it ready or report a problem; CODECO still has to check the work.", "Tik bij het issue op Meer acties, dan op Stuur naar externe partij, en stuur de link via WhatsApp, SMS of e-mail. De ontvanger kan gereedmelden of een probleem melden; CODECO moet het werk daarna nog controleren."),
        },
        {
          title: text("HSE", "HSE"),
          copy: text("Open Workspace and choose HSE (health, safety and environment) for an observation. Use HSE incident for an incident or near miss.", "Open Werkruimte en kies HSE (veiligheid, gezondheid en milieu) voor een observatie. Gebruik HSE-incident voor een incident of bijna-ongeval."),
        },
        {
          title: text("Actions", "Acties"),
          copy: text("Actions shows who has to do what and by when. Open an action to update its status.", "Bij Acties zie je wie wat moet doen en voor wanneer. Open een actie om de status bij te werken."),
        },
        {
          title: text("Notifications", "Meldingen"),
          copy: text("Tap the bell to read your notifications. Tap Activate there to also get them on this phone when the app is closed.", "Tik op de bel om je meldingen te lezen. Tik daar op Activeren om ze ook op deze telefoon te krijgen als de app dicht is."),
        },
      ],
    },
    {
      icon: PackageCheck,
      title: text("Other records and tools", "Andere registraties en hulpmiddelen"),
      summary: text("Work, deliveries, tests, delays, notes and agreements.", "Werk, leveringen, testen, vertragingen, notities en afspraken."),
      items: [
        {
          title: text("Work done on site", "Werk op de bouw"),
          copy: text("In Workspace, choose Works ongoing for work still running or Works completed for finished work.", "Kies in de Werkruimte Werkzaamheden gaande voor lopend werk of Werkzaamheden afgerond voor klaar werk."),
        },
        {
          title: text("Materials delivery", "Materiaallevering"),
          copy: text("Choose Materials delivery and record what arrived, how much and in what state.", "Kies Materiaallevering en leg vast wat is aangekomen, hoeveel en in welke staat."),
        },
        {
          title: text("Tests and measurements", "Testen en meetwaarden"),
          copy: text("Write test results and measured values in the day log, under equipment, tests and open risks.", "Noteer testuitslagen en meetwaarden in het daglog, bij materieel, testen en open risico’s."),
        },
        {
          title: text("Delay", "Vertraging"),
          copy: text("Use Project Delay Report, or record the delay in the day log with the cause and hours lost. In the day log the responsible contractor also signs.", "Gebruik het Vertragingsrapport, of leg de vertraging vast in het daglog met de oorzaak en de verloren uren. In het daglog tekent de verantwoordelijke aannemer ook."),
        },
        {
          title: text("Notes and agreements", "Notities en afspraken"),
          copy: text("Calculator & notes is at the bottom of the Workspace. Use Agreements Made to record what was agreed and with whom.", "Rekenmachine & notities staat onderaan in de Werkruimte. Gebruik Gemaakte afspraken om vast te leggen wat is afgesproken en met wie."),
        },
      ],
    },
    {
      icon: FileText,
      title: text("Documents, drawings and exact locations", "Documenten, tekeningen en exacte locaties"),
      summary: text("Find the right document and mark the right spot.", "Het juiste document vinden en de juiste plek aanwijzen."),
      items: [
        {
          title: text("Project documents", "Projectdocumenten"),
          copy: text("Open Project Documents for drawings, specifications, contracts and records such as an RFI (request for information) or WIR (request to inspect work). Check the revision before you use a document.", "Bij Projectdocumenten vind je tekeningen, bestekken, contracten en registraties zoals een RFI (informatievraag) of WIR (keuringsaanvraag). Controleer de revisie voordat je een document gebruikt."),
        },
        {
          title: text("Drawings", "Tekeningen"),
          copy: text("Upload drawings as PDF or image under Project Documents. For a DWG file, also upload a PDF of it so you can place pins.", "Upload tekeningen als PDF of afbeelding bij Projectdocumenten. Upload bij een DWG-bestand ook een PDF ervan, zodat je pins kunt plaatsen."),
        },
        {
          title: text("Pins and markings", "Pins en markeringen"),
          copy: text("In Workspace, open Drawings & pins and tap the exact spot to link a record. You can also add a revision cloud, arrow or text; the original drawing stays unchanged.", "Open in de Werkruimte Tekeningen & pins en tik op de exacte plek om een registratie te koppelen. Je kunt ook een revisiewolk, pijl of tekst zetten; de originele tekening blijft ongewijzigd."),
        },
        {
          title: text("BOQ and progress", "BOQ en voortgang"),
          copy: text("The BOQ (bill of quantities) is under Materials delivery, with the form closed. There you import a CSV file and check the lines before confirming.", "De BOQ (meetstaat) staat onder Materiaallevering, als het formulier dicht is. Daar importeer je een CSV-bestand en controleer je de regels voordat je bevestigt."),
        },
      ],
    },
    {
      icon: FileCheck2,
      title: text("Reports, review and signing", "Rapporten, beoordeling en ondertekening"),
      summary: text("Make a report, have it approved and sign it.", "Een rapport maken, laten goedkeuren en ondertekenen."),
      items: [
        {
          title: text("Report periods", "Rapportperioden"),
          copy: text("Open Reports and choose Daily report, Weekly report or Monthly report. With Create report you pick your own dates.", "Open Rapporten en kies Dagrapport, Weekrapport of Maandrapport. Met Rapport maken kies je zelf de datums."),
        },
        {
          title: text("Choose the content", "Inhoud kiezen"),
          copy: text("Pick a report type and tick the forms you want in it.", "Kies een soort rapport en vink de formulieren aan die erin moeten."),
        },
        {
          title: text("Review and sign", "Beoordelen en ondertekenen"),
          copy: text("A day report is submitted for review and then approved under Review & sign. After that the signing declaration is recorded; an approved day can only be changed through a new revision.", "Een dagrapport wordt ingediend ter beoordeling en daarna goedgekeurd bij Beoordeel en onderteken. Daarna wordt de ondertekenverklaring vastgelegd; een goedgekeurde dag wijzig je alleen via een nieuwe revisie."),
        },
        {
          title: text("Download and sharing", "Downloaden en delen"),
          copy: text("Download the report and send it the way you normally do. A link without an account is for one issue or task, not for the whole project.", "Download het rapport en verstuur het zoals je gewend bent. Een link zonder account geldt voor één issue of taak, niet voor het hele project."),
        },
      ],
    },
    {
      icon: Settings,
      title: text("Settings, management and project setup", "Instellingen, beheer en projectinrichting"),
      summary: canManage
        ? text("What you can set up with your management role.", "Wat je met jouw beheerrol kunt instellen.")
        : text("Some settings are only for administrators.", "Sommige instellingen zijn alleen voor beheerders."),
      items: [
        {
          title: text("Open Management", "Open Beheer"),
          copy: text("Choose Management in the menu. On a phone, tap More first.", "Kies Beheer in het menu. Op een telefoon tik je eerst op Meer."),
        },
        {
          title: text("Users and access", "Gebruikers en toegang"),
          copy: text("Only administrators create accounts and give roles. Your role decides what you can see and do, so never share your account.", "Alleen beheerders maken accounts aan en geven rollen. Je rol bepaalt wat je ziet en mag doen, dus deel je account nooit."),
        },
        {
          title: text("Project rules", "Projectregels"),
          copy: text("Under Team & rules you set things like working hours, deadlines and reminders for the whole project.", "Bij Team & regels stel je onder meer werktijden, deadlines en herinneringen in voor het hele project."),
        },
        {
          title: text("Project setup", "Projectinrichting"),
          copy: text("Add rooms, floors, zones and the parties on the project here. You can then pick them from a list in forms.", "Voeg hier ruimtes, verdiepingen, zones en de partijen van het project toe. Daarna kies je ze in formulieren uit een lijst."),
        },
        {
          title: text("Quality standards", "Kwaliteitsstandaarden"),
          copy: text("Install a ready-made checklist, upload your own or type one with one point per line.", "Installeer een kant-en-klare checklist, upload een eigen lijst of typ er een met één punt per regel."),
        },
        {
          title: text("Account security", "Accountbeveiliging"),
          copy: text("Under Team & rules you can turn on two-step verification with an authenticator app. Sign out when you use a shared phone or computer.", "Bij Team & regels kun je tweestapsverificatie met een authenticator-app aanzetten. Meld je af als je een gedeelde telefoon of computer gebruikt."),
        },
      ],
    },
    {
      icon: DatabaseBackup,
      title: text("Backups, status signals and recovery", "Back-ups, statussignalen en herstel"),
      summary: text("What the signals mean and what to do.", "Wat de signalen betekenen en wat je doet."),
      items: [
        {
          title: text("Saved or waiting", "Opgeslagen of wachtend"),
          copy: text("The status at the top shows whether your work is saved centrally or still waiting on this device. Tap it for offline options.", "De status bovenaan laat zien of je werk centraal is opgeslagen of nog op dit apparaat wacht. Tik erop voor de offline opties."),
        },
        {
          title: text("Automatic backup", "Automatische back-up"),
          copy: text("A backup is made every day. It holds the records and a list of the files, not the photos and documents themselves.", "Elke dag wordt een back-up gemaakt. Daarin staan de registraties en een lijst van de bestanden, niet de foto’s en documenten zelf."),
        },
        {
          title: text("Download and test a backup", "Back-up downloaden en testen"),
          copy: text("Under Backup & continuity an administrator can download a backup and test it. The test overwrites nothing.", "Bij Back-up & continuïteit kan een beheerder een back-up downloaden en testen. De test overschrijft niets."),
        },
        {
          title: text("When there is no signal", "Als er geen bereik is"),
          copy: text("You can still take photos and add new issues, NCRs, HSE records and actions. Inspections and changes to existing records need signal.", "Je kunt nog foto’s maken en nieuwe issues, NCR’s, HSE-registraties en acties toevoegen. Voor inspecties en wijzigingen in bestaande registraties heb je bereik nodig."),
        },
        {
          title: text("Put the app on your phone", "Zet de app op je telefoon"),
          copy: text("Android: open the browser menu and tap Install app or Add to Home screen. iPhone: tap Share, then Add to Home Screen.", "Android: open het menu van de browser en tik op App installeren of Toevoegen aan startscherm. iPhone: tik op Deel en dan op Zet op beginscherm."),
        },
        {
          title: text("When something is red", "Als iets rood is"),
          copy: text("Read the message first. For a photo that was not sent, tap Send now; if it keeps failing, leave it on your phone and tell your administrator the exact message.", "Lees eerst de melding. Is een foto niet verstuurd, tik dan op Nu verzenden; blijft het mislukken, laat hem op je telefoon staan en geef de beheerder de exacte melding."),
        },
        {
          title: text("Signing in again", "Opnieuw aanmelden"),
          copy: text("The app keeps you signed in by itself while you work. If it does ask you to sign in again, do that; work that is waiting stays on this device.", "De app houdt je tijdens het werk vanzelf aangemeld. Vraagt hij toch om opnieuw aan te melden, doe dat dan; werk dat nog wacht blijft op dit apparaat staan."),
        },
      ],
    },
  ];

  return (
    <>
      <button ref={triggerRef} className="field-guide-trigger" type="button" onClick={() => setOpen(true)} aria-label={text("Help: open built-in guide", "Help: open ingebouwde gids")}>
        <HelpCircle size={18} />
        <span>{text("Help", "Help")}</span>
      </button>
      {/* Drawn on the page itself, not inside the header: the header's own layer used to put the
          left edge of the dialog under the sidebar. */}
      {open ? createPortal(
        <div className="field-guide-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
          <section className="field-guide-dialog" role="dialog" aria-modal="true" aria-labelledby="field-guide-title">
            <header>
              <div>
                <h2 id="field-guide-title">{text("What do you want to do?", "Wat wil je nu doen?")}</h2>
              </div>
              <button type="button" onClick={close} aria-label={text("Close guide", "Sluit gids")}><X size={20} /></button>
            </header>

            {onNavigateGuide ? (
              <div className="walk-views" role="group" aria-label={text("Guide view", "Gidsweergave")}>
                <button type="button" aria-pressed={view === "tours"} onClick={() => setView("tours")}>{text("Guided tours", "Rondleidingen")}</button>
                <button type="button" aria-pressed={view === "quick"} onClick={() => setView("quick")}>{text("Quick help and reference", "Snelle hulp en naslag")}</button>
              </div>
            ) : null}

            {onNavigateGuide && view === "tours" ? (
              <VisualWalkthrough audience="supervisor" canManage={canManage} onNavigate={openGuideTarget} onSkip={close} />
            ) : (<>
            <div className="field-guide-body">
              <nav className="field-guide-task-picker" aria-label={text("Guide topics", "Gidsonderwerpen")}>
                {tasks.map((task) => {
                  const Icon = task.icon;
                  return (
                    <button
                      className={task.id === selectedTask.id ? "active" : ""}
                      type="button"
                      aria-pressed={task.id === selectedTask.id}
                      onClick={() => setActiveTask(task.id)}
                      key={task.id}
                    >
                      <span><Icon size={19} /></span>
                      <strong>{task.title}</strong>
                    </button>
                  );
                })}
              </nav>

              <article className="field-guide-task-detail">
                <header>
                  <span><SelectedIcon size={24} /></span>
                  <div><h3>{selectedTask.title}</h3><p>{selectedTask.summary}</p></div>
                </header>
                <ol>
                  {selectedTask.steps.map((step, index) => (
                    <li key={step}><span>{index + 1}</span><p>{step}</p></li>
                  ))}
                </ol>
                <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={() => openTask(selectedTask.destination)}>
                  {selectedTask.action}
                </button>
              </article>
            </div>

            <section className="field-guide-navigation" aria-label={text("Bottom navigation explained", "Uitleg onderste navigatie")}>
              <header><strong>{text("The five buttons at the bottom", "De vijf knoppen onderaan")}</strong></header>
              <div>
                {navigationItems.map((item) => {
                  const Icon = item.icon;
                  return <span className={item.featured ? "featured" : ""} key={item.label}><Icon size={18} /><strong>{item.label}</strong><small>{item.copy}</small></span>;
                })}
              </div>
            </section>

            <details className="field-guide-reference">
              <summary>
                <span><BookOpen size={19} /><span><strong>{text("All functions from A to Z", "Alle functies van A tot Z")}</strong><small>{text("Open the complete in-app manual", "Open de volledige handleiding in de app")}</small></span></span>
                <ChevronDown size={18} />
              </summary>
              <div className="field-guide-reference-sections">
                {referenceSections.map((section) => {
                  const Icon = section.icon;
                  return (
                    <details key={section.title}>
                      <summary>
                        <span><Icon size={18} /><span><strong>{section.title}</strong><small>{section.summary}</small></span></span>
                        <ChevronDown size={17} />
                      </summary>
                      <div className="field-guide-reference-items">
                        {section.items.map((item) => <article key={item.title}><strong>{item.title}</strong><p>{item.copy}</p></article>)}
                      </div>
                    </details>
                  );
                })}
              </div>
            </details>
            </>)}

            <footer>
              <span className="field-guide-automation"><ShieldCheck size={17} /> {text("Automatic: the weather, sending photos that wait, and the daily backup.", "Automatisch: het weer, het versturen van wachtende foto’s en de dagelijkse back-up.")}</span>
              <span className="field-guide-no-typing">{text("Fields marked * must be filled in.", "Velden met een * zijn verplicht.")}</span>
              <button className="ui-button ui-button--secondary ui-button--md" type="button" onClick={close}><CheckCircle2 size={16} /> {text("I understand", "Ik begrijp het")}</button>
            </footer>
          </section>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
