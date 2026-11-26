# [TASK-167] Surface window fetch errors and clear permanent skeleton in useVirtualDataset

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:47.965Z
- **Updated**: 2026-11-26

---

## 1. Objective

When a virtual window fetch fails, the UI displays a permanent skeleton loader while `error` remains empty/unset. Neither the user nor the developer receives any error feedback or state update.

Affected files: `useVirtualDataset.ts:292-296`

---

## 2. Scope & Requirements

`useVirtualDataset.ts:292-296`

---

## 3. Acceptance Criteria

- [ ] Failed window fetches populate the error state/ref.
- [ ] The permanent skeleton state is cleared or replaced with an error state so users and developers can observe and handle the failure.
