import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/**
 * Leest het (mock) scrumbord uit data/scrumboard.json.
 * Dit simuleert een bord-export uit bv. Jira/Azure Boards: elke card heeft
 * acceptatiecriteria die de "source of truth" vormen voor de testcases.
 */

const cardSchema = z.object({
  id: z.string(),
  title: z.string(),
  type: z.string(),
  status: z.string(),
  priority: z.string(),
  description: z.string(),
  acceptanceCriteria: z.array(z.string()),
});

/**
 * Zoekt data/scrumboard.json robuust: onder Mastra Studio draait het proces met een
 * andere working directory, dus we lopen vanaf de cwd omhoog tot we het bestand vinden.
 */
function findBoardPath(): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    const candidate = resolve(dir, 'data', 'scrumboard.json');
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break; // filesystem-root bereikt
    dir = parent;
  }
  throw new Error(
    'data/scrumboard.json niet gevonden (gezocht vanaf ' + process.cwd() + ' omhoog).',
  );
}

async function loadBoard() {
  const path = findBoardPath();
  const raw = await readFile(path, 'utf-8');
  return JSON.parse(raw) as {
    board: string;
    sprint: string;
    targetUrl: string;
    notes: string;
    cards: z.infer<typeof cardSchema>[];
  };
}

export const scrumboardTool = createTool({
  id: 'get-scrumboard-cards',
  description:
    'Haalt cards (user stories) met acceptatiecriteria op van het scrumbord. ' +
    'Filter optioneel op een specifieke card-id (bv. "SWAG-101"). Zonder filter komen alle cards terug. ' +
    'Gebruik de acceptatiecriteria als basis voor concrete testcases.',
  inputSchema: z.object({
    cardId: z
      .string()
      .optional()
      .describe('Optioneel: exacte card-id om te filteren, bijv. "SWAG-101". Leeg = alle cards.'),
  }),
  outputSchema: z.object({
    board: z.string(),
    sprint: z.string(),
    targetUrl: z.string(),
    cards: z.array(cardSchema),
  }),
  execute: async (inputData) => {
    const board = await loadBoard();
    const cards = inputData.cardId
      ? board.cards.filter((c) => c.id.toLowerCase() === inputData.cardId!.toLowerCase())
      : board.cards;

    return {
      board: board.board,
      sprint: board.sprint,
      targetUrl: board.targetUrl,
      cards,
    };
  },
});
