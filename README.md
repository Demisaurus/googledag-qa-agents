# Googledag — Agentic QA-pipeline (Mastra + Browser Use)

Hands-on workshopproject: een **agentic pipeline** met eigen agents en tools, lokaal draaiend in de
**Mastra Playground**. Twee agents werken samen:

1. **Testplan-agent** — genereert concrete testcases uit **meerdere bronnen**: een GitHub pull request
   én een scrumbord (met acceptatiecriteria).
2. **Browser-agent** — voert die testcases **zelfstandig uit in een echte browser** via Browser Use Cloud.

Daarnaast zitten er **agent skills** in `.claude/skills/` voor agentic quality checks tijdens development.

Alles is gethematiseerd rond de publieke oefen-webshop **https://www.saucedemo.com**, zodat de browser-agent
tegen een échte, stabiele site kan draaien (login: `standard_user` / `secret_sauce`).

---

## 1. Setup

Vereist: Node.js 20+ (getest op 22).

```shell
npm install            # dependencies (staan al geïnstalleerd na scaffolding)
cp .env.example .env   # vul je keys in
```

Vul in `.env`:

| Variabele             | Nodig?      | Waar vandaan |
|-----------------------|-------------|--------------|
| `ANTHROPIC_API_KEY`   | verplicht   | https://console.anthropic.com — LLM voor beide agents |
| `BROWSER_USE_API_KEY` | verplicht*  | https://cloud.browser-use.com/settings (begint met `bu_`) |
| `GITHUB_TOKEN`        | optioneel   | github.com → Settings → Developer settings → Tokens. Alleen nodig voor private repos of hogere rate limits |

\* Alleen de browser-agent heeft de Browser Use-key nodig. De testplan-agent werkt zonder.

## 2. Draaien in de Playground

```shell
npm run dev
```

Open **http://localhost:4111** (Mastra Studio/Playground). Daar vind je:

- **Agents → Testplan Agent** — vraag bv.:
  > "Genereer testcases voor card SWAG-101."
  of met een echte PR erbij:
  > "Genereer testcases voor SWAG-140 en neem PR https://github.com/owner/repo/pull/123 mee."

- **Agents → Browser Agent** — plak een testcase en laat 'm uitvoeren, bv.:
  > "Voer uit op https://www.saucedemo.com: log in met standard_user/secret_sauce en controleer dat de URL /inventory.html bevat."

- **Workflows → qa-workflow** — de volledige pipeline in één run. Input:
  ```json
  { "cardId": "SWAG-101", "maxCases": 1 }
  ```
  → testplan-agent maakt de testcases → browser-agent voert de eerste `maxCases` uit → je krijgt een
  markdown-rapport met geslaagd/gefaald.

> Tip: begin met `maxCases: 1` — elke browser-taak draait live in de cloud (~1–2 min en verbruikt credits).

## 3. Projectstructuur

```
src/mastra/
  index.ts                     # registreert agents + workflow bij Mastra
  schemas.ts                   # gedeeld zod-schema voor testcases/testplan
  agents/
    testplan-agent.ts          # genereert testcases uit PR + scrumbord
    browser-agent.ts           # voert testcases uit via Browser Use
  tools/
    github-pr-tool.ts          # echte GitHub PR ophalen (titel, body, diffs)
    scrumboard-tool.ts         # leest data/scrumboard.json
    browser-use-tool.ts        # Browser Use Cloud v2: taak starten + pollen
  workflows/
    qa-workflow.ts             # bord/PR -> testplan -> browser -> rapport
data/
  scrumboard.json              # mock scrumbord met acceptatiecriteria
.claude/skills/
  qa-gate/                     # agentic quality-gate op de git-diff
  diff-security-scan/          # lichte security-review op de git-diff
```

## 4. Agent skills (quality checks tijdens development)

In je AI-editor (Claude Code / Cursor) kun je de skills in `.claude/skills/` aanroepen op je huidige
wijziging, vóór je een PR opent:

- **qa-gate** — checkt testdekking van acceptatiecriteria, edge cases en regressierisico op de git-diff.
- **diff-security-scan** — lichte security-review (secrets, injectie, authz) op de git-diff.

Zo laat je al tijdens het coderen agentic checks meelopen.

## 5. Zelf uitbreiden

- Voeg cards toe in `data/scrumboard.json` (of vervang de tool door een echte Jira/Trello-koppeling).
- Richt de browser-agent op je eigen applicatie: pas de `targetUrl` en `allowedDomains` aan.
- Maak nieuwe tools met `createTool` en hang ze aan een agent via `tools: { ... }`.
