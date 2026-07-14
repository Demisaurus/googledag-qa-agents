/**
 * Gedeelde Browser Use Cloud (v2) client: start een taak en poll tot klaar.
 * Vereist BROWSER_USE_API_KEY.
 */

const BASE_URL = 'https://api.browser-use.com/api/v2';
const POLL_INTERVAL_MS = 3000;
const MAX_WAIT_MS = 5 * 60 * 1000;

export interface BrowserTaskResult {
  status: string;
  isSuccess: boolean | null;
  output: string;
  taskId: string;
}

function apiKey(): string {
  const key = process.env.BROWSER_USE_API_KEY;
  if (!key) {
    throw new Error(
      'BROWSER_USE_API_KEY ontbreekt. Maak een key aan op https://cloud.browser-use.com/settings (begint met "bu_").',
    );
  }
  return key;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Voert één browser-taak uit en wacht op het eindresultaat. */
export async function runBrowserTask(task: string, allowedDomains?: string[]): Promise<BrowserTaskResult> {
  const key = apiKey();

  const createRes = await fetch(`${BASE_URL}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Browser-Use-API-Key': key },
    body: JSON.stringify({ task, ...(allowedDomains ? { allowedDomains } : {}) }),
  });
  if (!createRes.ok) {
    throw new Error(`Browser Use taak aanmaken mislukt (${createRes.status}): ${await createRes.text()}`);
  }
  const { id: taskId } = (await createRes.json()) as { id: string };

  const deadline = Date.now() + MAX_WAIT_MS;
  let last: any = {};
  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS);
    const res = await fetch(`${BASE_URL}/tasks/${taskId}`, { headers: { 'X-Browser-Use-API-Key': key } });
    if (!res.ok) throw new Error(`Browser Use status ophalen mislukt (${res.status}): ${await res.text()}`);
    last = await res.json();
    if (last.status === 'finished' || last.status === 'stopped') break;
  }

  return {
    status: last.status ?? 'unknown',
    isSuccess: typeof last.isSuccess === 'boolean' ? last.isSuccess : null,
    output: typeof last.output === 'string' ? last.output : JSON.stringify(last.output ?? ''),
    taskId,
  };
}
