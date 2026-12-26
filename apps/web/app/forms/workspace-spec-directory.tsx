"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, type ReactNode } from "react";
import { SpecDirectoryProvider } from "@/app/forms/spec-directory";
import type { BuildingOption } from "@/app/building-picker";
import { useLanguage } from "@/lib/i18n";
import { specLabel } from "@/lib/forms/spec-labels-nl";
import type { SpecFormKey } from "@/lib/forms/spec-forms";
import { useProjectPermissions } from "@/lib/permissions/project-permissions";
import { buildRecordDirectory, recordKindTabs } from "@/lib/records/record-directory.mjs";
import { markerReadings as readingsOf } from "@/lib/forms/technical-calc.mjs";
import { roleName } from "@/lib/role-names";
import { loadProjectPeople, type OperationSnapshot } from "@/lib/supabase/operations";
import { pageAll } from "@/lib/supabase/page-all.mjs";
import { schemaFeatureMissing } from "@/lib/supabase/schema-compatibility.mjs";
import type { SpecDocument, SpecRevision } from "@/app/forms/spec-directory";
import type { InternalMember, ProjectParty } from "@/lib/supabase/data";

/**
 * Feeds the specification's pickers from the project's live registers: its people (members and
 * company staff), its parties (contractors, suppliers …), its own records and its location tree.
 */
export function WorkspaceSpecDirectory({ client, projectId, snapshot, buildings, parties, companyEmployees, currentUserId, currentUserName, openRecord, children }: {
  client: SupabaseClient;
  projectId: string;
  snapshot: OperationSnapshot;
  buildings: BuildingOption[];
  parties: ProjectParty[];
  companyEmployees: InternalMember[];
  currentUserId: string;
  currentUserName: string;
  openRecord: (tab: string, recordId: string) => void;
  children: ReactNode;
}) {
  const { language } = useLanguage();
  const permissions = useProjectPermissions();
  const peopleQuery = useQuery({
    queryKey: ["project-people", projectId],
    queryFn: () => loadProjectPeople(client, projectId),
    staleTime: 5 * 60_000,
    networkMode: "always",
  });
  // F11: the Project Documents register, for exact revision references (paged past the API cap).
  const documentsQuery = useQuery({
    queryKey: ["spec-document-revisions", projectId],
    queryFn: async () => {
      const [documents, revisions] = await Promise.all([
        // V5-03: the Location block takes a drawing's building and level, and pins the file of the chosen revision.
        // G03: and the drawing's grid, so a pin fills the exact location (Form Steps & Location L3).
        pageAll((from: number, to: number) => client.from("project_documents").select("id,document_number,title,current_revision_id,document_type,building_ids,level_node_id,discipline,drawing_grid").eq("project_id", projectId).order("id").range(from, to), 50000),
        pageAll((from: number, to: number) => client.from("project_document_revisions").select("id,document_id,revision,review_status,uploaded_at,superseded_at,file_id").eq("project_id", projectId).order("id").range(from, to), 100000),
      ]);
      // Read as "no revisions", a replaced drawing would look valid.
      if (revisions.error && !schemaFeatureMissing(revisions.error, ["project_document_revisions"])) throw revisions.error;
      // A database before migration 202611270007 has no level column: read the register without it.
      if (documents.error && /drawing_grid/.test(documents.error.message ?? "")) {
        const withoutGrid = await pageAll((from: number, to: number) => client.from("project_documents").select("id,document_number,title,current_revision_id,document_type,building_ids,level_node_id,discipline").eq("project_id", projectId).order("id").range(from, to), 50000);
        if (!withoutGrid.error) return { documents: (withoutGrid.data ?? []) as SpecDocument[], revisions: (revisions.data ?? []) as SpecRevision[] };
      }
      if (documents.error && /level_node_id/.test(documents.error.message ?? "")) {
        const older = await pageAll((from: number, to: number) => client.from("project_documents").select("id,document_number,title,current_revision_id,document_type,building_ids,discipline").eq("project_id", projectId).order("id").range(from, to), 50000);
        return { documents: (older.data ?? []) as SpecDocument[], revisions: (revisions.data ?? []) as SpecRevision[] };
      }
      // A database without the register (or a user without access) offers no documents.
      return { documents: (documents.data ?? []) as SpecDocument[], revisions: (revisions.data ?? []) as SpecRevision[] };
    },
    staleTime: 60_000,
  });
  const revisionsUnknown = !documentsQuery.data && (documentsQuery.isError || documentsQuery.fetchStatus === "paused");
  const refetchDocuments = documentsQuery.refetch;
  const refreshDocuments = useCallback(() => { void refetchDocuments(); }, [refetchDocuments]);
  const people = useMemo(() => {
    const listed = peopleQuery.data ?? [];
    if (listed.length) return listed.map((person) => ({ ...person, role: person.role.split(", ").map((name) => roleName(name, language)).join(", ") }));
    // A database without the people function still offers the company staff it knows.
    return companyEmployees.map((member) => ({ id: member.userId, name: member.displayName?.trim() || member.email, role: member.projectRoles.find((role) => role.projectId === projectId)?.roleName ?? "" }));
  }, [companyEmployees, language, peopleQuery.data, projectId]);
  const records = useMemo(() => buildRecordDirectory({ ...snapshot, buildings })
    .filter((entry) => ["finding", "ncr", "hse", "inspection", "register"].includes(entry.kind) && entry.code)
    .map((entry) => ({ id: entry.id, kind: entry.kind, registerType: entry.kind === "register" ? entry.subtitle : undefined, code: entry.code, title: entry.title, linkSpec: entry.linkSpec, linkedRefs: entry.linkedRefs, partyId: entry.partyId ?? null })), [buildings, snapshot]);
  const markerReadings = useMemo(() => readingsOf(snapshot.registerEntries), [snapshot.registerEntries]);
  const locations = useMemo(() => {
    const names = new Map(buildings.map((building) => [building.id, building.name]));
    return [
      ...buildings.map((building) => ({ id: `building:${building.id}`, label: building.name })),
      ...snapshot.locationNodes.filter((node) => node.status !== "archived").map((node) => ({ id: node.id, label: `${names.get(node.building_id) ?? ""} · ${node.code} ${node.name}`.trim() })),
    ];
  }, [buildings, snapshot.locationNodes]);
  const canReview = permissions.can("findings.verify") || permissions.can("reports.review");
  const value = useMemo(() => ({
    people,
    parties: parties.map((party) => ({ id: party.id, name: party.name, type: party.type })),
    records,
    markerReadings,
    locations,
    documents: documentsQuery.data?.documents ?? [],
    revisions: documentsQuery.data?.revisions ?? [],
    revisionsUnknown,
    refreshDocuments,
    config: snapshot.settings?.spec_configuration ?? null,
    findingDeadlines: snapshot.settings?.finding_deadlines,
    canDecide: (form: SpecFormKey) => canReview || ((form === "hse" || form === "hse_incident") && permissions.can("hse.manage")) || (form === "inspection" && permissions.can("inspections.manage")),
    canSeeSensitive: permissions.can("hse.manage"),
    currentUser: currentUserId ? { id: currentUserId, name: currentUserName } : null,
    translate: (item: string) => specLabel(item, language),
    openRecord: (ref: string) => {
      const [kind, id] = ref.split(":");
      if (!id) return;
      openRecord((recordKindTabs as Record<string, string>)[kind] ?? "home", id);
    },
  }), [documentsQuery.data, revisionsUnknown, refreshDocuments, canReview, currentUserId, currentUserName, language, locations, markerReadings, openRecord, parties, people, permissions, records, snapshot.settings?.finding_deadlines, snapshot.settings?.spec_configuration]);
  return <SpecDirectoryProvider value={value}>{children}</SpecDirectoryProvider>;
}
