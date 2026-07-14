import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

/**
 * Haalt de echte tickets (user stories) op van het workshop-scrumbord.
 * API: GET https://scrum-board-navy.vercel.app/api/tickets
 * Elk ticket heeft id, title, description (met daarin de acceptatiecriteria) en status.
 * Overrid de basis-URL desgewenst via env SCRUM_BOARD_URL.
 */

const BOARD_URL = process.env.SCRUM_BOARD_URL ?? 'https://scrum-board-navy.vercel.app';

const ticketSchema = z.object({
  id: z.number(),
  title: z.string(),
  description: z.string(),
  status: z.string(),
});

export const scrumboardTool = createTool({
  id: 'get-scrumboard-cards',
  description:
    'Haalt tickets (user stories) op van het scrumbord via de API. De acceptatiecriteria staan in het ' +
    'description-veld van elk ticket. Filter optioneel op een ticket-id (getal, bv. 6). Zonder filter komen ' +
    'alle tickets terug. Gebruik de description/acceptatiecriteria als basis voor concrete testcases.',
  inputSchema: z.object({
    ticketId: z
      .number()
      .optional()
      .describe('Optioneel: ticket-id om te filteren, bv. 6. Leeg = alle tickets.'),
  }),
  outputSchema: z.object({
    board: z.string(),
    count: z.number(),
    tickets: z.array(ticketSchema),
  }),
  execute: async (inputData) => {
    const res = await fetch(`${BOARD_URL}/api/tickets`);
    if (!res.ok) {
      throw new Error(`Scrumbord ophalen mislukt (${res.status}): ${await res.text()}`);
    }
    const data = (await res.json()) as { tickets: z.infer<typeof ticketSchema>[] };
    const all = data.tickets ?? [];
    const tickets = inputData.ticketId ? all.filter((t) => t.id === inputData.ticketId) : all;

    return {
      board: BOARD_URL,
      count: tickets.length,
      tickets,
    };
  },
});
