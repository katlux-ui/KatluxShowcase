# [TASK-295] Umbrella: Sweep stale 'high-entropy / safe' wording for national ID and phone fields

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: Documentation
- **Type**: `Documentation`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:26:08.159Z
- **Updated**: 2026-12-25

---

## 1. Objective

Only the blind-index showcase page was checked. It now classifies SSN, tax ID, national ID and phone as AES-GCM only and warns against blind-indexing them. Other surfaces may still call document ID numbers or phone numbers high-entropy or safe to blind-index, steering users toward offline-enumerable tokens. Documentation only; no implementation. Subtasks cover each surface.

---

## 2. Scope & Requirements

- Align every surface with the threat-model matrix: bounded or structured identifiers (national ID, document number, SSN, tax ID, phone) must not be blind-indexed.
- Subtasks deliver the sweep per surface.
- Rule: whenever usage or guidance changes, showcase pages, MCP manifests (rebuild generated data) and skill files must all be updated together.

---

## 3. Notes

Re-milestoned to pre-opensource (Batch C — Stale High-Entropy Wording Sweep; normalized from 'post opensource').

---

## 4. Subtasks

- [x] **TASK-295-01**: Sweep MCP manifests for stale high-entropy wording and rebuild generated data (`[x] CLOSED`)
- [x] **TASK-295-02**: Sweep skill files for stale high-entropy wording (`[x] CLOSED`)
- [x] **TASK-295-03**: Sweep showcase pages and examples for stale high-entropy wording (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [ ] All subtasks closed.
