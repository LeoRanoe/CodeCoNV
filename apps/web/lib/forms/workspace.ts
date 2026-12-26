import { z } from "zod";
import { settlePlurals } from "../plural.mjs";

/**
 * Creating a project under a code that exists answers with the existing one. Only a creation that stopped halfway (or
 * whose settings were never written) is finished then; a project in use keeps its rules.
 */
export const projectCodeInUse = (created: boolean, settings: { configuration_status: string; version: number } | null) =>
  !created && settings?.configuration_status !== "setup" && settings?.version !== 1;

export function createAuthSchema(language: "en" | "nl" = "en") {
  const text = (english: string, dutch: string) => language === "en" ? english : dutch;
  return z.object({
    email: z.email(text("Enter a valid email address", "Vul een geldig e-mailadres in")),
    password: z.string().min(8, text("Use at least 8 characters", "Gebruik minimaal 8 tekens")).max(128),
  });
}

export const authSchema = createAuthSchema();

export type AuthAnswers = z.infer<typeof authSchema>;

export function createPasswordSetupSchema(language: "en" | "nl" = "en") {
  const text = (english: string, dutch: string) => language === "en" ? english : dutch;
  return z.object({
  password: z.string()
    .min(12, text("Use at least 12 characters", "Gebruik minimaal 12 tekens"))
    .max(128)
    .regex(/[a-z]/, text("Use at least one lowercase letter", "Gebruik minimaal één kleine letter"))
    .regex(/[A-Z]/, text("Use at least one uppercase letter", "Gebruik minimaal één hoofdletter"))
    .regex(/[0-9]/, text("Use at least one number", "Gebruik minimaal één cijfer")),
  passwordConfirmation: z.string().min(12, text("Repeat the password", "Herhaal het wachtwoord")),
  }).refine((answers) => answers.password === answers.passwordConfirmation, {
  message: text("The passwords do not match", "De wachtwoorden zijn niet gelijk"),
  path: ["passwordConfirmation"],
  });
}

export const passwordSetupSchema = createPasswordSetupSchema();

export type PasswordSetupAnswers = z.infer<typeof passwordSetupSchema>;

export function createOrganizationSetupSchema(language: "en" | "nl" = "en") {
  const text = (english: string, dutch: string) => language === "en" ? english : dutch;
  return z.object({
    displayName: z.string().trim().min(2, text("Enter your name", "Vul je naam in")).max(120),
    organizationName: z.string().trim().min(2).max(160),
    organizationSlug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, text("Use lowercase letters, numbers and hyphens", "Gebruik kleine letters, cijfers en streepjes")),
  });
}

export const organizationSetupSchema = createOrganizationSetupSchema();

export type OrganizationSetupAnswers = z.infer<typeof organizationSetupSchema>;

export function createProjectSetupSchema(language: "en" | "nl" = "en") {
  const text = (english: string, dutch: string) => language === "en" ? english : dutch;
  // Every field names itself: the message is also shown above the button, away from its field.
  const required = (minimum: number, maximum: number, english: string, dutch: string) => z.string().trim()
    .min(minimum, settlePlurals(text(`${english}: enter at least ${minimum} character(s)`, `${dutch}: vul minimaal ${minimum} teken(s) in`)))
    .max(maximum, text(`${english}: use at most ${maximum} characters`, `${dutch}: gebruik maximaal ${maximum} tekens`));
  const wholeNumber = (english: string, dutch: string, minimum: number, maximum: number) => {
    const message = text(`${english}: enter a whole number from ${minimum} to ${maximum}`, `${dutch}: vul een heel getal van ${minimum} tot ${maximum} in`);
    return z.number(message).int(message).min(minimum, message).max(maximum, message);
  };
  return z.object({
    code: required(2, 40, "Project code", "Projectcode"),
    name: required(2, 180, "Project name", "Projectnaam"),
    location: required(2, 180, "Location", "Locatie"),
    clientName: required(2, 180, "Client", "Opdrachtgever"),
    buildingCode: required(1, 40, "Building code", "Gebouwcode"),
    buildingName: required(2, 160, "Building name", "Gebouwnaam"),
    additionalBuildings: z.string().max(4000),
    locationLevels: z.string().max(4000),
    contractorName: required(2, 180, "Main contractor", "Hoofdaannemer"),
    defaultLanguage: z.enum(["en", "nl"]),
    shiftStart: z.string().regex(/^\d{2}:\d{2}$/, text("Shift start: use hh:mm", "Start werktijd: gebruik uu:mm")),
    shiftEnd: z.string().regex(/^\d{2}:\d{2}$/, text("Shift end: use hh:mm", "Einde werktijd: gebruik uu:mm")),
    reportPrefix: required(1, 12, "Report prefix", "Rapportprefix"),
    requiredLocationDepth: z.enum(["building", "floor", "room", "element"]),
    disciplines: required(2, 4000, "Workforce disciplines", "Workforce-disciplines"),
    lowDeadlineDays: wholeNumber("Low severity", "Lage ernst", 0, 365),
    mediumDeadlineDays: wholeNumber("Medium severity", "Middelhoge ernst", 0, 365),
    highDeadlineDays: wholeNumber("High severity", "Hoge ernst", 0, 365),
    criticalDeadlineDays: wholeNumber("Critical severity", "Kritieke ernst", 0, 365),
    notificationLeadHours: wholeNumber("Reminder before deadline", "Herinnering vóór deadline", 1, 720),
    reportHeader: z.string().max(240),
    reportFooter: z.string().max(240),
    enableWorkforce: z.boolean(),
    enableInspections: z.boolean(),
    enableQuality: z.boolean(),
    enableHse: z.boolean(),
    enableDocuments: z.boolean(),
    enableVisualEvidence: z.boolean(),
  });
}

export const projectSetupSchema = createProjectSetupSchema();

export type ProjectSetupAnswers = z.infer<typeof projectSetupSchema>;
