/**
 * Rapportsjablonen v1.2: reads a stored project file with the caller's rights — Vercel Blob for uploads (photos,
 * drawings), report_file_contents for database files (frozen issues, background results). Only files that came back
 * under the caller's RLS are ever passed in.
 */
import { get } from "@vercel/blob";

const blobConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim() || (process.env.BLOB_STORE_ID?.trim() && process.env.VERCEL_OIDC_TOKEN?.trim()));

/** @param {import("@supabase/supabase-js").SupabaseClient} client */
export function storedFileReader(client) {
  /** @param {{ id: string, storage_provider?: string, storage_object_key?: string }} file */
  return async (file) => {
    if (file.storage_provider === "database") {
      const row = await client.from("report_file_contents").select("content").eq("file_id", file.id).maybeSingle();
      const content = /** @type {string | undefined} */ (row.data?.content);
      return content ? Buffer.from(content.replace(/^\\x/, ""), "hex") : null;
    }
    if (!blobConfigured() || !file.storage_object_key) return null;
    const result = await get(file.storage_object_key, { access: "private" });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    return Buffer.from(await new Response(result.stream).arrayBuffer());
  };
}
