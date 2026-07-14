import { createStep, createWorkflow } from '@mastra/core/workflows';
import { z } from 'zod';
import { testPlanSchema, type TestPlan } from '../schemas';

/**
 * Agentic QA-pipeline:
 *   1. planStep     -> Testplan-agent genereert testcases uit scrumbord (+ optionele PR).
 *   2. executeStep  -> Browser-agent voert de testcases zelfstandig uit in een echte browser.
 *   3. rapport      -> Markdown-samenvatting geslaagd/gefaald.
 *
 * Draai deze workflow interactief in de Mastra Playground (npm run dev -> localhost:4111).
 */

/** Haalt JSON uit de tekst van een agent, ook als het in een ```json code-fence staat. */
function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('Geen JSON gevonden in agent-output.');
  return JSON.parse(candidate.slice(start, end + 1));
}

const planStep = createStep({
  id: 'generate-test-plan',
  description: 'Testplan-agent genereert testcases uit scrumbord + PR',
  inputSchema: z.object({
    cardId: z.string().optional().describe('Scrumbord card-id, bv. "SWAG-101". Leeg = hele bord.'),
    prUrl: z.string().optional().describe('Optionele PR-URL om ook codewijzigingen mee te nemen.'),
    maxCases: z.number().default(2).describe('Max. aantal testcases dat daadwerkelijk in de browser wordt uitgevoerd.'),
  }),
  outputSchema: z.object({
    testPlan: testPlanSchema,
    maxCases: z.number(),
  }),
  execute: async ({ inputData, mastra }) => {
    const agent = mastra?.getAgent('testplanAgent');
    if (!agent) throw new Error('testplanAgent niet gevonden');

    const prompt = `Genereer een testplan.
${inputData.cardId ? `Focus op scrumbord-card: ${inputData.cardId}.` : 'Gebruik alle relevante cards van het scrumbord.'}
${inputData.prUrl ? `Neem ook de wijzigingen uit deze PR mee: ${inputData.prUrl}.` : ''}

Gebruik je tools om de bronnen op te halen. Antwoord UITSLUITEND met JSON die exact dit schema volgt:
{
  "feature": string,
  "targetUrl": string,
  "testCases": [
    { "id": string, "title": string, "source": string, "priority": "high"|"medium"|"low",
      "preconditions": string, "steps": string[], "expectedResult": string }
  ]
}`;

    const res: any = await agent.generate(prompt);
    const testPlan = testPlanSchema.parse(extractJson(res.text)) as TestPlan;
    return { testPlan, maxCases: inputData.maxCases };
  },
});

const executeStep = createStep({
  id: 'execute-test-cases',
  description: 'Browser-agent voert de testcases uit in een echte browser',
  inputSchema: z.object({
    testPlan: testPlanSchema,
    maxCases: z.number(),
  }),
  outputSchema: z.object({
    report: z.string(),
  }),
  execute: async ({ inputData, mastra }) => {
    const agent = mastra?.getAgent('browserAgent');
    if (!agent) throw new Error('browserAgent niet gevonden');

    const { testPlan, maxCases } = inputData;
    const cases = testPlan.testCases.slice(0, maxCases);
    const lines: string[] = [
      `# QA-rapport: ${testPlan.feature}`,
      `Target: ${testPlan.targetUrl}`,
      `Uitgevoerd: ${cases.length} van ${testPlan.testCases.length} testcases`,
      '',
    ];

    for (const tc of cases) {
      const prompt = `Voer deze testcase uit in de browser en rapporteer of hij GESLAAGD of GEFAALD is.

Target-URL: ${testPlan.targetUrl}
Testcase ${tc.id}: ${tc.title}
Preconditie: ${tc.preconditions}
Stappen:
${tc.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}
Verwachte uitkomst: ${tc.expectedResult}`;

      const res: any = await agent.generate(prompt);
      lines.push(`## ${tc.id} — ${tc.title}`, res.text ?? '(geen resultaat)', '');
    }

    return { report: lines.join('\n') };
  },
});

export const qaWorkflow = createWorkflow({
  id: 'qa-workflow',
  inputSchema: z.object({
    cardId: z.string().optional().describe('Scrumbord card-id, bv. "SWAG-101". Leeg = hele bord.'),
    prUrl: z.string().optional().describe('Optionele PR-URL om codewijzigingen mee te nemen.'),
    maxCases: z.number().default(2).describe('Max. aantal testcases dat in de browser wordt uitgevoerd.'),
  }),
  outputSchema: z.object({
    report: z.string(),
  }),
})
  .then(planStep)
  .then(executeStep);

qaWorkflow.commit();
