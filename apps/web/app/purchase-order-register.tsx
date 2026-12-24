"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Loader2, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { materialCategories, materialGroups, sharedUnits } from "@/lib/forms/spec-catalogue";
import { purchaseOrderLinkSpec } from "@/lib/forms/link-prefill.mjs";
import { createRegisterEntry } from "@/lib/supabase/operations";
import { userFacingError } from "@/lib/user-facing-error";

type Entry = { id: string; register_type: string; status: string; entry_number: string; details: { spec?: Record<string, string> } | null };
type Party = { id: string; name: string };

const emptyDraft = { poNumber: "", supplierId: "", group: "", category: "", specification: "", ordered: "", unit: "" };

/**
 * Management → Purchase orders (Excel Materials Delivery row 5, v5.0): the project's purchase orders, so a delivery
 * picks its PO first and takes supplier, material and the remaining ordered quantity from it. The package asks for a
 * linkable PO "where available", not for a purchasing process: an order is entered here once, by Supervision.
 */
export function PurchaseOrderRegister({ client, projectId, canEdit }: { client: SupabaseClient; projectId: string; canEdit: boolean }) {
  const { text } = useLanguage();
  const queryClient = useQueryClient();
  const key = ["purchase-orders", projectId];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [entries, parties] = await Promise.all([
        client.from("project_register_entries").select("id,register_type,status,entry_number,details").eq("project_id", projectId).in("register_type", ["purchase_order", "delivery"]),
        client.from("parties").select("id,name").eq("project_id", projectId).eq("active", true).eq("party_type", "supplier").order("name"),
      ]);
      if (entries.error) throw entries.error;
      if (parties.error) throw parties.error;
      return { entries: (entries.data ?? []) as Entry[], suppliers: (parties.data ?? []) as Party[] };
    },
  });
  const [draft, setDraft] = useState(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const entries = useMemo(() => query.data?.entries ?? [], [query.data]);
  const orders = entries.filter((entry) => entry.register_type === "purchase_order" && entry.status !== "cancelled");
  const suppliers = query.data?.suppliers ?? [];
  const categories = draft.group ? materialCategories[draft.group] ?? [] : [];
  const complete = draft.poNumber.trim().length >= 2 && draft.supplierId && draft.group && draft.category && draft.specification.trim().length >= 2
    && draft.ordered !== "" && Number(draft.ordered) >= 0 && draft.unit;

  const add = async () => {
    if (!complete) return;
    const supplier = suppliers.find((party) => party.id === draft.supplierId);
    setBusy(true);
    setError("");
    try {
      await createRegisterEntry(client, {
        projectId,
        buildingId: null,
        type: "purchase_order",
        title: `${draft.poNumber.trim()} · ${supplier?.name ?? ""}`.slice(0, 240),
        details: {
          spec: {
            po_number: draft.poNumber.trim(),
            supplier: supplier?.name ?? "",
            supplier_ref: `party:${draft.supplierId}`,
            material_group: draft.group,
            material_category: draft.category,
            material_specification: draft.specification.trim(),
            ordered_quantity: draft.ordered,
            unit: draft.unit,
          },
        },
      });
      setDraft(emptyDraft);
      await queryClient.invalidateQueries({ queryKey: key });
      // The delivery form reads the orders from the shared project snapshot.
      await queryClient.invalidateQueries({ queryKey: ["project-operations", projectId] });
    } catch (caught) {
      setError(userFacingError(caught, text));
    } finally {
      setBusy(false);
    }
  };

  if (query.isLoading) return <p className="portal-loading"><Loader2 className="spin" size={15} /> {text("Loading…", "Laden…")}</p>;
  if (query.error) return <p className="field-error" role="alert">{(query.error as Error).message}</p>;

  return (
    <section className="operation-panel purchase-order-register" aria-label={text("Purchase orders", "Inkooporders")}>
      <div className="operation-form-heading"><div><h2><ClipboardList size={18} aria-hidden="true" /> {text("Purchase orders", "Inkooporders")}</h2></div></div>
      <p className="form-intro">{text("A Materials Delivery picks its purchase order here first; supplier, material and the remaining ordered quantity follow the order.", "Een materiaallevering kiest hier eerst de inkooporder; leverancier, materiaal en de resterende bestelde hoeveelheid volgen de order.")}</p>
      {orders.length ? (
        <div className="portal-table-wrap"><table className="portal-table purchase-order-table">
          <thead><tr><th>{text("PO", "Inkooporder")}</th><th>{text("Supplier", "Leverancier")}</th><th>{text("Material", "Materiaal")}</th><th>{text("Ordered", "Besteld")}</th><th>{text("Still to deliver", "Nog te leveren")}</th></tr></thead>
          <tbody>
            {orders.map((order) => {
              const spec = order.details?.spec ?? {};
              const remaining = purchaseOrderLinkSpec(order, entries).ordered_quantity ?? "";
              return (
                <tr key={order.id}>
                  <td>{spec.po_number || order.entry_number}</td>
                  <td>{spec.supplier}</td>
                  <td>{[spec.material_category, spec.material_specification].filter(Boolean).join(" · ")}</td>
                  <td>{spec.ordered_quantity} {spec.unit}</td>
                  <td>{remaining} {spec.unit}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      ) : (
        <p className="form-helper">{text("No purchase orders yet. A delivery can still type its PO reference.", "Nog geen inkooporders. Een levering kan de inkoopreferentie ook typen.")}</p>
      )}
      {canEdit ? (
        <div className="form-grid-2 purchase-order-form">
          <label className="form-field"><span>{text("PO number", "Inkoopordernummer")}</span><input value={draft.poNumber} maxLength={60} onChange={(event) => setDraft({ ...draft, poNumber: event.target.value })} /></label>
          <label className="form-field"><span>{text("Supplier", "Leverancier")}</span>
            <select value={draft.supplierId} onChange={(event) => setDraft({ ...draft, supplierId: event.target.value })}>
              <option value="">{suppliers.length ? text("Choose…", "Kies…") : text("No suppliers in the Company Register", "Geen leveranciers in het bedrijvenregister")}</option>
              {suppliers.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
            </select>
          </label>
          <label className="form-field"><span>{text("Material group", "Materiaalgroep")}</span>
            <select value={draft.group} onChange={(event) => setDraft({ ...draft, group: event.target.value, category: "" })}>
              <option value="">{text("Choose…", "Kies…")}</option>
              {materialGroups.map((group) => <option key={group} value={group}>{group}</option>)}
            </select>
          </label>
          <label className="form-field"><span>{text("Material category", "Materiaalcategorie")}</span>
            <select value={draft.category} disabled={!draft.group} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
              <option value="">{text("Choose…", "Kies…")}</option>
              {categories.map((category) => <option key={category.value} value={category.value}>{category.value}</option>)}
            </select>
          </label>
          <label className="form-field"><span>{text("Material description / specification", "Materiaalomschrijving / specificatie")}</span><input value={draft.specification} maxLength={250} onChange={(event) => setDraft({ ...draft, specification: event.target.value })} /></label>
          <label className="form-field"><span>{text("Ordered quantity", "Bestelde hoeveelheid")}</span><input type="number" min={0} step="any" inputMode="decimal" value={draft.ordered} onChange={(event) => setDraft({ ...draft, ordered: event.target.value })} /></label>
          <label className="form-field"><span>{text("Unit", "Eenheid")}</span>
            <select value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value })}>
              <option value="">{text("Choose…", "Kies…")}</option>
              {sharedUnits.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
            </select>
          </label>
          <div className="form-field purchase-order-submit">
            <button className="ui-button ui-button--secondary ui-button--md" type="button" disabled={busy || !complete} onClick={() => void add()}><Plus size={14} /> {text("Add purchase order", "Inkooporder toevoegen")}</button>
          </div>
        </div>
      ) : null}
      {error ? <p className="field-error" role="alert">{error}</p> : null}
    </section>
  );
}
