---
name: qa-gate
description: Agentic quality-gate voor de huidige code-wijziging. Draait vóór een PR een reeks QA-checks — dekking van acceptatiecriteria, testbaarheid, edge cases en regressierisico — op basis van de git-diff en het scrumbord.
---

# QA-gate skill

Voer een agentic quality-check uit op de **huidige wijziging** (git diff), zodat problemen al tijdens
development zichtbaar worden in plaats van pas in de testfase.

## Wanneer gebruiken
Roep deze skill aan vlak voordat je een pull request opent, of wanneer de gebruiker vraagt om een
"QA-check", "quality gate" of "testdekking-check" op de huidige branch.

## Stappen

1. **Bepaal de wijziging.** Draai `git diff --stat` en `git diff` (of `git diff main...HEAD`) om te zien
   wat er is veranderd. Vat kort samen welk gedrag/feature dit raakt.

2. **Koppel aan acceptatiecriteria.** Haal de tickets op van het scrumbord
   (`curl -s https://scrum-board-navy.vercel.app/api/tickets`). Zoek het/de ticket(s) die bij deze
   wijziging horen (op basis van bestandsnamen, functienamen of de PR-titel). De acceptatiecriteria
   staan in het `description`-veld van het ticket.

3. **Controleer per criterium de dekking.** Geef voor elk acceptatiecriterium aan:
   - ✅ gedekt door de wijziging + (bestaande of nieuwe) test, of
   - ⚠️ deels gedekt, of
   - ❌ niet gedekt / geen test.

4. **Edge cases & foutpaden.** Benoem minstens 3 randgevallen of foutpaden die de diff introduceert of
   raakt en die (nog) niet getest lijken (bv. lege input, ongeldige login, netwerkfout, race condition).

5. **Regressierisico.** Benoem welke bestaande functionaliteit door deze wijziging geraakt kan worden.

6. **Concreet testadvies.** Stel 3–6 concrete, uitvoerbare testcases voor (stappen + verwachte uitkomst)
   die je zou toevoegen. Formuleer ze zó dat de `browser-agent` uit dit project ze direct kan uitvoeren.

## Output-format

Lever een compacte markdown-rapportage:

```
## QA-gate: <feature/scope>
**Diff:** <n bestanden, korte samenvatting>

### Dekking acceptatiecriteria
- [SWAG-xxx] <criterium> — ✅/⚠️/❌ <onderbouwing>

### Edge cases zonder dekking
- ...

### Regressierisico
- ...

### Voorgestelde testcases
1. <titel> — Stappen: ... — Verwacht: ...
```

Wees streng maar concreet: geen algemeenheden, altijd verwijzen naar echte bestanden/criteria uit de diff.
