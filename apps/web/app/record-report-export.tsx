"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { FileArchive, FileDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { validAccessToken } from "@/lib/supabase/access-token";
import { recordReportForForm } from "@/lib/reports/v12/report-types.mjs";
import { userFacingError } from "@/lib/user-facing-error";

/**
 * Rapportsjablonen v1.2 §7.4 Selectie ("Ook beschikbaar via knop 'Export' in de registratie zelf") and §12.2 ("[Export data]
 * in elk record"): Export gives the record's report from its fixed template as Word and PDF of one generation; Export
 * data gives the record's data package. Same server route and rights as the Reports tab.
 */
export function RecordReportExport({ client, projectId, recordId, form }: { client: SupabaseClient; projectId: string; recordId: string; form: string }) {
  const { text } = useLanguage();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const type = (recordReportForForm as Record<string, string>)[form] ?? "single_record";
  const fetchFile = async (output: "docx" | "pdf" | "zip") => {
    const token = await validAccessToken(client);
    const response = await fetch("/api/reports/v12", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ projectId, type, recordId, output }) });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? text("The export failed.", "De export is mislukt."));
    const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? `record.${output}`;
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const run = async (kind: "export" | "data") => {
    if (typeof navigator !== "undefined" && !navigator.onLine) { setError(text("Exporting needs a connection. Try again when you are online.", "Exporteren heeft verbinding nodig. Probeer het opnieuw als je online bent.")); return; }
    setBusy(kind);
    setError("");
    try {
      if (kind === "data") await fetchFile("zip");
      else { await fetchFile("docx"); await fetchFile("pdf"); }
    } catch (failure) {
      setError(userFacingError(failure, text));
    } finally {
      setBusy("");
    }
  };
  return (
    <div className="record-report-export" data-record-report-export={form}>
      <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={Boolean(busy)} onClick={() => void run("export")} title={text("Report from the fixed template, as Word and PDF", "Rapport uit het vaste sjabloon, als Word en PDF")}>
        {busy === "export" ? <Loader2 size={15} className="spin" /> : <FileDown size={15} />} {text("Export", "Export")}
      </button>
      <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={Boolean(busy)} onClick={() => void run("data")}>
        {busy === "data" ? <Loader2 size={15} className="spin" /> : <FileArchive size={15} />} {text("Export data", "Gegevens exporteren")}
      </button>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
    </div>
  );
}
