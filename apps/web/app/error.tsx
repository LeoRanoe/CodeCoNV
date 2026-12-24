"use client";

import Image from "next/image";
import Link from "next/link";
import { Home, RefreshCw, TriangleAlert } from "lucide-react";
import { OwnLanguage } from "@/lib/i18n";

export default function ErrorScreen({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="access-shell">
      <section className="access-card state-card" role="alert" aria-labelledby="error-title">
        <div className="access-brand">
          <Image src="/codeco-logo.png" alt="CODECO Construction Designers & Consultants N.V." width={2651} height={1248} priority />
        </div>
        <span className="state-icon"><TriangleAlert size={26} /></span>
        <h1 id="error-title"><OwnLanguage en="Something went wrong" nl="Er ging iets mis" /></h1>
        <p><OwnLanguage en="What you last entered may not be saved. Try again or go back to the workspace." nl="Wat je het laatst invulde is misschien niet opgeslagen. Probeer opnieuw of ga terug naar de werkruimte." /></p>
        <div className="system-actions">
          <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={reset}><RefreshCw size={15} /> <OwnLanguage en="Try again" nl="Opnieuw proberen" /></button>
          <Link className="ui-button ui-button--quiet ui-button--md" href="/supervisie"><Home size={15} /> <OwnLanguage en="Workspace" nl="Werkruimte" /></Link>
        </div>
      </section>
    </main>
  );
}
