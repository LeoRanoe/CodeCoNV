"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { FileArchive, FileDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { validAccessToken } from "@/lib/supabase/access-token";
import { recordReportForForm } from "@/lib/reports/v12/report-types.mjs";

/**
 * Rapportsjablonen v1.2 §7.4 Selectie and §12.2: "Export" (the record's report as Word and PDF from its fixed template)
 * and "Export data" (the record's data package) on the normal record detail. Same server route and rights as Reports.
 */
export function RecordReportExport({ client, projectId, recordId, form }: { client: SupabaseClient; projectId: string; recordId: string; form: string }) {
  const { text } = useLanguage();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const type = (recordReportForForm as Record<string, string>)[form] ?? "single_record";
  const download = async (output: "docx" | "pdf" | "zip") => {
    if (typeof navigator !== "undefined" && !navigator.onLine) { setError("Rapport wordt gemaakt zodra er verbinding is"); return; }
    setBusy(output);
    setError("");
    try {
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
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy("");
    }
  };
  const icon = (output: string) => (busy === output ? <Loader2 size={15} className="spin" /> : output === "zip" ? <FileArchive size={15} /> : <FileDown size={15} />);
  return (
    <div className="record-report-export" data-record-report-export={form}>
      <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={Boolean(busy)} onClick={() => void download("pdf")}>{icon("pdf")} {text("Export PDF (report template)", "Export PDF (rapportsjabloon)")}</button>
      <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={Boolean(busy)} onClick={() => void download("docx")}>{icon("docx")} {text("Export Word (report template)", "Export Word (rapportsjabloon)")}</button>
      <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={Boolean(busy)} onClick={() => void download("zip")}>{icon("zip")} {text("Export data", "Export data")}</button>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </div>
  );
}
