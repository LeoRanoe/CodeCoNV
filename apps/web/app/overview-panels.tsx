"use client";

import { AlarmClock, ArrowRight, CheckCircle2, ClipboardCheck, ClipboardX, CalendarX, FileSearch, FolderOpen, HardHat, ListChecks, Loader2, MessageSquare, ShieldAlert, ShieldCheck, TrendingUp } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { useMemo, type ReactElement, type ReactNode } from "react";
import { CountBars, type BarPart } from "@/app/bars";
import { LoadError } from "@/app/load-error";
import { ContractorChart, PriorityChart, WorkersChart } from "@/app/overview-charts";
import { useLanguage } from "@/lib/i18n";
import { settlePlurals } from "@/lib/plural.mjs";
import { pageAll } from "@/lib/supabase/page-all.mjs";
import { useProjectPermissions } from "@/lib/permissions/project-permissions";
import { getCachedProjectSnapshot, cacheProjectSnapshot } from "@/lib/offline/project-cache";
import { loadProjectOperations } from "@/lib/supabase/operations";
import { loadPortalSnapshot } from "@/lib/portal/portal-data";
import { isOpenItem, isOverdueItem } from "@/lib/actions/action-center.mjs";
import { clientAnswers } from "@/lib/actions/auto-list.mjs";
import { isWorklistRegister, workItemFromAction, workItemFromFinding, workItemFromRegister } from "@/lib/actions/open-work.mjs";
import { summarizeProject } from "@/lib/reports/project-summary.mjs";
import { buildVerificationQueue } from "@/lib/verification/verification-model.mjs";

type Party = { id: string; name: string; type: string };

/**
 * The project overview of the requirements (section 12 and the menu's Overview): progress,
 * quality, HSE, pending change orders and instructions, inspections, contractors, documents and
 * verification, each from the stored records. A figure the app does not hold (a planned
 * percentage without a schedule) is said to be missing, never invented.
 */
export function OverviewPanels({
  part,
  client,
  projectId,
  organizationId,
  reportId,
  parties,
  actions,
  openModule,
  openNav,
  openOverdue,
  openShare,
}: {
  /** First what needs attention, then the charts, then the status per subject. All read the same loaded project. */
  part: "attention" | "charts" | "status";
  client: SupabaseClient;
  projectId: string;
  organizationId: string;
  reportId: string | null;
  parties: Party[];
  actions: Array<{ id: string; status: string; due_at: string | null; priority?: string | null; owner_party_id?: string | null; action_category?: string | null; title: string; action_number: string }>;
  openModule: (tab: "ncr" | "findings" | "hse" | "inspections" | "registers" | "documents" | "workforce") => void;
  openNav: (nav: "acties" | "verify" | "meer" | "rapporten") => void;
  /** The deadlines view of the action centre, which opens on what is overdue. */
  openOverdue: () => void;
  /** One portal item, where its notification opens it. */
  openShare: (shareId: string) => void;
}) {
  const { text } = useLanguage();
  const permissions = useProjectPermissions();
  const snapshotQuery = useQuery({
    // Its own key: sharing the search box's key re-rendered the overview above when it resolved.
    queryKey: ["project-operations", projectId, reportId, "overview-panels"],
    queryFn: async () => {
      try {
        const snapshot = await loadProjectOperations(client, projectId, organizationId, reportId);
        await cacheProjectSnapshot(projectId, reportId, snapshot).catch(() => undefined);
        return snapshot;
      } catch (error) {
        const cached = await getCachedProjectSnapshot(projectId, reportId).catch(() => null);
        if (cached) return cached;
        throw error;
      }
    },
    staleTime: 60_000,
  });
  const portalQuery = useQuery({ queryKey: ["portal-register", projectId], queryFn: () => loadPortalSnapshot(client, projectId), enabled: permissions.canAny("portal.share", "records.edit") });
  const documentsQuery = useQuery({
    queryKey: ["overview-documents", projectId],
    enabled: permissions.can("documents.read"),
    queryFn: async () => {
      const [documents, revisions] = await Promise.all([
        // F11: every document and revision, paged past the API row cap, so the counts are complete.
        pageAll((from: number, to: number) => client.from("project_documents").select("id,document_number,title,current_revision_id,latest_revision_id").eq("project_id", projectId).order("id").range(from, to), 50000),
        pageAll((from: number, to: number) => client.from("project_document_revisions").select("id,document_id,revision,review_status,uploaded_at,superseded_at").eq("project_id", projectId).order("uploaded_at", { ascending: false }).order("id").range(from, to), 100000),
      ]);
      return { documents: documents.data ?? [], revisions: revisions.data ?? [] };
    },
  });
  const data = snapshotQuery.data;
  const summary = useMemo(() => data ? summarizeProject({
    findings: data.findings,
    hseEvents: data.hseEvents,
    registerEntries: data.registerEntries,
    inspections: data.inspections,
    boqProgressUpdates: data.boqProgressUpdates,
    actions,
    shares: portalQuery.data?.shares ?? [],
    documents: documentsQuery.data?.documents ?? [],
    revisions: documentsQuery.data?.revisions ?? [],
    parties,
  }) : null, [actions, data, documentsQuery.data, parties, portalQuery.data?.shares]);
  const queue = useMemo(() => data ? buildVerificationQueue({ findings: data.findings, inspections: data.inspections, registerEntries: data.registerEntries, actions, shares: portalQuery.data?.shares ?? [] }) : null, [actions, data, portalQuery.data?.shares]);

  // The same reading of "open" as the action centre and the figures at the top of this screen.
  const openWork = useMemo(() => [
    ...actions.map(workItemFromAction),
    ...(data?.findings ?? []).map(workItemFromFinding),
    ...(data?.registerEntries ?? []).filter(isWorklistRegister).map(workItemFromRegister),
  ].filter((item) => isOpenItem(item)), [actions, data]);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Paramaribo" }).format(new Date());

  // Failed: the status below says so and offers a retry. Offline without a saved copy: nothing is coming, so no endless "Loading…".
  if (part !== "status" && !data && !snapshotQuery.isFetching) return null;
  if (snapshotQuery.isError && !data) return <LoadError message={text("The project overview could not be loaded.", "Het projectoverzicht kon niet worden geladen.")} retry={() => void snapshotQuery.refetch()} />;
  const waiting = <p className="portal-loading" role="status"><Loader2 className="spin" size={16} /> {text("Loading…", "Laden…")}</p>;
  const panel = (title: string, open: () => void, children: ReactNode, wide = false) => (
    <section className={`ui-panel overview-extra-panel${wide ? " overview-panel-wide" : ""}`}>
      <div className="ui-panel__heading"><h2>{title}</h2><button className="ui-button ui-button--quiet ui-button--sm" type="button" onClick={open} aria-label={`${text("Open", "Openen")}: ${title}`}><ArrowRight size={14} /></button></div>
      {children}
    </section>
  );

  if (part === "attention") {
    const late = openWork.filter((item) => isOverdueItem(item)).length;
    const toVerify = queue?.all.length ?? 0;
    const failed = summary?.inspections.followUp ?? 0;
    const missed = summary?.inspections.overdue ?? 0;
    const review = permissions.can("documents.read") ? summary?.documents.awaitingReview ?? 0 : 0;
    // The register that opens needs this right.
    const answers = permissions.can("portal.share") ? clientAnswers(portalQuery.data?.shares ?? [], [...(data?.registerEntries ?? []), ...(data?.hseEvents ?? []), ...(data?.inspections ?? [])]) : [];
    const rows = [
      { id: "late", count: late, red: true, icon: <AlarmClock size={18} />, open: openOverdue, label: late === 1 ? text("follow-up item is overdue", "opvolgpunt is te laat") : text("follow-up items are overdue", "opvolgpunten zijn te laat") },
      { id: "missed", count: missed, red: true, icon: <CalendarX size={18} />, open: () => openModule("inspections"), label: missed === 1 ? text("planned inspection is overdue", "geplande inspectie is te laat") : text("planned inspections are overdue", "geplande inspecties zijn te laat") },
      { id: "failed", count: failed, red: false, icon: <ClipboardX size={18} />, open: () => openModule("inspections"), label: failed === 1 ? text("inspection failed or waits for re-inspection", "inspectie is afgekeurd of wacht op herkeuring") : text("inspections failed or wait for re-inspection", "inspecties zijn afgekeurd of wachten op herkeuring") },
      { id: "client", count: answers.length, red: false, icon: <MessageSquare size={18} />, open: () => openShare(answers[0].id), label: answers.length === 1 ? text("answer from the client waits for CODECO", "antwoord van de opdrachtgever wacht op CODECO") : text("answers from the client wait for CODECO", "antwoorden van de opdrachtgever wachten op CODECO") },
      { id: "verify", count: toVerify, red: false, icon: <ShieldCheck size={18} />, open: () => openNav("verify"), label: toVerify === 1 ? text("record waits for verification", "registratie wacht op verificatie") : text("records wait for verification", "registraties wachten op verificatie") },
      { id: "review", count: review, red: false, icon: <FileSearch size={18} />, open: () => openModule("documents"), label: review === 1 ? text("document waits for review", "document wacht op beoordeling") : text("documents wait for review", "documenten wachten op beoordeling") },
    ].filter((row) => row.count);
    // One moment for the whole list: a row that arrives later would push the others down.
    const pending = (query: { isLoading: boolean; failureCount: number }) => query.isLoading && !query.failureCount;
    const ready = Boolean(data) && !pending(portalQuery) && !pending(documentsQuery);
    // The blocks below appear together with this list, because its number of rows sets where they stand. A failing request never keeps them hidden.
    const holdBack = !ready && !snapshotQuery.failureCount;
    return (
      <div className={`overview-panels${holdBack ? " is-waiting" : ""}`}>
        <section className="overview-attention" aria-labelledby="overview-attention-title">
          <h2 id="overview-attention-title">{text("Needs attention", "Vraagt aandacht")}</h2>
          {!ready ? waiting : rows.length ? <div className="overview-attention-tiles">{rows.map((row) => (
            <button className={`overview-attention-row${row.red ? " is-late" : ""}`} type="button" onClick={row.open} key={row.id}>
              {row.icon}<span><b>{row.count}</b> {row.label}</span><ArrowRight size={16} />
            </button>
          ))}</div> : <p className="overview-all-clear"><CheckCircle2 size={18} /> {text("Nothing is overdue and nothing waits for a check.", "Niets is te laat en niets wacht op controle.")}</p>}
        </section>
      </div>
    );
  }
  if (part === "charts") return (
    <div className="overview-panels overview-charts" aria-label={text("Charts of this project", "Grafieken van dit project")}>
      {panel(text("People on site, last 14 days", "Personen op de bouw, afgelopen 14 dagen"), () => openModule("workforce"), (
        data ? <WorkersChart attendance={data.attendance ?? []} dayReports={data.dayReports ?? []} today={today} /> : waiting
      ), true)}
      {panel(text("Open work by contractor", "Open werk per aannemer"), () => openNav("meer"), !summary ? waiting : summary.contractors.length ? (
        <ContractorChart contractors={summary.contractors} />
      ) : <p className="record-list-empty">{text("No contractor has open items.", "Geen aannemer heeft open items.")}</p>)}
      {panel(text("Open work by priority", "Open werk naar prioriteit"), () => openNav("acties"), data ? <PriorityChart items={openWork} /> : waiting)}
    </div>
  );
  if (!summary) return null;

  type Fact = [count: number, label: string, tone?: BarPart["tone"]];
  /** One subject on one tile, a bar per figure. Zeros are left out; a subject without anything open says so. */
  const subject = (icon: ReactNode, title: string, open: () => void, facts: Fact[], none: string, note?: string) => {
    const present = facts.filter(([count]) => count);
    // The figure is bold and apart from its label, so "NCR('s)" is settled here instead of in text().
    const settled = (count: number, label: string) => settlePlurals(`${count} ${label}`).slice(`${count} `.length);
    return (
      <button className="overview-subject" type="button" onClick={open} key={title} data-empty={!present.length || undefined}>
        <span className="overview-subject__head">{icon}<strong>{title}</strong><ArrowRight size={16} /></span>
        {present.length ? <CountBars parts={present.map(([count, label, tone]) => ({ count, label: settled(count, label), tone }))} /> : <span className="overview-subject__none">{none}</span>}
        {note ? <span className="overview-subject__note">{note}</span> : null}
      </button>
    );
  };
  // What has something open first, so the empty tiles stand together.
  const openFirst = (tiles: Array<ReactElement<{ "data-empty"?: boolean }> | null>) => tiles.filter((tile) => tile !== null).sort((left, right) => Number(Boolean(left.props["data-empty"])) - Number(Boolean(right.props["data-empty"])));
  const nothingOpen = text("Nothing open", "Niets open");

  return (
    <section className="overview-status" aria-labelledby="overview-status-title">
      <h2 id="overview-status-title">{text("Status per subject", "Stand per onderwerp")}</h2>
      <div className="overview-subjects">
        {openFirst([
        subject(<TrendingUp size={20} />, text("Progress", "Voortgang"), () => openModule("registers"), [[summary.progress.items, text("BOQ item(s) with progress", "BOQ-post(en) met voortgang")]], text("No progress recorded", "Geen voortgang vastgelegd"),
          // The app holds no planned percentage, so it says so instead of comparing with one.
          summary.progress.actual === null ? undefined : text(`${summary.progress.actual}% done on average, no planning in the app to compare with`, `gemiddeld ${summary.progress.actual}% gereed, geen planning in de app om mee te vergelijken`)),
        subject(<ShieldAlert size={20} />, text("Quality", "Kwaliteit"), () => openModule("ncr"), [
          [summary.quality.openNcr, text("open NCR(s)", "open NCR('s)"), "amber"],
          [summary.quality.severe, text("critical or high NCR(s)", "kritieke of hoge NCR('s)"), "red"],
          [summary.quality.openIssues, text("open issue(s)", "open issue(s)")],
        ], nothingOpen, summary.quality.byContractor.slice(0, 3).map((row: { name: string; count: number }) => `${row.name}: ${row.count} NCR`).join(", ") || undefined),
        subject(<HardHat size={20} />, "HSE", () => openModule("hse"), [
          [summary.hse.incidents30, text("incident(s) in 30 days", "incident(en) in 30 dagen"), "red"],
          [summary.hse.openObservations, text("open observation(s)", "open observatie(s)")],
          [summary.hse.openFollowUp, text("open follow-up", "open opvolging")],
        ], nothingOpen),
        subject(<ListChecks size={20} />, text("Actions and instructions", "Acties en instructies"), () => openNav("acties"), [
          [summary.actions.overdue, text("overdue", "te laat"), "red"],
          [summary.actions.open, text("open action(s)", "open actie(s)")],
          [summary.registers.changeOrders, text("change order(s)", "wijzigingsopdracht(en)")],
          [summary.registers.instructions, text("technical instruction(s)", "technische instructie(s)")],
        ], nothingOpen),
        subject(<ClipboardCheck size={20} />, text("Inspections", "Inspecties"), () => openModule("inspections"), [
          [summary.inspections.overdue, text("overdue", "te laat"), "red"],
          [summary.inspections.followUp, text("failed or re-inspection", "afgekeurd of herkeuring"), "amber"],
          [summary.inspections.upcoming, text("in the next 7 days", "in de komende 7 dagen")],
        ], text("None planned this week", "Geen gepland deze week")),
        permissions.can("documents.read") ? subject(<FolderOpen size={20} />, text("Documents", "Documenten"), () => openModule("documents"), [
          [summary.documents.awaitingReview, text("waiting for review", "wacht(en) op beoordeling"), "amber"],
          [summary.documents.recentRevisions.length, text("new revision(s) in 7 days", "nieuwe revisie(s) in 7 dagen")],
        ], text("Nothing new this week", "Niets nieuws deze week")) : null,
        ])}
      </div>
    </section>
  );
}
