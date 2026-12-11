# Opleveroverzicht voor de klantreview van 7 december 2026

Status: de verplichte eisen zijn aangetoond (gate lokaal groen, rollen 10/10 op de reviewomgeving) en de reviewers kunnen inloggen op de reviewomgeving. Open punten staan onderaan; de rapportconverter is op de reviewomgeving niet ingesteld.

## Versie
- Branch `v5/oplevering`, worktree `D:/CodeCoNV-oplevering`.
- Eindcommit: zie het opleverregister (`docs/operations/client-spec-audit/V5-OPLEVERREGISTER.md`, laatste sectie). Gate groen op `50e2602` (logs in `v5/gate-50e2602`); daarna alleen documentatie gewijzigd. Alles is lokaal gecommit; niets is gepusht, samengevoegd of uitgerold.

## Review-URL
- **https://codeco-review.vercel.app**: aparte reviewomgeving (Vercel-project `codeco-review`, niet het productieproject) met het niet-productie Supabase-project `codeco-staging` en een eigen privé Blob-opslag. Daarin staat alleen de synthetische reviewdata (REVIEW-001, REVIEW-002 en de 10 testaccounts); eerdere gegevens in dat project zijn gewist. Het productieproject, de productiedatabase en de productie-Blob zijn niet aangeraakt.
- Aangetoond op die URL: bereikbaar zonder Vercel-login (HTTP 200), echte login per rol 10/10 (inclusief buitenstaander), reviewdocumenten, leveringen, werkitem en voorbeeldcontrole aangemaakt via de app.
- Lokaal blijft dezelfde review ook op `http://127.0.0.1:3290` beschikbaar (alleen deze machine).
- Beperking: geen e-mail- of pushmeldingen en geen rapportconverter in die omgeving (geen sleutels ingesteld); de geplande-rapporten-cron draait er zonder converter. Rapportdownloads uit de handleiding zijn lokaal getest, niet op de reviewomgeving.

## Accounts per rol
Zie `ACCOUNTS-NL.md` (rol, testgebruikersnaam, project, eerste klik). Wachtwoorden staan in `C:\Users\lrano\codeco-review-secrets\credentials.json`, buiten de repository, en gaan alleen via het afgesproken veilige kanaal naar de reviewer.

## Documenten
- Handleiding: `HANDLEIDING-RAPID-VERIFY-NL.md` (met Nederlandse schermafbeeldingen).
- Reviewchecklist: `REVIEWCHECKLIST-NL.md` (per scenario account, voorbeeldrecord, eerste klik, verwacht resultaat).
- Rolcontrole: `ROLTEST-UITKOMSTEN-NL.md`.
- Klantbericht: `KLANTBERICHT-NL.md`.

## Testresultaten
Zie het opleverregister, sectie "Reviewvoorbereiding 06-12-2026" en de gate-map `docs/operations/client-spec-audit/v5/gate-50e2602`.

## Wat getest kan worden
Alles in de checklist, op https://codeco-review.vercel.app met de accounts uit `ACCOUNTS-NL.md` (wachtwoorden uit `credentials-staging.json`, via het veilige kanaal), op desktop, tablet en telefoon. Niet te testen op de reviewomgeving: rapportdownloads via de converter en meldingen per e-mail of push.

## Open
- Geautoriseerde reviewomgeving (hierboven).
- Productie-uitrol: migratie `202611290001` en het uitrolbesluit rond geplande rapporten (converter) uit het register; ongewijzigd.
- Oudere rol `contractor` houdt `records.create` (F10).
