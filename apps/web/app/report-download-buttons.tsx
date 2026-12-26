"use client";

import { FileSpreadsheet, FileText, FileType2, Loader2 } from "lucide-react";
import { useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { userFacingError } from "@/lib/user-facing-error";

export function ReportDownloadButtons({
  onDownloadPdf,
  onDownloadWord,
  onDownloadExcel,
  disabled = false,
  variant = "compact",
  className = "",
}: {
  onDownloadPdf: () => unknown;
  onDownloadWord: () => unknown;
  /** Word 11: Excel where the report is tabular (decision #13). */
  onDownloadExcel?: () => unknown;
  disabled?: boolean;
  variant?: "compact" | "prominent";
  className?: string;
}) {
  const { text } = useLanguage();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const iconSize = variant === "prominent" ? 15 : 13;
  /** One file at a time; the pressed button turns, and a file that fails says so under the buttons. */
  const start = async (kind: "pdf" | "word" | "excel", download: () => unknown) => {
    setBusy(kind);
    setError("");
    try {
      await download();
    } catch (caught) {
      setError(userFacingError(caught, text));
    } finally {
      setBusy("");
    }
  };
  return (
    <>
      <div className={["download-group", variant, className].filter(Boolean).join(" ")} role="group" aria-label={text("Download format", "Downloadformaat")}>
        <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled || Boolean(busy)} onClick={() => void start("pdf", onDownloadPdf)}>
          {busy === "pdf" ? <Loader2 className="spin" size={iconSize} /> : <FileText size={iconSize} />} PDF
        </button>
        <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled || Boolean(busy)} onClick={() => void start("word", onDownloadWord)}>
          {busy === "word" ? <Loader2 className="spin" size={iconSize} /> : <FileType2 size={iconSize} />} Word
        </button>
        {onDownloadExcel ? (
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={disabled || Boolean(busy)} onClick={() => void start("excel", onDownloadExcel)}>
            {busy === "excel" ? <Loader2 className="spin" size={iconSize} /> : <FileSpreadsheet size={iconSize} />} Excel
          </button>
        ) : null}
      </div>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
    </>
  );
}
