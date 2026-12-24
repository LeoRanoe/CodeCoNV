/** What a photo record holds besides its classification: who took and signed it, when, and the original file. */
const keptKeys = [
  "workflow_profile", "workflow_status", "taken_by", "signed_by", "signed_at", "attestation", "signature_image",
  "exif_capture_at", "original_capture_at", "_original",
];

/**
 * The database replaces the whole spec of a photo, so an edit of the classification sends these along.
 *
 * @param {Record<string, unknown> | null | undefined} saved
 */
export function keptPhotoSpec(saved) {
  return Object.fromEntries(keptKeys.filter((key) => saved?.[key] != null).map((key) => [key, saved?.[key]]));
}
