# [DEBT-056] Gate audit-test-coverage.mjs on V8 Execution Coverage Metrics

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: scripts/audit-test-coverage.mjs
- **Type**: `Testing`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T17:25:42.291Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T18:18:28.941Z

---

## 1. Objective

scripts/audit-test-coverage.mjs still computes coveragePercent = (testedCount / totalComponents) * 100 from filename matching in tests/toolkit/ and evaluates --fail-under against that percentage instead of real V8 execution coverage from coverage/coverage-summary.json. Split from DEBT-051.

---

## 2. Scope & Requirements

Refactor scripts/audit-test-coverage.mjs so --fail-under and primary coverage metrics enforce V8 execution coverage (statements, branches, functions, lines) alongside component spec presence.

---

## 3. Acceptance Criteria

- [x] Update scripts/audit-test-coverage.mjs so --fail-under and default coverage reporting evaluate real V8 execution coverage metrics (statements, branches, functions, lines from coverage/coverage-summary.json) rather than filename matching alone.
- [x] Retain component spec presence reporting alongside V8 execution coverage metrics.
- [x] Run node scripts/audit-test-coverage.mjs --v8 to verify V8 metrics and --fail-under gating work as expected.
