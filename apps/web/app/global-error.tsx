"use client";

import Link from "next/link";
import { OwnLanguage } from "@/lib/i18n";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="access-shell">
          <section className="access-card state-card" role="alert">
            <h1><OwnLanguage en="The app could not be opened" nl="De app kon niet worden geopend" /></h1>
            <p><OwnLanguage en="Try again. What you last entered may not be saved." nl="Probeer opnieuw. Wat je het laatst invulde is misschien niet opgeslagen." /></p>
            <div className="system-actions">
              <button className="ui-button ui-button--primary ui-button--md" type="button" onClick={reset}><OwnLanguage en="Try again" nl="Opnieuw proberen" /></button>
              <Link className="ui-button ui-button--quiet ui-button--md" href="/supervisie"><OwnLanguage en="Workspace" nl="Werkruimte" /></Link>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
