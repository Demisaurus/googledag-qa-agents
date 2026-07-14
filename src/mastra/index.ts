import { Mastra } from '@mastra/core/mastra';
import { PinoLogger } from '@mastra/loggers';
import { VercelDeployer } from '@mastra/deployer-vercel';

import { testplanAgent } from './agents/testplan-agent';
import { browserAgent } from './agents/browser-agent';
import { prWorkflow } from './workflows/qa-workflow';

export const mastra = new Mastra({
  agents: { testplanAgent, browserAgent },
  workflows: { prWorkflow },
  // Serverless (Vercel) heeft een ephemeral filesystem, dus geen file-based storage.
  // Voor deze stateless PR-workflow is persistente storage niet nodig.
  deployer: new VercelDeployer(),
  logger: new PinoLogger({ name: 'Mastra', level: 'info' }),
});
