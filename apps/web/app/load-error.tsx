"use client";

import { RefreshCw } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

/** A list that failed to load says so and offers another try; it must not read as an empty list. */
export function LoadError({ message, retry }: { message: string; retry: () => void }) {
  const { text } = useLanguage();
  return (
    <p className="field-warning" role="alert">
      {message}{" "}
      <button className="ui-button ui-button--secondary ui-button--sm" type="button" onClick={retry}><RefreshCw size={14} /> {text("Retry", "Opnieuw")}</button>
    </p>
  );
}
