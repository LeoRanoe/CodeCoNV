import type { SupabaseClient } from "@supabase/supabase-js";
import { pageAll } from "@/lib/supabase/page-all.mjs";

export type Verification = {
  id: string; record_type: string; record_id: string; record_code: string | null; result: string; comment: string | null;
  file_ids: string[]; location_label: string | null; latitude: number | null; longitude: number | null; previous_status: string | null;
  resulting_status: string | null; follow_up_action_id: string | null; verified_by: string; verified_at: string;
};

/** Every verification of the project, newest first: the API answers at most 1,000 rows per request. */
export async function loadVerifications(client: SupabaseClient, projectId: string) {
  const [verifications, people] = await Promise.all([
    pageAll((from: number, to: number) => client.from("verifications").select("*").eq("project_id", projectId)
      .order("verified_at", { ascending: false }).order("id").range(from, to), 100_000),
    client.rpc("list_project_people", { p_project_id: projectId }),
  ]);
  if (verifications.error) throw verifications.error;
  return {
    verifications: (verifications.data ?? []) as Verification[],
    names: new Map(((people.data ?? []) as Array<{ user_id: string; display_name: string }>).map((person) => [person.user_id, person.display_name])),
  };
}
