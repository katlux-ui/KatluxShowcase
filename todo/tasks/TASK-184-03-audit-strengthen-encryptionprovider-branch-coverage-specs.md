# [TASK-184-03] Audit and strengthen EncryptionProvider branch coverage specs

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/tests/EncryptionProvider/**`)
- **Type**: `Testing / Quality`
- **Assignee**: Unassigned
- **Created At**: 2026-11-29T01:40:00.000Z
- **Updated**: 2026-11-29

---

## 1. Objective

Audit all 19 `*.branches*.spec.ts` files under `packages/katlux-providers/tests/EncryptionProvider/**` and strengthen any execution-only tests or trivial assertions so every test verifies concrete cryptographic, indexing, bucketing, or rekeying behavior while preserving >=80% branch coverage.

---

## 2. Scope & Requirements

- `packages/katlux-providers/tests/EncryptionProvider/**/*.branches*.spec.ts`

---

## 3. Acceptance Criteria

- [ ] Every test in `packages/katlux-providers/tests/EncryptionProvider/**/*.branches*.spec.ts` verifies actual behavior and outputs rather than merely executing lines
- [ ] Full unit test suite (`npm run ai:test`) and `npm run ai:check` pass with coverage thresholds met

