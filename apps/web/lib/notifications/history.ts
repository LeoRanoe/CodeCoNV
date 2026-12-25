import type { SupabaseClient } from "@supabase/supabase-js";

/** The database limits every read below to the notifications of this account. */
export async function loadNotificationCounts(client: SupabaseClient, projectId: string) {
  const all = () => client.from("notifications").select("id", { count: "exact", head: true }).eq("project_id", projectId);
  const [total, unread] = await Promise.all([all(), all().is("read_at", null)]);
  if (total.error) throw total.error;
  if (unread.error) throw unread.error;
  return { total: total.count ?? 0, unread: unread.count ?? 0 };
}

/** `count` notifications from place `from`, newest first. */
export async function loadNotificationsFrom<T>(client: SupabaseClient, projectId: string, columns: string, from: number, count: number) {
  const result = await client.from("notifications").select(columns).eq("project_id", projectId)
    .order("created_at", { ascending: false }).order("id").range(from, from + count - 1);
  if (result.error) throw result.error;
  return (result.data ?? []) as unknown as T[];
}
