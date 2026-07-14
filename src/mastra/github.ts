/**
 * Kleine GitHub-helper voor de PR-workflow: URL parsen, comments lezen en posten.
 * Gebruikt GITHUB_TOKEN uit de env (verplicht om comments te kunnen posten).
 */

const BASE_HEADERS: Record<string, string> = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'googledag-qa-agent',
};

function authHeaders(): Record<string, string> {
  const headers = { ...BASE_HEADERS };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return headers;
}

/** Parseert een PR-URL naar de GitHub REST-basis + nummer. */
export function parseGitHubUrl(url: string): { apiBase: string; owner: string; repo: string; number: number } {
  const match = url.match(/github\.com\/(.+?)\/(.+?)\/(?:pull|issues)\/(\d+)/);
  if (!match) throw new Error(`Ongeldige GitHub-URL: ${url}`);
  const [, owner, repo, number] = match;
  return { apiBase: `https://api.github.com/repos/${owner}/${repo}`, owner, repo, number: Number(number) };
}

export interface GitHubComment {
  id: number;
  body: string;
  user: { login: string } | null;
  created_at: string;
}

/** Haalt alle issue/PR-comments op. */
export async function getIssueComments(prUrl: string): Promise<GitHubComment[]> {
  const { apiBase, number } = parseGitHubUrl(prUrl);
  const res = await fetch(`${apiBase}/issues/${number}/comments?per_page=100`, { headers: authHeaders() });
  if (!res.ok) throw new Error(`GitHub comments ophalen mislukt (${res.status}): ${await res.text()}`);
  return (await res.json()) as GitHubComment[];
}

/** Post een (markdown) comment op de PR. Vereist GITHUB_TOKEN. */
export async function postComment(prUrl: string, body: string): Promise<void> {
  if (!process.env.GITHUB_TOKEN) {
    throw new Error('GITHUB_TOKEN ontbreekt — nodig om PR-comments te posten.');
  }
  const { apiBase, number } = parseGitHubUrl(prUrl);
  const res = await fetch(`${apiBase}/issues/${number}/comments`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  if (!res.ok) throw new Error(`GitHub comment posten mislukt (${res.status}): ${await res.text()}`);
}

/**
 * Pollt de PR-comments tot de Vercel-bot een preview-URL heeft geplaatst.
 * Geeft de preview-URL terug, of gooit na timeout.
 */
export async function waitForVercelPreview(prUrl: string, maxWaitMs = 3 * 60 * 1000, pollMs = 5000): Promise<string> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const comments = await getIssueComments(prUrl);
    for (const c of comments) {
      if (c.user?.login === 'vercel[bot]' && c.body) {
        const m =
          c.body.match(/\[(?:Visit Preview|Preview)\]\((https:\/\/[^)]+)\)/i) ||
          c.body.match(/(https:\/\/[^\s)]+\.vercel\.app[^\s)]*)/i);
        if (m) return m[1];
      }
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }
  throw new Error('Geen Vercel preview-URL gevonden binnen de wachttijd.');
}
