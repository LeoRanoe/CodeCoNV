"use client";

import { Plus, Save } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { LoadError } from "@/app/load-error";
import { useLanguage } from "@/lib/i18n";
import { parseReportSettingsText, reportSettingsText } from "@/lib/reports/report-settings-text.mjs";
import { userFacingError } from "@/lib/user-facing-error";

/**
 * Rapportsjablonen v1.2 §4.3, §6.1, §6.3, §9, §13: what the Project Admin sets without a developer — logo, company
 * details for the footer (B5), the thresholds of the situation sentences (B6), holidays per year, an exchange rate with
 * its date, milestones, PM "Issued by" on the monthly report (B2), anonymisation on client publication (B3), report
 * language (B1), and the sentence library: edit, switch off or add variants, every change a new version, at least one
 * active variant per code. The database refuses everyone without project.configure.
 */
type Settings = {
  logo?: string; companyLine?: string; companyDetails?: string[]; pmIssuedBy?: boolean; anonymizeOnPublish?: boolean; language?: "en" | "nl";
  thresholds?: Record<string, number | undefined>; weatherAggregation?: "max_per_day_shift" | "sum"; holidays?: string[]; fx?: { rate?: number; date?: string; from?: string; to?: string }; milestones?: Array<{ name: string; planned_date?: string; achieved_date?: string }>;
};
type Variant = { code: string; letter: string; text: string; active: boolean; revision: number; own: boolean };

const thresholdLabels: Array<[string, string, string]> = [
  ["pass_good_pct", "Pass rate good from (%)", "Slagingspercentage goed vanaf (%)"],
  ["pass_weak_pct", "Pass rate weak below (%)", "Slagingspercentage zwak onder (%)"],
  ["trend_pct", "Trend limit (± %)", "Trendgrens (± %)"],
  ["workforce_low_pct", "Low workforce below (% of 7-day average)", "Lage bezetting onder (% van 7-daags gemiddelde)"],
  ["lti_milestone_days", "LTI milestone (days)", "LTI-mijlpaal (dagen)"],
];

export function ReportSettingsAdmin({ client, projectId }: { client: SupabaseClient; projectId: string }) {
  const { text } = useLanguage();
  const [settings, setSettings] = useState<Settings>({});
  // Saving replaces all settings at once, so there is no form before the saved ones are here.
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  // Kept as typed: turning it into a list on every key removes what is only half written.
  const [typed, setTyped] = useState(() => reportSettingsText({}));
  const [variants, setVariants] = useState<Variant[]>([]);
  const [filter, setFilter] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const fetchAll = useCallback(() => Promise.all([
    client.from("project_settings").select("report_template_settings").eq("project_id", projectId).maybeSingle(),
    client.from("report_sentence_defaults").select("code,letter,text").eq("language", "en").order("code").order("letter"),
    client.from("report_sentence_variants").select("code,letter,text,active,revision").eq("project_id", projectId).eq("language", "en").is("superseded_at", null),
  ]), [client, projectId]);
  const apply = useCallback(([row, defaults, own]: Awaited<ReturnType<typeof fetchAll>>) => {
    if (row.error || !row.data || defaults.error || own.error) {
      const fallback = text("The report settings could not be loaded.", "De rapportinstellingen konden niet worden geladen.");
      const cause = row.error ?? defaults.error ?? own.error;
      setLoadError(cause ? userFacingError(cause, text, fallback) : fallback);
      return;
    }
    const saved = (row.data.report_template_settings ?? {}) as Settings;
    setSettings(saved);
    setTyped(reportSettingsText(saved));
    const ownMap = new Map((own.data ?? []).map((item) => [`${item.code}${item.letter}`, item]));
    const merged: Variant[] = (defaults.data ?? []).map((item) => { const mine = ownMap.get(`${item.code}${item.letter}`); return mine ? { ...mine, own: true } : { ...item, active: true, revision: 0, own: false }; });
    for (const item of own.data ?? []) if (!merged.some((variant) => variant.code === item.code && variant.letter === item.letter)) merged.push({ ...item, own: true });
    setVariants(merged.sort((left, right) => left.code.localeCompare(right.code) || left.letter.localeCompare(right.letter)));
    setLoadError("");
    setLoaded(true);
  }, [text]);
  useEffect(() => {
    // `apply` changes with the language: loading again then would wipe what is typed and not saved.
    if (loaded) return;
    let alive = true;
    void fetchAll().then((result) => { if (alive) apply(result); });
    return () => { alive = false; };
  }, [fetchAll, apply, loaded]);

  const saveSettings = async () => {
    setError(""); setMessage("");
    const { badDate, ...lists } = parseReportSettingsText(typed);
    if (badDate) { setError(text(`This is not a date: ${badDate}. Write 2027-01-31.`, `Dit is geen datum: ${badDate}. Schrijf 2027-01-31.`)); return; }
    const next: Settings = { ...settings, ...lists };
    const result = await client.rpc("set_report_template_settings", { p_project_id: projectId, p_settings: next });
    if (result.error) { setError(userFacingError(result.error, text)); return; }
    setSettings((current) => ({ ...current, ...lists }));
    setMessage(text("Report settings saved; the next report uses them.", "Rapportinstellingen opgeslagen; het volgende rapport gebruikt ze."));
  };
  const saveVariant = async (variant: Variant) => {
    setError(""); setMessage("");
    const result = await client.rpc("save_report_sentence_variant", { p_project_id: projectId, p_code: variant.code, p_letter: variant.letter, p_language: "en", p_text: variant.text, p_active: variant.active });
    if (result.error) setError(userFacingError(result.error, text)); else {
      setMessage(text(`${variant.code}${variant.letter} saved as a new version.`, `${variant.code}${variant.letter} opgeslagen als nieuwe versie.`));
      // Only this sentence: loading the list again would wipe what is being typed in another one.
      setVariants((current) => current.map((item) => (item.code === variant.code && item.letter === variant.letter ? { ...item, own: true, revision: variant.revision + 1 } : item)));
    }
  };
  const addVariant = (code: string) => {
    const used = variants.filter((variant) => variant.code === code).map((variant) => variant.letter);
    const letter = ["A", "B", "C", "D", "E", "F"].find((item) => !used.includes(item));
    if (!letter) return;
    setVariants([...variants, { code, letter, text: "", active: true, revision: 0, own: true }]);
  };
  const update = (index: number, patch: Partial<Variant>) => setVariants((current) => current.map((variant, at) => (at === index ? { ...variant, ...patch } : variant)));
  const set = (patch: Partial<Settings>) => setSettings((current) => ({ ...current, ...patch }));
  const chooseLogo = (file: File) => {
    setError(""); setMessage("");
    const reader = new FileReader();
    reader.onload = () => {
      const logo = String(reader.result);
      // The database measures the logo as this text; 2,000,000 characters is a file of 1.5 MB.
      if (logo.length > 2_000_000) setError(text("The logo may be at most 1.5 MB.", "Het logo mag maximaal 1,5 MB zijn."));
      else set({ logo });
    };
    reader.readAsDataURL(file);
  };

  return (
    <details className="ui-panel report-settings-admin" data-report-settings-admin>
      <summary>{text("Report settings", "Rapportinstellingen")}</summary>
      {loaded ? <>
      <div className="form-grid-2">
        <label className="form-field"><span>{text("Logo (PNG or JPEG)", "Logo (PNG of JPEG)")}</span>
          <input type="file" accept="image/png,image/jpeg" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) chooseLogo(file); }} data-report-logo />
        </label>
        {/* A data: URL preview of the uploaded logo; next/image does not serve data URLs. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {settings.logo ? <img src={settings.logo} alt={text("Current report logo", "Huidig rapportlogo")} style={{ height: 46 }} /> : <span className="form-helper">{text("CODECO logo (project default)", "CODECO-logo (projectstandaard)")}</span>}
        <label className="form-field"><span>{text("Footer company line", "Bedrijfsregel voettekst")}</span><input value={settings.companyLine ?? ""} placeholder="CODECO Construction Designers & Consultants N.V. · Paramaribo, Suriname" onChange={(event) => set({ companyLine: event.target.value })} /></label>
        <label className="form-field"><span>{text("Extra company details (one per line)", "Extra bedrijfsgegevens (één per regel)")}</span><textarea rows={3} value={typed.detailsText} onChange={(event) => setTyped({ ...typed, detailsText: event.target.value })} /></label>
        <label><input type="checkbox" checked={Boolean(settings.pmIssuedBy)} onChange={(event) => set({ pmIssuedBy: event.target.checked })} /> {text("Project Manager signs the monthly report as Issued by", "Project Manager tekent het maandrapport als Issued by")}</label>
        <label><input type="checkbox" checked={settings.anonymizeOnPublish !== false} onChange={(event) => set({ anonymizeOnPublish: event.target.checked })} /> {text("Leave out names in incident reports published to the client portal", "Namen weglaten in incidentrapporten die naar het opdrachtgeversportaal gaan")}</label>
        <label className="form-field"><span>{text("Rain and hours lost per day", "Regen en uren verlet per dag")}</span>
          <select value={settings.weatherAggregation ?? "max_per_day_shift"} onChange={(event) => set({ weatherAggregation: event.target.value as Settings["weatherAggregation"] })} data-report-weather-rule>
            <option value="max_per_day_shift">{text("Highest per shift (several records of one day report the same weather)", "Hoogste per dienst (meerdere registraties van één dag melden hetzelfde weer)")}</option>
            <option value="sum">{text("Sum of all Works ongoing records", "Som van alle registraties van Werkzaamheden gaande")}</option>
          </select>
        </label>
        <label className="form-field"><span>{text("Report language", "Rapporttaal")}</span><select value={settings.language ?? "en"} onChange={(event) => set({ language: event.target.value as "en" | "nl" })}><option value="en">English</option><option value="nl">Nederlands</option></select></label>
        {thresholdLabels.map(([key, en, nl]) => <label key={key} className="form-field"><span>{text(en, nl)}</span><input type="number" value={settings.thresholds?.[key] ?? ""} placeholder={String({ pass_good_pct: 90, pass_weak_pct: 75, trend_pct: 10, workforce_low_pct: 75, lti_milestone_days: 30 }[key])} onChange={(event) => set({ thresholds: { ...(settings.thresholds ?? {}), [key]: event.target.value === "" ? undefined : Number(event.target.value) } })} /></label>)}
        <label className="form-field"><span>{text("Holidays (YYYY-MM-DD, comma separated)", "Feestdagen (JJJJ-MM-DD, kommagescheiden)")}</span><textarea rows={2} value={typed.holidaysText} onChange={(event) => setTyped({ ...typed, holidaysText: event.target.value })} /></label>
        <label className="form-field"><span>{text("Exchange rate USD → SRD (equivalent column)", "Koers USD → SRD (kolom equivalent)")}</span><input type="number" step="0.0001" value={settings.fx?.rate ?? ""} onChange={(event) => set({ fx: { ...(settings.fx ?? {}), rate: Number(event.target.value) || undefined, from: "USD", to: "SRD" } })} /></label>
        <label className="form-field"><span>{text("Rate date", "Koersdatum")}</span><input type="date" value={settings.fx?.date ?? ""} onChange={(event) => set({ fx: { ...(settings.fx ?? {}), date: event.target.value } })} /></label>
        <label className="form-field"><span>{text("Milestones (name | planned | achieved, one per line)", "Mijlpalen (naam | gepland | behaald, één per regel)")}</span><textarea rows={3} value={typed.milestonesText} onChange={(event) => setTyped({ ...typed, milestonesText: event.target.value })} /></label>
      </div>
      <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={() => void saveSettings()} data-report-settings-save><Save size={15} aria-hidden="true" /> {text("Save report settings", "Rapportinstellingen opslaan")}</button>
      <h3>{text("Sentence library", "Zinnenbibliotheek")}</h3>
      <input type="search" placeholder={text("Filter by code, e.g. W01", "Filter op code, bv. W01")} value={filter} onChange={(event) => setFilter(event.target.value.toUpperCase())} aria-label={text("Filter sentences", "Zinnen filteren")} />
      <div className="report-sentence-library" data-report-sentences>
        {variants.map((variant, index) => (!filter || variant.code.startsWith(filter)) ? (
          <div key={`${variant.code}${variant.letter}`} className="report-sentence-row">
            <strong>{variant.code}{variant.letter}</strong>
            <textarea rows={2} value={variant.text} onChange={(event) => update(index, { text: event.target.value })} aria-label={`${variant.code}${variant.letter}`} />
            <label><input type="checkbox" checked={variant.active} onChange={(event) => update(index, { active: event.target.checked })} /> {text("active", "actief")}</label>
            <span className="form-helper">{variant.own ? text(`project version ${variant.revision}`, `projectversie ${variant.revision}`) : text("start set", "startset")}</span>
            <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => void saveVariant(variant)}><Save size={15} aria-hidden="true" /> {text("Save", "Opslaan")}</button>
            {variant.letter === variants.filter((item) => item.code === variant.code).at(-1)?.letter ? <button className="ui-button ui-button--quiet ui-button--md" type="button" onClick={() => addVariant(variant.code)}><Plus size={15} aria-hidden="true" /> {text("Add variant", "Variant toevoegen")}</button> : null}
          </div>
        ) : null)}
      </div>
      </> : loadError
        ? <LoadError message={loadError} retry={() => { setLoadError(""); void fetchAll().then(apply); }} />
        : <p className="form-helper">{text("Loading…", "Laden…")}</p>}
      {message ? <p className="form-helper" role="status">{message}</p> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </details>
  );
}
