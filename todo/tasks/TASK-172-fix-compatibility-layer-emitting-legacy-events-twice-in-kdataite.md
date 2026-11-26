# [TASK-172] Fix compatibility layer emitting legacy events twice in KDataIterator and KTreePicker

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:53:51.982Z
- **Updated**: 2026-11-26

---

## 1. Objective

The compatibility layer emits legacy events twice: old event names that were restored after being removed on November 10 are being triggered in both the component layer and the logic layer.

Affected files: `KDataIterator.global.vue:126, 130`, `KDataIterator.logic.ts:138, 142`, `KTreePicker.logic.ts:157-163`

---

## 2. Scope & Requirements

`KDataIterator.global.vue:126, 130`, `KDataIterator.logic.ts:138, 142`, `KTreePicker.logic.ts:157-163`

---

## 3. Notes

Pre-opensource architectural decision: Consider deleting the deprecated legacy event compatibility aliases (@page-change, @change, @scroll-state-change, @task-change) completely instead of maintaining a compat bridge (cleaner API, fewer AI tokens, resolves CHANGELOG.md drift in TASK-188). Otherwise deduplicate emission between component and logic layers.

---

## 4. Acceptance Criteria

- [ ] Emit each compatibility/legacy event only once per user/programmatic action (deduplicate between component and logic layers).
