"use client";

import { activeOfflineUser, idbProjectIds } from "@/lib/offline/idb";
import { countPerProject } from "@/lib/offline/waiting-work.mjs";

export type WaitingProject = { projectId: string; count: number };

/** Records, photos and drawing pins of this account that are still on this device, for every project. */
export async function loadWaitingWork(): Promise<WaitingProject[]> {
  // Without a known account nothing is visible, and "nothing waits" would be a guess.
  if (!activeOfflineUser()) throw new Error("Offline gegevens konden niet worden gelezen.");
  return countPerProject(await idbProjectIds("records"), await idbProjectIds("uploads"), await idbProjectIds("drawingPins"));
}
