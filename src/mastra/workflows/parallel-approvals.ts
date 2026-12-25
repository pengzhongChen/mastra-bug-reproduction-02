import { createWorkflow, createStep } from '@mastra/core/workflows';
import { z } from 'zod';

const itemSchema = z.object({ item: z.number() });

/** Each arm suspends with its own resume label, like parallel approvals. */
const approval = (id: string) =>
  createStep({
    id,
    inputSchema: itemSchema,
    resumeSchema: z.object({ approver: z.string() }),
    outputSchema: z.object({ approvedBy: z.string() }),
    execute: async ({ resumeData, suspend }) => {
      const calls: string[] = (globalThis as any).__approvalCalls ?? [];
      calls.push(`${id}<-${resumeData ? resumeData.approver : 'fresh'}`);
      return resumeData === undefined
        ? await suspend({ who: id }, { resumeLabel: `approve-${id}` })
        : { approvedBy: resumeData.approver };
    },
  });

export const approvalsWorkflow = createWorkflow({
  id: 'parallel-approvals',
  inputSchema: itemSchema,
  outputSchema: z.any(),
})
  .parallel([approval('a'), approval('b')])
  .commit();
