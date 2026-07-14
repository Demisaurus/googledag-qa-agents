import { createStep, createWorkflow } from '@mastra/core/workflows';
import { z } from 'zod';
import { postComment, waitForVercelPreview } from '../github';
import { runBrowserTask } from '../browser-use';

/**
 * PR-gedreven agentic QA-pipeline (CI/CD), input { pullRequestUrl }:
 *   1. generate-test-plan   -> testplan-agent leest PR + scrumbord -> testcases
 *   2. post-test-plan       -> testplan als PR-comment
 *   3. wait-for-preview     -> wacht op de Vercel preview-URL (via vercel[bot]-comment)
 *   4. execute-tests        -> browser-tests tegen de preview-URL
 *   5. post-test-report     -> rapport (✅/❌) als PR-comment
 *
 * De data wordt expliciet door de stappen heen doorgegeven.
 */

const testCaseSchema = z.object({
  title: z.string(),
  description: z.string().describe('Bevat "Steps: 1) ... 2) ..." en "Expected: ..."'),
});

const planCarry = z.object({
  pullRequestUrl: z.string(),
  needsTesting: z.boolean(),
  testCases: z.array(testCaseSchema),
});

const previewCarry = planCarry.extend({ previewUrl: z.string() });

const resultCarry = z.object({
  pullRequestUrl: z.string(),
  needsTesting: z.boolean(),
  results: z.array(
    z.object({
      title: z.string(),
      status: z.enum(['success', 'fail']),
      resultDescription: z.string().optional(),
    }),
  ),
});

/** Haalt JSON uit agent-tekst, ook uit een ```json code-fence. */
function extractJson(text: string): any {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('Geen JSON gevonden in agent-output.');
  return JSON.parse(candidate.slice(start, end + 1));
}

// --- Stap 1: testplan genereren --------------------------------------------
const generateTestPlanStep = createStep({
  id: 'generate-test-plan',
  inputSchema: z.object({ pullRequestUrl: z.string() }),
  outputSchema: planCarry,
  execute: async ({ inputData, mastra }) => {
    const agent = mastra?.getAgent('testplanAgent');
    if (!agent) throw new Error('testplanAgent niet gevonden');

    const prompt = `Analyseer deze pull request en genereer een testplan voor de Demo Webshop.
Pull request: ${inputData.pullRequestUrl}

Gebruik je tools om (a) de PR-diff op te halen en (b) de bijbehorende user story op het scrumbord te vinden
(match op titel/onderwerp; de acceptatiecriteria staan in de ticket-description).

Bepaal of deze wijziging getest moet worden (needsTesting). Docs-only/triviale PR's hoeven niet.
Antwoord UITSLUITEND met JSON volgens dit schema:
{
  "needsTesting": boolean,
  "testCases": [
    { "title": string, "description": "Steps: 1) ... 2) ... Expected: ..." }
  ]
}
Zorg dat elke description concrete, in de browser uitvoerbare stappen bevat plus een objectief verifieerbare "Expected:".`;

    const res: any = await agent.generate(prompt);
    const parsed = extractJson(res.text);
    return {
      pullRequestUrl: inputData.pullRequestUrl,
      needsTesting: Boolean(parsed.needsTesting),
      testCases: Array.isArray(parsed.testCases) ? parsed.testCases : [],
    };
  },
});

// --- Stap 2: testplan als PR-comment ---------------------------------------
const postTestPlanStep = createStep({
  id: 'post-test-plan',
  inputSchema: planCarry,
  outputSchema: planCarry,
  execute: async ({ inputData }) => {
    const { pullRequestUrl, needsTesting, testCases } = inputData;
    const body = !needsTesting
      ? '## ✅ Geen tests nodig\n\nDeze wijziging vereist geen browsertests.'
      : `## 🧪 Testplan\n\n${testCases
          .map((tc) => `### ${tc.title}\n${tc.description}`)
          .join('\n\n---\n\n')}`;
    await postComment(pullRequestUrl, body);
    return inputData;
  },
});

// --- Stap 3: wachten op Vercel preview -------------------------------------
const waitForPreviewStep = createStep({
  id: 'wait-for-preview',
  inputSchema: planCarry,
  outputSchema: previewCarry,
  execute: async ({ inputData }) => {
    if (!inputData.needsTesting) return { ...inputData, previewUrl: '' };
    const previewUrl = await waitForVercelPreview(inputData.pullRequestUrl);
    return { ...inputData, previewUrl };
  },
});

// --- Stap 4: tests uitvoeren tegen de preview ------------------------------
const executeTestsStep = createStep({
  id: 'execute-tests',
  inputSchema: previewCarry,
  outputSchema: resultCarry,
  execute: async ({ inputData }) => {
    const { pullRequestUrl, needsTesting, testCases, previewUrl } = inputData;
    if (!needsTesting) return { pullRequestUrl, needsTesting, results: [] };

    const host = (() => {
      try {
        return new URL(previewUrl).host;
      } catch {
        return undefined;
      }
    })();

    const results = [];
    for (const tc of testCases) {
      try {
        const task = `Ga naar ${previewUrl} en voer deze testcase uit: "${tc.title}". ${tc.description}
Bepaal op basis van de verwachte uitkomst of de test GESLAAGD of GEFAALD is.`;
        const r = await runBrowserTask(task, host ? [host] : undefined);
        results.push({
          title: tc.title,
          status: (r.isSuccess === true ? 'success' : 'fail') as 'success' | 'fail',
          resultDescription: r.output?.slice(0, 1000),
        });
      } catch (err) {
        results.push({
          title: tc.title,
          status: 'fail' as const,
          resultDescription: `Error: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }
    return { pullRequestUrl, needsTesting, results };
  },
});

// --- Stap 5: rapport als PR-comment ----------------------------------------
const postReportStep = createStep({
  id: 'post-test-report',
  inputSchema: resultCarry,
  outputSchema: z.object({ success: z.boolean(), passed: z.number(), failed: z.number() }),
  execute: async ({ inputData }) => {
    const { pullRequestUrl, needsTesting, results } = inputData;
    if (!needsTesting) return { success: true, passed: 0, failed: 0 };

    const passed = results.filter((r) => r.status === 'success').length;
    const failed = results.length - passed;
    const body = `## 📋 Testrapport — ${passed}/${results.length} geslaagd\n\n${results
      .map((r) => {
        const emoji = r.status === 'success' ? '✅' : '❌';
        const detail = r.resultDescription
          ? '\n' + r.resultDescription.split('\n').map((l) => `> ${l}`).join('\n')
          : '';
        return `${emoji} **${r.title}**${detail}`;
      })
      .join('\n\n')}`;
    await postComment(pullRequestUrl, body);
    return { success: true, passed, failed };
  },
});

export const prWorkflow = createWorkflow({
  id: 'pr-workflow',
  inputSchema: z.object({
    pullRequestUrl: z.string().describe('PR-URL, bv. https://github.com/owner/demo-webshop/pull/3'),
  }),
  outputSchema: z.object({ success: z.boolean(), passed: z.number(), failed: z.number() }),
})
  .then(generateTestPlanStep)
  .then(postTestPlanStep)
  .then(waitForPreviewStep)
  .then(executeTestsStep)
  .then(postReportStep);

prWorkflow.commit();
