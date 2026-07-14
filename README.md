# Googledag — Agentic QA-pipeline (Mastra + Browser Use)

Een **PR-gedreven agentic testpijplijn**, lokaal draaibaar in de Mastra Playground én automatisch via
GitHub Actions bij elke pull request. Twee agents werken samen:

1. **Testplan-agent** — leest een **GitHub pull request** + de bijbehorende user story van het
   **scrumbord** en genereert concrete testcases.
2. **Browser-agent** — voert die testcases **zelfstandig uit in een echte browser** via Browser Use Cloud.

Gebruikte workshop-apps:
- **Demo Webshop** (fruitshop): https://demo-webshop.vercel.app
- **Scrum Board** (user stories via API): https://scrum-board-navy.vercel.app/api/tickets

---

## 1. Setup (lokaal)

Vereist: Node.js 20+ (getest op 22).

```shell
npm install
cp .env.example .env   # vul je keys in
npm run dev            # -> http://localhost:4111
```

| Variabele             | Nodig voor            | Waar vandaan |
|-----------------------|-----------------------|--------------|
| `ANTHROPIC_API_KEY`   | beide agents          | console.anthropic.com |
| `BROWSER_USE_API_KEY` | browser-agent         | cloud.browser-use.com/settings (`bu_...`) |
| `GITHUB_TOKEN`        | PR-comments posten    | github.com → Developer settings → Tokens |

## 2. De PR-workflow

De workflow **`prWorkflow`** neemt één input: een pull-request-URL. Stappen:

1. `generate-test-plan` — testplan-agent leest de PR + scrumbord-story → testcases
2. `post-test-plan` — testplan als PR-comment
3. `wait-for-preview` — wacht op de Vercel preview-URL (via de `vercel[bot]`-comment)
4. `execute-tests` — browser-tests tegen de preview-URL
5. `post-test-report` — rapport (✅/❌) als PR-comment

Lokaal testen in de Playground: **Workflows → prWorkflow**, input:
```json
{ "pullRequestUrl": "https://github.com/<jij>/demo-webshop/pull/1" }
```

## 3. CI/CD: automatisch draaien bij elke PR

Architectuur: onze Mastra-pipeline draait **gehost op Vercel**; de `demo-webshop`-repo heeft een
GitHub Action die bij een PR onze workflow triggert.

**a. Deploy deze repo naar Vercel**
- vercel.com → Add New → Project → selecteer deze repo (`googledag-qa-agents`).
- Environment Variables: `ANTHROPIC_API_KEY`, `BROWSER_USE_API_KEY`, `GITHUB_TOKEN`.
- Deploy → noteer je domein-URL (bv. `https://googledag-qa-agents.vercel.app`).

**b. Zet de Action in je demo-webshop fork**
- Kopieer `ci/demo-webshop-pr-review.yml` uit deze repo naar `.github/workflows/pr-review.yml` in je
  demo-webshop fork.
- Vervang beide keer `<JOUW-MASTRA-VERCEL-URL>` door je Vercel-domein (het domein, niet een deployment-URL).
- Geen GitHub secrets nodig — de keys staan op Vercel.

**c. Flow**
1. Maak een user story op het scrumbord.
2. Implementeer de feature in je demo-webshop fork (branch).
3. Open een PR → Vercel bouwt een preview → de Action triggert onze pipeline →
   testplan + testrapport verschijnen als PR-comments.

## 4. Projectstructuur

```
src/mastra/
  index.ts                     # agents + prWorkflow + VercelDeployer
  github.ts                    # PR-URL parsen, comments lezen/posten, preview afwachten
  browser-use.ts               # Browser Use Cloud client (taak starten + pollen)
  agents/
    testplan-agent.ts          # testcases uit PR + scrumbord
    browser-agent.ts           # voert testcases uit (interactief in de Studio)
  tools/
    github-pr-tool.ts          # PR ophalen
    scrumboard-tool.ts         # scrumbord-API (tickets)
    browser-use-tool.ts        # browser-taak als agent-tool
  workflows/
    qa-workflow.ts             # prWorkflow (5 stappen)
ci/
  demo-webshop-pr-review.yml   # GitHub Action-template voor de demo-webshop repo
.claude/skills/                # agentic quality checks tijdens development
```

## 5. Agent skills

In je AI-editor (Claude Code) op je git-diff: **`/qa-gate`** (testdekking) en **`/diff-security-scan`**.
