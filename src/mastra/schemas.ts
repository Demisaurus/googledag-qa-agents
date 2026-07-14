import { z } from 'zod';

/** Eén concrete testcase, gegenereerd door de testplan-agent. */
export const testCaseSchema = z.object({
  id: z.string().describe('Kort id, bv. "TC-01"'),
  title: z.string().describe('Korte titel van de testcase'),
  source: z.string().describe('Waar komt deze case vandaan? Bv. "SWAG-101" en/of "PR-diff"'),
  priority: z.enum(['high', 'medium', 'low']),
  preconditions: z.string().describe('Beginsituatie / voorwaarden'),
  steps: z.array(z.string()).describe('Concrete, uitvoerbare stappen in de browser'),
  expectedResult: z.string().describe('Duidelijk verifieerbare verwachte uitkomst'),
});

export const testPlanSchema = z.object({
  feature: z.string().describe('De feature/scope waarvoor getest wordt'),
  targetUrl: z.string().describe('De URL waar de tests tegenaan draaien'),
  testCases: z.array(testCaseSchema),
});

export type TestCase = z.infer<typeof testCaseSchema>;
export type TestPlan = z.infer<typeof testPlanSchema>;
