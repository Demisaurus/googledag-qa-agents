import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

/**
 * Voert een taak zelfstandig uit in een echte browser via de Browser Use Cloud API (v2).
 * Vereist BROWSER_USE_API_KEY (begint met "bu_") in je .env.
 *
 * Flow: POST /tasks -> id -> GET /tasks/{id} pollen tot status 'finished' of 'stopped'.
 * Docs: https://docs.browser-use.com
 */

const BASE_URL = 'https://api.browser-use.com/api/v2';
const POLL_INTERVAL_MS = 3000;
const MAX_WAIT_MS = 5 * 60 * 1000; // 5 minuten

// JSON-schema dat we aan Browser Use meegeven zodat het een gestructureerd oordeel teruggeeft.
const STRUCTURED_OUTPUT = {
  type: 'object',
  properties: {
    passed: { type: 'boolean', description: 'Is de testcase geslaagd?' },
    summary: { type: 'string', description: 'Korte samenvatting van het resultaat' },
    steps_observed: {
      type: 'array',
      items: { type: 'string' },
      description: 'Wat de agent stap voor stap heeft waargenomen',
    },
    failure_reason: {
      type: 'string',
      description: 'Als gefaald: waarom. Anders leeg.',
    },
  },
  required: ['passed', 'summary'],
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function apiKey(): string {
  const key = process.env.BROWSER_USE_API_KEY;
  if (!key) {
    throw new Error(
      'BROWSER_USE_API_KEY ontbreekt. Maak een key aan op https://cloud.browser-use.com/settings ' +
        '(begint met "bu_") en zet die in je .env.',
    );
  }
  return key;
}

export const browserUseTool = createTool({
  id: 'run-browser-task',
  description:
    'Voert autonoom een taak uit in een echte cloud-browser (Browser Use) en geeft een gestructureerd ' +
    'geslaagd/gefaald-oordeel terug. Geef een heldere, stap-voor-stap taakomschrijving in natuurlijke taal, ' +
    'inclusief de start-URL en verwachte uitkomst. Beperk waar mogelijk de toegestane domeinen.',
  inputSchema: z.object({
    task: z
      .string()
      .describe(
        'Volledige taakomschrijving voor de browser-agent, inclusief start-URL, uit te voeren stappen en ' +
          'de verwachte uitkomst waarop geslaagd/gefaald wordt bepaald.',
      ),
    allowedDomains: z
      .array(z.string())
      .optional()
      .describe('Optioneel: lijst van toegestane domeinen, bv. ["www.saucedemo.com"].'),
    maxSteps: z.number().optional().describe('Optioneel maximum aantal stappen (default door Browser Use bepaald).'),
  }),
  outputSchema: z.object({
    status: z.string(),
    isSuccess: z.boolean().nullable(),
    passed: z.boolean().nullable(),
    summary: z.string(),
    output: z.string(),
    taskId: z.string(),
    liveUrl: z.string().nullable(),
  }),
  execute: async (inputData) => {
    const key = apiKey();

    // 1. Taak aanmaken
    const createRes = await fetch(`${BASE_URL}/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Browser-Use-API-Key': key,
      },
      body: JSON.stringify({
        task: inputData.task,
        structuredOutput: JSON.stringify(STRUCTURED_OUTPUT),
        ...(inputData.allowedDomains ? { allowedDomains: inputData.allowedDomains } : {}),
        ...(inputData.maxSteps ? { maxSteps: inputData.maxSteps } : {}),
      }),
    });

    if (!createRes.ok) {
      throw new Error(`Browser Use taak aanmaken mislukt (${createRes.status}): ${await createRes.text()}`);
    }

    const created = (await createRes.json()) as { id: string; sessionId?: string; liveUrl?: string };
    const taskId = created.id;

    // 2. Pollen tot terminale status
    const deadline = Date.now() + MAX_WAIT_MS;
    let last: any = {};

    while (Date.now() < deadline) {
      await sleep(POLL_INTERVAL_MS);

      const res = await fetch(`${BASE_URL}/tasks/${taskId}`, {
        headers: { 'X-Browser-Use-API-Key': key },
      });
      if (!res.ok) {
        throw new Error(`Browser Use status ophalen mislukt (${res.status}): ${await res.text()}`);
      }
      last = await res.json();

      if (last.status === 'finished' || last.status === 'stopped') {
        break;
      }
    }

    // 3. Resultaat teruggeven. output kan een JSON-string zijn (structuredOutput).
    let passed: boolean | null = null;
    let summary = '';
    const rawOutput: string = typeof last.output === 'string' ? last.output : JSON.stringify(last.output ?? '');
    try {
      const parsed = JSON.parse(rawOutput);
      if (typeof parsed.passed === 'boolean') passed = parsed.passed;
      if (typeof parsed.summary === 'string') summary = parsed.summary;
    } catch {
      summary = rawOutput.slice(0, 500);
    }

    return {
      status: last.status ?? 'unknown',
      isSuccess: typeof last.isSuccess === 'boolean' ? last.isSuccess : null,
      passed,
      summary,
      output: rawOutput,
      taskId,
      liveUrl: last.liveUrl ?? created.liveUrl ?? null,
    };
  },
});
