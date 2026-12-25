# Bug reproduction: `timeTravel()` drops a sibling's resume label, so `resume({ label })` delivers the approval to the wrong `.parallel()` arm

`.parallel([a, b])`, both arms suspend with their own resume label
(`approve-a`, `approve-b`). Then `run.timeTravel({ step: 'a' })`.

`timeTravel()` keeps arm `b`'s step record (`status: 'suspended'`, `suspendPayload`
intact) but **drops `b` from `resumeLabels` and `suspendedPaths`**. From then on
arm `b` cannot be resumed correctly:

- `run.resume({ step: 'b' })` is refused: `This workflow step "b" was not suspended.
  Available suspended steps: [a]`.
- `run.resume({ label: 'approve-b' })` does **not** fail. The label lookup misses, the
  step id falls back to auto-detection, the only entry left in `suspendedPaths` is `a`,
  and **bob's approval is delivered to arm `a`**, with no error and no warning.

For parallel approvals that means one approval is silently applied to the wrong arm
while the arm that was waiting for it stays suspended.

## Expected vs actual

| | `resumeLabels` | `suspendedPaths` | `b.status` |
| --- | --- | --- | --- |
| Before `timeTravel` | `approve-a`, `approve-b` | `a`, `b` | `suspended` |
| **After `timeTravel`** | `approve-a` only | `a` only | `suspended` |

| Call after `timeTravel` | Expected | **Actual** |
| --- | --- | --- |
| `resume({ step: 'b' })` | resumes `b` | **rejected**, `Available suspended steps: [a]` |
| `resume({ label: 'approve-b' })` | resumes `b` | **resumes `a` with bob's data** |

## Steps to reproduce

```bash
npm install
npm run repro
```

Output:

```
BEFORE resumeLabels   = {"approve-a":{"stepId":"a"},"approve-b":{"stepId":"b"}}
BEFORE suspendedPaths = {"a":[0,0],"b":[0,1]}
BEFORE b.status       = suspended
BEFORE b.suspendPayload = {"who":"b"}
AFTER  resumeLabels   = {"approve-a":{"stepId":"a"}}
AFTER  suspendedPaths = {"a":[0,0]}
AFTER  b.status       = suspended
AFTER  b.suspendPayload = {"who":"b"}
---
resume {step: b} -> rejected This workflow step "b" was not suspended. Available suspended steps: [a]

resume {label: approve-b} -> suspended (no error)
a.output        = {"approvedBy":"bob"}
b.status        = suspended
b.output        = null
step invocations= ["a<-fresh","b<-fresh","a<-fresh","a<-bob"]

bob's approval went to a: true
```

No API keys, no LLM provider, no database and no Docker services are needed.
`InMemoryStore` is used and the workflow contains no agent or tool.

## Controls that behave correctly

On the same workflow **without** `timeTravel()`:

- `resume({ label: 'approve-b' })` delivers bob's data to arm `b`
  (`step invocations` ends with `b<-bob`).
- an unknown label is rejected with `Multiple suspended steps found: [a], [b]`,
  it is never silently redirected to another step.

## Files

| File | Purpose |
| --- | --- |
| `repro.ts` | Starts a run, time travels to arm `a`, then resumes arm `b` by step id and by label |
| `src/mastra/workflows/parallel-approvals.ts` | The `.parallel()` block and its two approval steps |
| `src/mastra/index.ts` | Mastra instance (`InMemoryStore`, no logger) |

## Environment

- `@mastra/core` 1.91.0
- `zod` 4.6.7
- Node v24.24.0, npm 11.21.3
- OS: Linux (Ubuntu 22.04)
- Package manager: npm
