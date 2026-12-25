"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { activeOfflineUser, idbGet, idbPut } from "@/lib/offline/idb";
import type { ProjectDaySnapshot, WorkspaceSnapshot } from "@/lib/supabase/data";

type Cached<T> = { id: string; savedAt: string; data: T };

export async function cacheWorkspace(userId: string, data: WorkspaceSnapshot) {
  await idbPut<Cached<WorkspaceSnapshot>>("snapshots", { id: `workspace:${userId}`, savedAt: new Date().toISOString(), data });
}

/**
 * The rights of every listed project, where useProjectPermissionsQuery reads them. Without them a project
 * that was never opened on this device stays closed when there is no connection.
 */
export async function cacheProjectRights(client: SupabaseClient, userId: string, projects: Array<{ id: string }>) {
  try {
    // One at a time: an account with many projects must not hold up the project that is being opened.
    for (const { id } of projects) {
      const key = `codeco-permissions:${userId}:${id}`;
      if (window.localStorage.getItem(key)) continue;
      const { data, error } = await client.rpc("my_project_permissions", { p_project_id: id });
      // Signed out or another account in the meantime: this answer is no longer theirs to keep.
      if (activeOfflineUser() !== userId) return;
      if (!error) window.localStorage.setItem(key, JSON.stringify(data ?? []));
    }
  } catch {
    // Opening the project online asks again.
  }
}

export async function getCachedWorkspace(userId: string) {
  const cached = await idbGet<Cached<WorkspaceSnapshot>>("snapshots", `workspace:${userId}`);
  return cached ? { ...cached.data, _offlineCached: true, _offlineSavedAt: cached.savedAt } : null;
}

export async function cacheProjectDay(projectId: string, reportDate: string, data: ProjectDaySnapshot) {
  await idbPut<Cached<ProjectDaySnapshot>>("snapshots", { id: `day:${projectId}:${reportDate}`, savedAt: new Date().toISOString(), data });
}

export async function getCachedProjectDay(projectId: string, reportDate: string) {
  const cached = await idbGet<Cached<ProjectDaySnapshot>>("snapshots", `day:${projectId}:${reportDate}`);
  return cached ? { ...cached.data, _offlineCached: true, _offlineSavedAt: cached.savedAt } : null;
}
