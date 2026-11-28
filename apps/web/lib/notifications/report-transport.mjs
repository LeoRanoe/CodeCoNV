/**
 * V5-09 · the way a scheduled report reaches its recipient by e-mail.
 *
 * - REPORT_OUTBOX_DIR (local tests): the message and its attachment are written to that directory, nothing leaves the
 *   machine. Refused when the app runs on Vercel, so a test setting can never swallow production mail.
 * - RESEND_API_KEY + NOTIFICATION_FROM_EMAIL: sent through the provider with the report attached; the delivery id is the
 *   idempotency key, so a retry after a timeout is not sent twice by the provider.
 * - Neither: the attempt fails with a clear reason and is retried after the configuration is in place.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const base64 = (bytes) => Buffer.from(bytes).toString("base64");

/**
 * @param {{ to: string, subject: string, text: string, attachment?: { fileName: string, bytes: Uint8Array, contentType: string }, attachments?: Array<{ fileName: string, bytes: Uint8Array, contentType: string }>, idempotencyKey: string }} message
 * @param {Record<string, string | undefined>} [env]
 * @returns {Promise<{ id: string, transport: "outbox" | "resend" }>}
 */
export async function sendReportMail(message, env = process.env) {
  // Rapportsjablonen v1.2 §2: a scheduled report goes out as PDF and Word; older callers send one attachment.
  const attachments = message.attachments?.length ? message.attachments : message.attachment ? [message.attachment] : [];
  const outbox = env.REPORT_OUTBOX_DIR?.trim();
  if (outbox) {
    if (env.VERCEL) throw new Error("REPORT_OUTBOX_DIR is for local tests and is refused on a deployment.");
    await mkdir(outbox, { recursive: true });
    const id = message.idempotencyKey.replace(/[^A-Za-z0-9._-]+/g, "-");
    await writeFile(join(outbox, `${id}.json`), JSON.stringify({
      to: message.to,
      subject: message.subject,
      text: message.text,
      attachment: attachments[0] ? { fileName: attachments[0].fileName, contentType: attachments[0].contentType, bytes: attachments[0].bytes.byteLength, base64: base64(attachments[0].bytes) } : null,
      attachments: attachments.map((item) => ({ fileName: item.fileName, contentType: item.contentType, bytes: item.bytes.byteLength, base64: base64(item.bytes) })),
      writtenAt: new Date().toISOString(),
    }, null, 2));
    return { id, transport: "outbox" };
  }
  const apiKey = env.RESEND_API_KEY?.trim() ?? "";
  const from = env.NOTIFICATION_FROM_EMAIL?.trim() ?? "";
  if (!apiKey || !from) throw new Error("No e-mail transport is configured for scheduled reports.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "idempotency-key": `codeco-report-${message.idempotencyKey}` },
    body: JSON.stringify({
      from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      attachments: attachments.map((item) => ({ filename: item.fileName, content: base64(item.bytes) })),
    }),
  });
  const body = /** @type {{ id?: string }} */ (await response.json().catch(() => ({})));
  if (!response.ok || !body.id) throw new Error(`The e-mail provider answered ${response.status}.`);
  return { id: body.id, transport: "resend" };
}
