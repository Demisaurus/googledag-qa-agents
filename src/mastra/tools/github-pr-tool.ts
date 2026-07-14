import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

/**
 * Haalt een echte pull request op via de GitHub REST API.
 * Werkt zonder token op publieke repo's (met lagere rate limits).
 * Zet GITHUB_TOKEN in .env voor hogere limits en toegang tot private repos.
 */

const GITHUB_API = 'https://api.github.com';
const MAX_FILES = 25;
const MAX_PATCH_CHARS = 2500;

function ghHeaders() {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'googledag-qa-agent',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

/** Ondersteunt zowel losse velden als een volledige PR-URL. */
function resolveTarget(input: { prUrl?: string; owner?: string; repo?: string; pullNumber?: number }) {
  if (input.prUrl) {
    const m = input.prUrl.match(/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/);
    if (!m) throw new Error(`Ongeldige PR-URL: ${input.prUrl}`);
    return { owner: m[1], repo: m[2], pullNumber: Number(m[3]) };
  }
  if (input.owner && input.repo && input.pullNumber) {
    return { owner: input.owner, repo: input.repo, pullNumber: input.pullNumber };
  }
  throw new Error('Geef of een prUrl, of owner + repo + pullNumber op.');
}

export const githubPrTool = createTool({
  id: 'get-github-pull-request',
  description:
    'Haalt een pull request op van GitHub: titel, omschrijving, gewijzigde bestanden en (ingekorte) diffs. ' +
    'Geef ofwel een volledige prUrl (https://github.com/owner/repo/pull/123), ofwel owner + repo + pullNumber. ' +
    'Gebruik de wijzigingen om te bepalen welk gedrag getest moet worden.',
  inputSchema: z.object({
    prUrl: z.string().optional().describe('Volledige PR-URL, bv. https://github.com/vercel/next.js/pull/1'),
    owner: z.string().optional().describe('Repo-eigenaar, bv. "vercel"'),
    repo: z.string().optional().describe('Repo-naam, bv. "next.js"'),
    pullNumber: z.number().optional().describe('PR-nummer, bv. 123'),
  }),
  outputSchema: z.object({
    title: z.string(),
    author: z.string(),
    state: z.string(),
    url: z.string(),
    body: z.string(),
    changedFiles: z.number(),
    additions: z.number(),
    deletions: z.number(),
    files: z.array(
      z.object({
        filename: z.string(),
        status: z.string(),
        additions: z.number(),
        deletions: z.number(),
        patch: z.string(),
      }),
    ),
  }),
  execute: async (inputData) => {
    const { owner, repo, pullNumber } = resolveTarget(inputData);

    const prRes = await fetch(`${GITHUB_API}/repos/${owner}/${repo}/pulls/${pullNumber}`, {
      headers: ghHeaders(),
    });
    if (!prRes.ok) {
      throw new Error(`GitHub PR ophalen mislukt (${prRes.status}): ${await prRes.text()}`);
    }
    const pr = (await prRes.json()) as any;

    const filesRes = await fetch(
      `${GITHUB_API}/repos/${owner}/${repo}/pulls/${pullNumber}/files?per_page=${MAX_FILES}`,
      { headers: ghHeaders() },
    );
    if (!filesRes.ok) {
      throw new Error(`GitHub PR-files ophalen mislukt (${filesRes.status}): ${await filesRes.text()}`);
    }
    const filesRaw = (await filesRes.json()) as any[];

    const files = filesRaw.slice(0, MAX_FILES).map((f) => ({
      filename: f.filename as string,
      status: f.status as string,
      additions: (f.additions ?? 0) as number,
      deletions: (f.deletions ?? 0) as number,
      patch: typeof f.patch === 'string' ? f.patch.slice(0, MAX_PATCH_CHARS) : '(geen diff beschikbaar)',
    }));

    return {
      title: pr.title ?? '',
      author: pr.user?.login ?? 'onbekend',
      state: pr.state ?? 'unknown',
      url: pr.html_url ?? `https://github.com/${owner}/${repo}/pull/${pullNumber}`,
      body: (pr.body ?? '').slice(0, 4000),
      changedFiles: pr.changed_files ?? files.length,
      additions: pr.additions ?? 0,
      deletions: pr.deletions ?? 0,
      files,
    };
  },
});
