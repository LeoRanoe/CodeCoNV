# Opleveroverzicht voor de klantreview van 7 december 2026

Status: **niet "gereed voor klantreview"**. De verplichte eisen zijn lokaal aangetoond (zie Testresultaten), maar de bedoelde reviewers kunnen niet inloggen: er is geen geautoriseerde reviewomgeving. Wat morgen wel kan, staat onderaan.

## Versie
- Branch `v5/oplevering`, worktree `D:/CodeCoNV-oplevering`.
- Eindcommit: zie het opleverregister (`docs/operations/client-spec-audit/V5-OPLEVERREGISTER.md`, laatste sectie). Kandidaat voor de gate: `50e2602`. Alles is lokaal gecommit; niets is gepusht, samengevoegd of uitgerold.

## Review-URL of toegangsblokkade
- Er is geen geautoriseerde externe reviewomgeving bevestigd. Een uitrol, een tunnel of het delen van inloggegevens met de klant vraagt eerst uw toestemming; die is niet gegeven en niet aangenomen.
- Lokaal draait de review op `http://127.0.0.1:3290` (alleen op deze machine). Dat is geldig voor een review aan deze computer (scherm delen of zelf klikken), niet voor externe toegang.
- Het klantbericht (`KLANTBERICHT-NL.md`) heeft daarom nog een open plek voor de review-URL.
- Beslissing nodig van u: reviewomgeving uitrollen (preview-uitrol met een aparte, niet-productie Supabase-database en Blob-opslag) of de review aan deze machine houden.

## Accounts per rol
Zie `ACCOUNTS-NL.md` (rol, testgebruikersnaam, project, eerste klik). Wachtwoorden staan in `C:\Users\lrano\codeco-review-secrets\credentials.json`, buiten de repository, en gaan alleen via het afgesproken veilige kanaal naar de reviewer.

## Documenten
- Handleiding: `HANDLEIDING-RAPID-VERIFY-NL.md` (met Nederlandse schermafbeeldingen).
- Reviewchecklist: `REVIEWCHECKLIST-NL.md` (per scenario account, voorbeeldrecord, eerste klik, verwacht resultaat).
- Rolcontrole: `ROLTEST-UITKOMSTEN-NL.md`.
- Klantbericht: `KLANTBERICHT-NL.md`.

## Testresultaten
Zie het opleverregister, sectie "Reviewvoorbereiding 06-12-2026" en de gate-map `docs/operations/client-spec-audit/v5/gate-50e2602`.

## Wat morgen wel getest kan worden
Alles in de checklist, lokaal op deze machine met de accounts uit `ACCOUNTS-NL.md`, op desktop, tablet en telefoon (browser met apparaatemulatie). Wat een externe reviewer pas kan zodra een omgeving bestaat: zelf inloggen vanaf een eigen apparaat.

## Open
- Geautoriseerde reviewomgeving (hierboven).
- Productie-uitrol: migratie `202611290001` en het uitrolbesluit rond geplande rapporten (converter) uit het register; ongewijzigd.
- Oudere rol `contractor` houdt `records.create` (F10).
