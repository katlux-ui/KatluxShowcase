# [TASK-184] Audit superficial branch coverage tests, expand package thresholds, and review commit b75c946 (Umbrella Tracker)

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:57:59.754Z
- **Updated**: 2026-12-02
- **Closed At**: 2026-12-02T09:56:27.003Z

---

## 1. Objective

Umbrella tracker split into single-concern tasks per the One Task = One Concern policy:

| Sub-Task | Status | Package / Scope | Focus |
| :--- | :--- | :--- | :--- |
| `[TASK-184-01]` | `[x] CLOSED` | `@katlux/providers` | Review and remediate unintended production code change in `encryptionBatchHelpers.ts` |
| `[TASK-184-02]` | `[x] CLOSED` | `@katlux/providers` | Audit & strengthen `DataProvider` `*.branches*.spec.ts` tests (21 files) |
| `[TASK-184-03]` | `[x] CLOSED` | `@katlux/providers` | Audit & strengthen `EncryptionProvider` `*.branches*.spec.ts` tests (19 files) |
| `[TASK-184-04]` | `[x] CLOSED` | `@katlux/providers` | Audit & strengthen `CacheProvider`, `RequestProvider`, and `utils` `*.branches*.spec.ts` tests (15 files) |
| `[TASK-184-05]` | `[x] CLOSED` | `@katlux/toolkit` | Audit & strengthen `@katlux/toolkit` `*.branches*.spec.ts` tests (13 files) |
| `[TASK-184-06]` | `[x] CLOSED` | Monorepo (`vitest.config.ts`) | Expand Vitest coverage `include` and per-package thresholds across all 9 workspace packages |

---

## 2. Scope & Requirements

See linked child tasks `TASK-184-01` through `TASK-184-06`.

---

## 3. Subtasks

- [x] **TASK-184-01**: Review and remediate unintended production code change in encryptionBatchHelpers (`[x] CLOSED`)
- [x] **TASK-184-02**: Audit and strengthen DataProvider branch coverage specs (`[x] CLOSED`)
- [x] **TASK-184-03**: Audit and strengthen EncryptionProvider branch coverage specs (`[x] CLOSED`)
- [x] **TASK-184-04**: Audit and strengthen CacheProvider, RequestProvider, and utils branch coverage specs (`[x] CLOSED`)
- [x] **TASK-184-05**: Audit and strengthen @katlux/toolkit branch coverage specs (`[x] CLOSED`)
- [x] **TASK-184-06**: Expand Vitest per-package coverage thresholds across all 9 packages (`[x] CLOSED`)

---

## 4. Acceptance Criteria

- [x] `TASK-184-01` closed: Unintended production code behavior change from commit `b75c946` is reviewed and reverted or properly documented/tested
- [x] `TASK-184-02` through `TASK-184-05` closed: All `*.branches*.spec.ts` suites verify actual behavior instead of executing lines with trivial/missing assertions
- [x] `TASK-184-06` closed: Branch coverage thresholds are enforced across all 9 packages rather than only globally and in 2 packages
