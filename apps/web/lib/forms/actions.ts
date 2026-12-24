import { z } from "zod";

export function createProjectActionSchema(language: "en" | "nl" = "en") {
  const text = (english: string, dutch: string) => language === "en" ? english : dutch;
  return z.object({
    title: z.string().trim().min(3, text("Describe the action in at least 3 characters.", "Beschrijf de actie in minimaal 3 tekens.")).max(240),
    description: z.string().trim().min(5, text("Give the responsible person enough context.", "Geef voldoende context voor de verantwoordelijke.")).max(2000),
    ownerPartyId: z.string().uuid(text("Choose a responsible party.", "Kies een verantwoordelijke partij.")),
    // Optional: an action can be created for its party first and assigned later.
    ownerUserId: z.union([z.string().uuid(text("Choose a company employee.", "Kies een medewerker van het bedrijf.")), z.literal("")]),
    dueAt: z.string().min(1, text("Choose a deadline.", "Kies een deadline.")).refine((value) => !Number.isNaN(new Date(value).getTime()), text("Choose a valid deadline.", "Kies een geldige deadline.")),
    priority: z.enum(["low", "normal", "high", "critical"]),
  });
}

export const projectActionSchema = createProjectActionSchema();

export function createActionTransitionSchema(language: "en" | "nl" = "en") {
  return z.object({
    note: z.string().trim().min(5, language === "en" ? "Describe in at least 5 characters what was carried out or checked." : "Noteer in minimaal 5 tekens wat is uitgevoerd of gecontroleerd.").max(2000),
  });
}

export const actionTransitionSchema = createActionTransitionSchema();

export type ProjectActionAnswers = z.infer<typeof projectActionSchema>;
export type ActionTransitionAnswers = z.infer<typeof actionTransitionSchema>;
