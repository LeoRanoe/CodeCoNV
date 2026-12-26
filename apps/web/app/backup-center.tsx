"use client";

import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronDown,
  DatabaseBackup,
  HardDrive,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Download,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useMemo, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { ensureDailyBackup } from "@/lib/backups/client";
import { downloadManualBackup, validateBackupDryRun, type BackupRun } from "@/lib/supabase/operations";

/** How old the newest verified backup may be before the screen stops calling it healthy. */
export const backupStaleAfterHours = 30;
/** A restore that has never been rehearsed is a backup nobody has proven they can use. */
const restoreTestStaleAfterDays = 30;

type BackupScope = "project" | "organization";

export function hoursSince(value: string | null | undefined) {
  if (!value) return null;
  const then = new Date(value).getTime();
  if (!Number.isFinite(then) || then > Date.now() + 60_000) return null;
  return (Date.now() - then) / 3_600_000;
}

function humanSize(bytes: number | null | undefined) {
  if (!bytes && bytes !== 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "3 hours ago" reads faster than a timestamp when the question is "is this current?". */
function ageLabel(value: string | null | undefined, dutch: boolean) {
  const hours = hoursSince(value);
  if (hours === null) return dutch ? "nooit" : "never";
  if (hours < 1) return dutch ? "minder dan een uur geleden" : "less than an hour ago";
  if (hours < 24) {
    const rounded = Math.round(hours);
    return dutch ? `${rounded} uur geleden` : `${rounded} hours ago`;
  }
  const days = Math.round(hours / 24);
  return dutch ? `${days} dag(en) geleden` : `${days} day(s) ago`;
}

function formatMoment(value: string | null | undefined, locale: string) {
  if (!value) return "—";
  const moment = new Date(value);
  if (Number.isNaN(moment.getTime())) return "—";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "America/Paramaribo" }).format(moment);
}

/**
 * What one backup actually holds, read straight off the run. A restore is a decision, and
 * nobody should have to make it from a file name and a checksum alone.
 */
function RecordCounts({ counts }: { counts: Record<string, number> | null | undefined }) {
  const { text } = useLanguage();
  const rows = Object.entries(counts ?? {})
    .filter(([, count]) => Number(count) > 0)
    .sort((left, right) => Number(right[1]) - Number(left[1]));
  if (!rows.length) return <p className="backup-empty">{text("This run did not record its contents.", "Deze run heeft zijn inhoud niet vastgelegd.")}</p>;
  const total = rows.reduce((sum, [, count]) => sum + Number(count), 0);
  return (
    <div className="backup-counts">
      <p>{text(`${total} records across ${rows.length} tables`, `${total} registraties verdeeld over ${rows.length} tabellen`)}</p>
      <details>
        <summary>{text("Details", "Details")}</summary>
        <div className="backup-counts-grid">
          {rows.map(([table, count]) => (
            <span key={table}><strong>{count}</strong><small>{table.replaceAll("_", " ")}</small></span>
          ))}
        </div>
      </details>
    </div>
  );
}

export function BackupCenter({
  client,
  data,
  organizationId,
  projectId,
  projectName,
  canBackup,
  isStorageGatewayConfigured,
  busy,
  run,
}: {
  client: SupabaseClient;
  data: { backupRuns: BackupRun[] };
  organizationId: string;
  projectId: string;
  projectName: string;
  /** The right backup.manage: without it the database shows no runs and refuses every copy. */
  canBackup: boolean;
  isStorageGatewayConfigured: boolean;
  busy: boolean;
  run: (operation: () => Promise<unknown>, success: string | (() => string)) => Promise<boolean>;
}) {
  const { language, locale, text } = useLanguage();
  const dutch = language !== "en";
  const fileInput = useRef<HTMLInputElement>(null);
  const [scope, setScope] = useState<BackupScope>("project");
  const [historyFilter, setHistoryFilter] = useState<"all" | "scheduled" | "manual" | "restore_test">("all");
  const [openRunId, setOpenRunId] = useState("");
  const [lastExport, setLastExport] = useState<{ scope: BackupScope; size: number; sha256: string; counts: Record<string, number> } | null>(null);
  const [lastDryRun, setLastDryRun] = useState<BackupRun | null>(null);
  const [jobAnswer, setJobAnswer] = useState("");

  const runs = useMemo(() => [...data.backupRuns].sort((left, right) => String(right.created_at).localeCompare(String(left.created_at))), [data.backupRuns]);
  const scheduledAttempt = runs.find((item) => item.run_type === "scheduled");
  const latestScheduled = runs.find((item) => item.run_type === "scheduled" && item.status === "verified");
  const latestRestoreTest = runs.find((item) => item.run_type === "restore_test" && item.status === "dry_run_passed");
  // `runs` is newest first: a failure counts until a later run of the same type finished.
  const latestFailure = ["scheduled", "manual", "restore_test"]
    .map((type) => runs.find((item) => item.run_type === type))
    .find((item) => item?.status === "failed");

  const scheduledAge = hoursSince(latestScheduled?.verified_at);
  const backupStale = scheduledAge === null || scheduledAge > backupStaleAfterHours || scheduledAttempt?.status === "failed";
  const restoreAge = hoursSince(latestRestoreTest?.verified_at);
  const restoreStale = restoreAge === null || restoreAge > restoreTestStaleAfterDays * 24;

  /** What is being kept right now, per tier, so the retention promise is checkable. */
  const heldCopies = useMemo(() => {
    const held = runs.filter((item) => item.status === "verified" && item.retention_tier);
    return {
      daily: held.filter((item) => item.retention_tier === "daily").length,
      weekly: held.filter((item) => item.retention_tier === "weekly").length,
      monthly: held.filter((item) => item.retention_tier === "monthly").length,
      // A database that has not run the retention migration reports no tier at all.
      unknown: runs.filter((item) => item.status === "verified" && item.retention_tier === undefined).length,
    };
  }, [runs]);

  const visibleRuns = historyFilter === "all" ? runs : runs.filter((item) => item.run_type === historyFilter);

  // A copy that is not ready after an hour was broken off, for example by closing the window. The line would say "Exporting" for ever.
  const interrupted = (item: { status: string; created_at: string }) => ["exporting", "uploading"].includes(item.status) && (hoursSince(item.created_at) ?? 0) > 1;

  const statusLabel = (status: string) => ({
    verified: text("Verified", "Geverifieerd"),
    dry_run_passed: text("Restore test passed", "Hersteltest geslaagd"),
    failed: text("Failed", "Mislukt"),
    rotated: text("Rotated out", "Uitgerouleerd"),
    queued: text("Queued", "In de wachtrij"),
    exporting: text("Exporting", "Exporteren"),
    uploading: text("Uploading", "Uploaden"),
    restored: text("Restored", "Hersteld"),
  } as Record<string, string>)[status] ?? status.replaceAll("_", " ");

  const typeLabel = (type: string) => ({
    scheduled: text("Automatic", "Automatisch"),
    manual: text("On request", "Op verzoek"),
    restore_test: text("Restore test", "Hersteltest"),
  } as Record<string, string>)[type] ?? type;

  const tierLabel = (tier: string) => ({
    daily: text("Daily", "Dagelijks"),
    weekly: text("Weekly", "Wekelijks"),
    monthly: text("Monthly", "Maandelijks"),
  } as Record<string, string>)[tier] ?? tier;

  const runJob = () => {
    let answer = "";
    setJobAnswer("");
    void run(async () => {
      const result = await ensureDailyBackup(client, organizationId);
      answer = result.status === "skipped"
        ? text("Today's backup already exists. Nothing new was made.", "De back-up van vandaag bestaat al. Er is niets nieuws gemaakt.")
        : text("Backup made.", "Back-up gemaakt.");
      setJobAnswer(answer);
    }, () => answer);
  };

  if (!canBackup) return (
    <section className="operation-panel backup-center">
      <p className="backup-empty">{text("Only an administrator can run backups.", "Alleen een beheerder kan back-ups uitvoeren.")}</p>
    </section>
  );

  return (
    <section className="operation-panel backup-center">
      {/* Three questions a continuity screen has to answer before anything else: is there a
          recent backup, has anyone proven it can be read back, and where does it live. */}
      <div className="backup-health">
        <article className={`backup-health-card ${backupStale ? "attention" : "healthy"}`}>
          <span>{backupStale ? <AlertTriangle size={20} /> : <CheckCircle2 size={20} />}</span>
          <div>
            <strong>{text("Newest verified backup", "Nieuwste geverifieerde back-up")}</strong>
            <b>{ageLabel(latestScheduled?.verified_at, dutch)}</b>
            <small>{latestScheduled ? formatMoment(latestScheduled.verified_at, locale) : text("The daily job has not completed a run yet.", "De dagelijkse taak heeft nog geen run afgerond.")}</small>
          </div>
        </article>
        <article className={`backup-health-card ${restoreStale ? "attention" : "healthy"}`}>
          <span>{restoreStale ? <AlertTriangle size={20} /> : <ShieldCheck size={20} />}</span>
          <div>
            <strong>{text("Last restore validation", "Laatste herstelvalidatie")}</strong>
            <b>{ageLabel(latestRestoreTest?.verified_at, dutch)}</b>
            <small>{text("A validation checks the archive; a restore rehearsal in a separate environment is still required.", "Validatie controleert het archief; een hersteloefening in een aparte omgeving blijft vereist.")}</small>
          </div>
        </article>
        <article className={`backup-health-card ${isStorageGatewayConfigured && !backupStale ? "healthy" : "attention"}`}>
          <span><HardDrive size={20} /></span>
          <div>
            <strong>{text("Backup storage", "Back-upopslag")}</strong>
            <b>{isStorageGatewayConfigured ? text("Private and connected", "Privé en gekoppeld") : text("Not connected", "Niet gekoppeld")}</b>
          </div>
        </article>
      </div>

      {latestFailure ? (
        <div className="operation-alert error" role="alert">
          <AlertTriangle size={18} />
          <div>
            <strong>{`${typeLabel(latestFailure.run_type)}: ${text("the last run failed", "de laatste run is mislukt")}`}</strong>
            <span>{latestFailure.error_summary || text("No reason was recorded. Run a backup by hand to see the current error.", "Er is geen reden vastgelegd. Draai een back-up met de hand om de actuele fout te zien.")}</span>
          </div>
        </div>
      ) : null}

      <div className="backup-workbench">
        <article className="backup-tool">
          <header><DatabaseBackup size={17} /><div><strong>{text("Daily backup", "Dagelijkse back-up")}</strong><small>{text("Same job as the nightly backup. Skipped if today's copy exists.", "Dezelfde taak als de nachtelijke back-up. Overgeslagen als de kopie van vandaag bestaat.")}</small></div></header>
          <button
            className="ui-button ui-button--secondary ui-button--md"
            type="button"
            disabled={busy}
            onClick={runJob}
          >
            {busy ? <Loader2 className="spin" size={15} /> : <DatabaseBackup size={15} />} {text("Make backup now", "Nu back-up maken")}
          </button>
          {jobAnswer ? <p className="portal-note">{jobAnswer}</p> : null}
        </article>

        <article className="backup-tool">
          <header><Archive size={17} /><div><strong>{text("Download a copy", "Een kopie downloaden")}</strong><small>{text("Download a copy to your computer.", "Download een kopie naar je computer.")}</small></div></header>
          <label className="form-field">
            <span>{text("What to include", "Wat meenemen")}</span>
            <select value={scope} onChange={(event) => setScope(event.target.value as BackupScope)}>
              <option value="project">{text(`This project only: ${projectName}`, `Alleen dit project: ${projectName}`)}</option>
              <option value="organization">{text("Every project, plus members, roles and settings", "Alle projecten, plus leden, rollen en instellingen")}</option>
            </select>
          </label>
          <button
            className="ui-button ui-button--primary ui-button--md"
            type="button"
            disabled={busy}
            onClick={() => void run(async () => {
              const result = await downloadManualBackup(client, organizationId, scope === "project" ? projectId : null);
              setLastExport({ scope, size: result.size, sha256: result.sha256, counts: result.recordCounts });
              return result;
            }, text("Backup downloaded and verified.", "Back-up gedownload en geverifieerd."))}
          >
            <Download size={15} /> {text("Download verified backup", "Download geverifieerde back-up")}
          </button>
        </article>

        <article className="backup-tool">
          <header><RotateCcw size={17} /><div><strong>{text("Test a backup file", "Een back-upbestand testen")}</strong><small>{text("Check a downloaded backup. Nothing is overwritten.", "Controleer een gedownloade back-up. Er wordt niets overschreven.")}</small></div></header>
          <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy} onClick={() => fileInput.current?.click()}>
            <RotateCcw size={15} /> {text("Choose a backup file", "Kies een back-upbestand")}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                void run(async () => {
                  const result = await validateBackupDryRun(client, file);
                  setLastDryRun(result);
                  return result;
                }, text("Restore test passed; no data was overwritten.", "Hersteltest geslaagd; er is niets overschreven."));
              }
              event.target.value = "";
            }}
          />
        </article>
      </div>

      {lastExport ? (
        <article className="backup-result">
          <header><CheckCircle2 size={16} /> <strong>{text("Downloaded backup", "Gedownloade back-up")}</strong></header>
          <p>
            {lastExport.scope === "project" ? text("This project", "Dit project") : text("Whole organization", "Hele organisatie")}
            {" · "}{humanSize(lastExport.size)}{" · SHA-256 "}<code>{lastExport.sha256.slice(0, 16)}…</code>
          </p>
          <RecordCounts counts={lastExport.counts} />
        </article>
      ) : null}

      {lastDryRun ? (
        <article className="backup-result">
          <header><ShieldCheck size={16} /> <strong>{text("Restore test result", "Resultaat hersteltest")}</strong></header>
          <p>{text("The file is complete and belongs to this organization. Nothing was restored.", "Het bestand is compleet en hoort bij deze organisatie. Er is niets hersteld.")}</p>
          <RecordCounts counts={lastDryRun.record_counts} />
        </article>
      ) : null}

      <article className="backup-retention">
        <header><Archive size={16} /> <strong>{text("What is kept", "Wat wordt bewaard")}</strong></header>
        <p>{text("Automatic backups: 7 daily, 4 weekly, 3 monthly. Older copies are deleted on the next run.", "Automatische back-ups: 7 dagelijks, 4 wekelijks, 3 maandelijks. Oudere kopieën worden bij de volgende run verwijderd.")}</p>
        <div className="backup-retention-tiers">
          <span><strong>{heldCopies.daily}</strong><small>{text("of 7 daily", "van 7 dagelijks")}</small></span>
          <span><strong>{heldCopies.weekly}</strong><small>{text("of 4 weekly", "van 4 wekelijks")}</small></span>
          <span><strong>{heldCopies.monthly}</strong><small>{text("of 3 monthly", "van 3 maandelijks")}</small></span>
        </div>
        <small>{text("A backup holds the records and the list of files. Photos, documents and issued reports (PDF and Word) are not in it.", "Een back-up bevat de registraties en de lijst van bestanden. Foto's, documenten en uitgegeven rapporten (PDF en Word) zitten er niet in.")}</small>
        <small>{text("Keep a downloaded copy outside this application too.", "Bewaar ook een gedownloade kopie buiten deze applicatie.")}</small>
      </article>

      <article className="backup-history">
        <header>
          <strong>{text("Backup history", "Back-uphistorie")}</strong>
          <label className="form-field">
            <span>{text("Show", "Tonen")}</span>
            <select value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value as typeof historyFilter)}>
              <option value="all">{text(`Everything (${runs.length})`, `Alles (${runs.length})`)}</option>
              <option value="scheduled">{text("Automatic", "Automatisch")}</option>
              <option value="manual">{text("On request", "Op verzoek")}</option>
              <option value="restore_test">{text("Restore tests", "Hersteltests")}</option>
            </select>
          </label>
        </header>

        {visibleRuns.length ? (
          <div className="backup-history-list">
            {visibleRuns.map((item) => {
              const open = openRunId === item.id;
              return (
                <div className={`backup-history-row ${item.status}`} key={item.id}>
                  <button type="button" aria-expanded={open} onClick={() => setOpenRunId(open ? "" : item.id)}>
                    <span className="backup-history-when">
                      <strong>{formatMoment(item.verified_at ?? item.created_at, locale)}</strong>
                      <small>{typeLabel(item.run_type)} · {item.project_id ? text("one project", "één project") : text("whole organization", "hele organisatie")}</small>
                    </span>
                    <span className={`backup-history-status ${item.status}`}>{interrupted(item) ? text("Not finished", "Niet voltooid") : statusLabel(item.status)}</span>
                    <span className="backup-history-size">{humanSize(item.size_bytes)}</span>
                    {item.retention_tier ? <span className="backup-history-tier">{tierLabel(item.retention_tier)}</span> : null}
                    <ChevronDown className={open ? "open" : ""} size={15} />
                  </button>
                  {open ? (
                    <div className="backup-history-detail">
                      <dl>
                        <div><dt>{text("Schema version", "Schemaversie")}</dt><dd>{item.schema_version}</dd></div>
                        <div><dt>SHA-256</dt><dd><code>{item.sha256 ? `${item.sha256.slice(0, 24)}…` : "—"}</code></dd></div>
                        <div><dt>{text("Started", "Gestart")}</dt><dd>{formatMoment(item.created_at, locale)}</dd></div>
                        <div><dt>{text("Verified", "Geverifieerd")}</dt><dd>{formatMoment(item.verified_at, locale)}</dd></div>
                      </dl>
                      {item.error_summary ? <p className="backup-history-error">{item.error_summary}</p> : null}
                      <RecordCounts counts={item.record_counts} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="backup-empty">{text("No run of this kind yet.", "Nog geen run van dit soort.")}</p>
        )}
      </article>
    </section>
  );
}
