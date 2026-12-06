# Rolcontrole reviewproject: uitkomsten

Elke rol logde echt in een eigen browsersessie; de handelingen met de rechten van die gebruiker (eigen token). Spec: `apps/web/tests/e2e/review-roles.spec.ts`. Datum: 6 december 2026 (Paramaribo), tegen de lokale teststack. "Toegestaan" en "Geweigerd" zijn de uitkomst; het resultaat telt als geslaagd wanneer de uitkomst gelijk is aan de verwachting (10 van 10 tests).

## Hoofdtoezichthouder (review-supervisor)

| Handeling | Verwacht | Uitkomst | Melding |
| --- | --- | --- | --- |
| sidebar shows Rapid Verify | toegestaan | toegestaan |  |
| verify a work item (UI: Akkoord) | toegestaan | toegestaan |  |
| both Rapid Verify entries are offered (EN) | toegestaan | toegestaan |  |
| sign a spec compliance check | toegestaan | toegestaan |  |
| see the other project REVIEW-002 | geweigerd | geweigerd | geen rijen zichtbaar |
| reject contractor evidence with a reason (UI: Afgekeurd) | toegestaan | toegestaan |  |

## Aannemer (review-contractor, oude rol)

| Handeling | Verwacht | Uitkomst | Melding |
| --- | --- | --- | --- |
| lands in the contractor portal, no supervisor workspace | toegestaan | toegestaan |  |
| submit evidence on the shared action | toegestaan | toegestaan |  |
| record a verification | geweigerd | geweigerd | 42501 No right to verify this record |
| sign a spec compliance check | geweigerd | geweigerd | 42501 Only a verifier of this project may record a compliance check |
| create a register entry (legacy role, not tested: it keeps records.create, see F10) | toegestaan | toegestaan | documented, not a refusal |
| approve the client item | geweigerd | geweigerd | P0002 Not found |
| resubmit after the rejection | toegestaan | toegestaan |  |

## Aannemer · vertegenwoordiger

| Handeling | Verwacht | Uitkomst | Melding |
| --- | --- | --- | --- |
| lands in the contractor portal, no supervisor workspace | toegestaan | toegestaan |  |
| record a verification | geweigerd | geweigerd | 42501 No right to verify this record |
| sign a spec compliance check | geweigerd | geweigerd | 42501 Only a verifier of this project may record a compliance check |
| create a register entry | geweigerd | geweigerd | 42501 Missing records.create permission |
| approve the client item | geweigerd | geweigerd | P0002 Not found |

## Opdrachtgever (oude rol)

| Handeling | Verwacht | Uitkomst | Melding |
| --- | --- | --- | --- |
| Rapid Verify is not offered | geweigerd | geweigerd |  |
| record a verification | geweigerd | geweigerd | 42501 No right to verify this record |
| approve the item routed for approval | geweigerd | geweigerd | P0002 Not found |

## Opdrachtgever · goedkeurder

| Handeling | Verwacht | Uitkomst | Melding |
| --- | --- | --- | --- |
| approve the item routed for approval | toegestaan | toegestaan |  |
| record a verification | geweigerd | geweigerd | 42501 No right to verify this record |

## Project Manager

| Handeling | Verwacht | Uitkomst | Melding |
| --- | --- | --- | --- |
| modules in the sidebar | toegestaan | toegestaan | Overzicht · Werkruimte · Acties · Rapid Verify · Projectdocumenten · Registraties & foto's · Rapporten · Aanne |
| both Rapid Verify entries are offered (NL) | toegestaan | toegestaan |  |
| sign a spec compliance check | toegestaan | toegestaan |  |
| see the other project REVIEW-002 | geweigerd | geweigerd | geen rijen zichtbaar |
| respond as a contractor in the portal | geweigerd | geweigerd | P0002 Not found |

## HSE-functionaris

| Handeling | Verwacht | Uitkomst | Melding |
| --- | --- | --- | --- |
| modules in the sidebar | toegestaan | toegestaan | Overzicht · Werkruimte · Acties · Rapid Verify · Projectdocumenten · Registraties & foto's · Rapporten · Aanne |
| both Rapid Verify entries are offered (NL) | toegestaan | toegestaan |  |
| sign a spec compliance check | toegestaan | toegestaan |  |
| see the other project REVIEW-002 | geweigerd | geweigerd | geen rijen zichtbaar |
| respond as a contractor in the portal | geweigerd | geweigerd | P0002 Not found |

## Inspecteur

| Handeling | Verwacht | Uitkomst | Melding |
| --- | --- | --- | --- |
| modules in the sidebar | toegestaan | toegestaan | Overzicht · Werkruimte · Acties · Rapid Verify · Projectdocumenten · Registraties & foto's · Rapporten · Aanne |
| both Rapid Verify entries are offered (NL) | toegestaan | toegestaan |  |
| sign a spec compliance check | geweigerd | geweigerd | 42501 Only a verifier of this project may record a compliance check |
| see the other project REVIEW-002 | geweigerd | geweigerd | geen rijen zichtbaar |
| respond as a contractor in the portal | geweigerd | geweigerd | P0002 Not found |

## Projectbeheerder

| Handeling | Verwacht | Uitkomst | Melding |
| --- | --- | --- | --- |
| modules in the sidebar | toegestaan | toegestaan | Overzicht · Werkruimte · Acties · Rapid Verify · Projectdocumenten · Registraties & foto's · Rapporten · Aanne |
| list internal access of the organisation | toegestaan | toegestaan |  |

## Buitenstaander (zonder toegang tot REVIEW-001)

| Handeling | Verwacht | Uitkomst | Melding |
| --- | --- | --- | --- |
| REVIEW-001 is not in the project list | geweigerd | geweigerd |  |
| direct record link with project id shows nothing | geweigerd | geweigerd |  |
| read register entries of REVIEW-001 | geweigerd | geweigerd | geen rijen zichtbaar |
| read files of REVIEW-001 | geweigerd | geweigerd | geen rijen zichtbaar |
| download a REVIEW-001 file by direct link | geweigerd | geweigerd | HTTP 401 |
| create a register entry in REVIEW-001 | geweigerd | geweigerd | 42501 Missing records.create permission |
| sign a compliance check in REVIEW-001 | geweigerd | geweigerd | 42501 Only a verifier of this project may record a compliance check |

Opmerking: de oudere rol `contractor` kan nog records aanmaken (open punt F10). Die handeling is niet als weigering getest en staat in de tabel als niet getest.
