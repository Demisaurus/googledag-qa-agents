---
name: diff-security-scan
description: Lichte agentic security-review van de huidige code-wijziging. Scant de git-diff op veelvoorkomende kwetsbaarheden (secrets, injectie, onveilige input-afhandeling, ontbrekende authz) en geeft per bevinding een risico en fix.
---

# Diff security-scan skill

Voer een snelle, gerichte security-review uit op **alleen de huidige wijziging** (git diff). Bedoeld als
agentic check tijdens development — niet als vervanging van een volledige security-audit.

## Wanneer gebruiken
Wanneer de gebruiker vraagt om een "security check", "kwetsbaarheden scannen" of vlak voor een PR met
wijzigingen die input, auth, netwerk of secrets raken.

## Stappen

1. Draai `git diff` (of `git diff main...HEAD`) en beperk je analyse tot de gewijzigde regels + directe context.
2. Controleer gericht op:
   - **Secrets** in code/committed config (API-keys, tokens, wachtwoorden).
   - **Injectie** (SQL/command/prompt-injectie) via ongevalideerde input.
   - **Onveilige input-afhandeling** (ontbrekende validatie/escaping, path traversal).
   - **Authz/authn** (endpoints of acties zonder controle, te ruime scopes/allowedDomains).
   - **Onveilige defaults** (bv. alle domeinen toegestaan terwijl er secrets meegaan).
3. Negeer bevindingen buiten de diff, tenzij de wijziging een bestaand risico duidelijk verergert.

## Output-format

```
## Security-scan: <n bestanden>
- [HOOG/MIDDEL/LAAG] <bestand:regel> — <bevinding>
  Risico: <impact>
  Fix: <concrete oplossing>
```

Als er niets gevonden is: zeg dat expliciet en noem welke categorieën je hebt gecontroleerd.
Rapporteer alleen echte, onderbouwde bevindingen — geen speculatieve of generieke waarschuwingen.
