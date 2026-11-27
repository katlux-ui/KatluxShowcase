# [TASK-153] Harden bucket width protection against field-name bypasses and day-precision exactness

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:47:59.687Z
- **Updated**: 2026-11-27
- **Closed At**: 2026-11-27T01:25:50.277Z

---

## 1. Objective

Bucket width protection in `rangeBucketing.ts:27-38, 94-98, 121-143, 239-255` can be bypassed:
- The minimum width check relies on English keywords in the field name, allowing fields like `base_salary`, `maas`, and `tckn` to pass.
- Day-precision bucketing (e.g., `birthday`) is accepted, where the "bucket" is effectively the exact value itself.

---

## 2. Scope & Requirements

- Inspect `rangeBucketing.ts` at lines 27-38, 94-98, 121-143, and 239-255.
- Replace or harden the keyword-based minimum width check with a policy/configuration-driven or safe-by-default width enforcement.
- Prevent day-precision date bucketing from exposing exact values, and add regression tests for `base_salary`, `maas`, `tckn`, and `birthday`.

---

## 3. Notes

Wave 4 (SSE Query Capability Matrix) — Security invariants must be schema/configuration-driven and language-independent, never dependent on English column-name keywords.

---

## 4. Acceptance Criteria

- [x] Minimum bucket width enforcement no longer relies solely on English field-name keyword heuristics (which allowed `base_salary`, `maas`, `tckn`, etc. to bypass protection).
- [x] Day-precision date bucketing (e.g., `birthday`) is not allowed to act as an exact-value bucket or bypass minimum width/k-anonymity protections.
- [x] Unit tests verify that sensitive numeric/identifier/date fields cannot bypass bucket width protections regardless of field naming or locale.
- [x] `npm run ai:check` and `npm run ai:test` pass.
- [x] Enforce universal safe default minimum bucket widths and coarse date granularities across ALL range-bucketed fields (rejecting day-precision exact buckets unless explicitly opted in on that field) rather than relying on English field-name lists.
