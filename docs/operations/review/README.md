# Reviewmateriaal

- `HANDLEIDING-RAPID-VERIFY-NL.md`: stappen met schermnamen, verwachte resultaten en screenshots (`screenshots/`, Nederlandstalig, gemaakt op de reviewdata).
- `KLANTBERICHT-NL.md`: kopieerbaar bericht met de eerste klik.
- `REVIEWCHECKLIST-NL.md`: compacte checklist.

## Reviewproject opbouwen (alleen test- of lokale omgeving)
Het script weigert elke niet-lokale Supabase-host, zodat fictieve data niet in klantproductie komt.
1. `apps/web/tests/e2e/seed-review-project.mjs`: maakt project `REVIEW-001`, de drie accounts (hoofdtoezichthouder, opdrachtgever, aannemer) en een BOQ-item. Wachtwoorden worden per keer gegenereerd en buiten de repository bewaard (`CODECO_REVIEW_CREDENTIALS`, standaard in de tijdelijke map); deel ze via het bestaande veilige kanaal.
2. `CODECO_REVIEW=1 npx playwright test review-project-documents --project=desktop-office` (met de fake-Blob-stack): registreert bestek (C30/37), certificaten (C25/30 en C30/37) en werkbewijs, maakt twee leveringen en één werkitem en ondertekent het voorbeeld dat voldoet.
3. Schermafbeeldingen vernieuwen: zet `CODECO_REVIEW_SHOTS=<map>` bij dezelfde opdracht.

## Beschikbaarheid voor de klant
Een geautoriseerde reviewomgeving met uitrol van deze versie is niet bevestigd. Lokaal draait de reviewversie op `http://127.0.0.1:3290`, niet bereikbaar voor de klant. Klanttoegang, een externe uitrol en het delen van inloggegevens vragen eerst toestemming.
