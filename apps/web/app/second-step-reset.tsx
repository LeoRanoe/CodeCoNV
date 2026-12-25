"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Loader2, ShieldOff } from "lucide-react";
import { askConfirm } from "@/app/ask-dialog";
import { isPinAccountEmail } from "@/lib/forms/pin-accounts";
import { useLanguage } from "@/lib/i18n";
import { validAccessToken } from "@/lib/supabase/access-token";
import type { InternalMember } from "@/lib/supabase/data";
import { userFacingError } from "@/lib/user-facing-error";

/** For a lost phone: an administrator removes the authenticator of somebody else, who then signs in with the password. */
export function SecondStepReset({ client, organizationId, currentUserId, member, onDone, onError }: {
  client: SupabaseClient;
  organizationId: string;
  currentUserId: string;
  member: InternalMember;
  onDone: (message: string) => void;
  onError: (message: string) => void;
}) {
  const { text } = useLanguage();
  const [busy, setBusy] = useState(false);
  if (member.userId === currentUserId || member.membershipStatus !== "active" || member.accessStatus !== "active" || isPinAccountEmail(member.email)) return null;
  const name = member.displayName || member.email;

  const reset = async () => {
    if (!(await askConfirm({
      title: text(`Reset two-step verification of ${name}?`, `Tweestapsverificatie van ${name} resetten?`),
      note: text(
        "The authenticator is removed. Until a new one is set, the password alone is enough to sign in. This is kept in the history.",
        "De authenticator wordt verwijderd. Tot er een nieuwe is ingesteld, is het wachtwoord genoeg om aan te melden. Dit blijft in de geschiedenis staan.",
      ),
      action: text("Reset", "Resetten"),
      danger: true,
    }))) return;
    setBusy(true);
    onError("");
    onDone("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { authorization: `Bearer ${await validAccessToken(client)}`, "content-type": "application/json" },
        body: JSON.stringify({ organizationId, userId: member.userId }),
      });
      const data = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(data?.error ?? "De tweestapsverificatie kon niet worden gereset.");
      onDone(text(`Two-step verification of ${name} was reset.`, `De tweestapsverificatie van ${name} is gereset.`));
    } catch (caught) {
      onError(userFacingError(caught, text));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="member-extra-actions">
      <button className="ui-button ui-button--quiet ui-button--md" type="button" disabled={busy} onClick={() => void reset()}>
        {busy ? <Loader2 className="spin" size={15} aria-hidden="true" /> : <ShieldOff size={15} aria-hidden="true" />} {text("Reset two-step verification", "Tweestapsverificatie resetten")}
      </button>
    </div>
  );
}
