import { mastra } from './src/mastra/index';
import { approvalsWorkflow } from './src/mastra/workflows/parallel-approvals';

const calls: string[] = [];
(globalThis as any).__approvalCalls = calls;

const run = await approvalsWorkflow.createRun();
await run.start({ inputData: { item: 0 } });

const store = (await mastra.getStorage()!.getStore('workflows'))!;
const load = () =>
  store.loadWorkflowSnapshot({ workflowName: 'parallel-approvals', runId: run.runId }) as Promise<any>;

const dump = async (tag: string) => {
  const snap: any = await load();
  console.log(`${tag} resumeLabels   =`, JSON.stringify(snap.resumeLabels));
  console.log(`${tag} suspendedPaths =`, JSON.stringify(snap.suspendedPaths));
  console.log(`${tag} b.status       =`, snap.context.b?.status);
  console.log(`${tag} b.suspendPayload =`, JSON.stringify(snap.context.b?.suspendPayload));
};

await dump('BEFORE');

// Time travel to arm `a` only. Arm `b` is still pending and must stay resumable.
await run.timeTravel({ step: 'a', inputData: { item: 0 } });

await dump('AFTER ');
console.log('---');

// 1) Resuming arm `b` by its step id is refused, even though its record says `suspended`.
const byStep: any = await run
  .resume({ step: 'b', resumeData: { approver: 'bob' } })
  .catch((e: any) => ({ status: 'rejected', error: e }));
console.log('resume {step: b} ->', byStep.status, byStep.error?.message ?? '(no error)');
console.log('');

// 2) Resuming arm `b` by its label silently delivers bob's approval to arm `a`.
const byLabel: any = await run
  .resume({ label: 'approve-b', resumeData: { approver: 'bob' } })
  .catch((e: any) => ({ status: 'rejected', error: e }));
console.log('resume {label: approve-b} ->', byLabel.status, byLabel.error?.message ?? '(no error)');

const snap: any = await load();
console.log('a.output        =', JSON.stringify(snap.context.a?.output ?? null));
console.log('b.status        =', snap.context.b?.status);
console.log('b.output        =', JSON.stringify(snap.context.b?.output ?? null));
console.log('step invocations=', JSON.stringify(calls));
console.log('');
console.log(
  "bob's approval went to a:",
  snap.context.a?.output?.approvedBy === 'bob' && snap.context.b?.status === 'suspended',
);

process.exit(0);
