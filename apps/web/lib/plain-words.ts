/** One line in plain words under a name, for somebody who does not know the building terms. [English, Dutch] */
const plainWords = {
  overview: ["How the project stands today", "Zo staat het project er vandaag voor"],
  workspace: ["Choose what you want to record or look up", "Kies wat je wilt vastleggen of opzoeken"],
  actions: ["What still has to be done, and by whom", "Wat er nog moet gebeuren, en door wie"],
  "rapid-verify": ["Check whether the work matches the drawing and the specification", "Controleer of het werk klopt met de tekening en het bestek"],
  documents: ["Drawings, contracts and other files", "Tekeningen, contracten en andere bestanden"],
  records: ["Everything that was filled in, and all photos", "Alles wat al is ingevuld, en alle foto's"],
  reports: ["Make a daily, weekly or monthly report", "Maak een dag-, week- of maandrapport"],
  "contractor-portal": ["What the contractor sees and answers", "Wat de aannemer ziet en beantwoordt"],
  "client-portal": ["What the client sees and approves", "Wat de opdrachtgever ziet en goedkeurt"],
  management: ["The people, buildings and settings of this project", "De mensen, gebouwen en instellingen van dit project"],

  photos: ["All photos of the site", "Alle foto's van de bouw"],
  "works-ongoing": ["Which work is going on now", "Welk werk nu bezig is"],
  "works-completed": ["Which work is finished", "Welk werk klaar is"],
  workforce: ["Headcount per day and building", "Bezetting per dag en gebouw"],
  "delay-report": ["Work that will be finished later", "Werk dat later klaar is"],
  issues: ["Report a problem on site", "Meld een probleem op de bouw"],
  hse: ["Is the work done safely?", "Wordt er veilig gewerkt?"],
  "materials-delivery": ["What was delivered, and is it right?", "Wat is geleverd, en klopt het?"],
  inspections: ["Check work with a list of questions", "Controleer werk met een vragenlijst"],
  "technical-instructions": ["A written order to the contractor", "Schriftelijke opdracht aan de aannemer"],
  "change-order": ["Extra or different work, with its cost", "Extra of ander werk, met de kosten"],
  ncr: ["Work that does not meet the requirements", "Werk dat niet aan de eisen voldoet"],
  "lessons-learned": ["What we do better next time", "Wat we de volgende keer beter doen"],
  "hse-incident": ["Report an accident or a near miss", "Meld een ongeval of bijna-ongeval"],
  "agreements-made": ["What was agreed, and with whom", "Wat is afgesproken, en met wie"],

  "day-log": ["What was done today", "Wat er vandaag is gedaan"],
  delays: ["Work that stood still, and why", "Werk dat stillag, en waarom"],
  registers: ["All official documents of this project", "Alle officiële documenten van dit project"],
  visual: ["Mark a problem on a photo", "Wijs een probleem aan op een foto"],
  drawings: ["Open a drawing and see the places marked on it", "Open een tekening en zie de aangewezen plekken"],
  tools: ["Calculate quantities and keep notes", "Reken hoeveelheden uit en maak notities"],
  assets: ["All files and records together", "Alle bestanden en registraties bij elkaar"],
} as const satisfies Record<string, readonly [string, string]>;

export type PlainWordKey = keyof typeof plainWords;

export const plainWord = (key: PlainWordKey, text: (en: string, nl: string) => string) => text(plainWords[key][0], plainWords[key][1]);
