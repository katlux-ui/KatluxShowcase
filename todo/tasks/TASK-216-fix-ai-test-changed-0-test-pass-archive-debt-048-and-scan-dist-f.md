# [TASK-216] Fix ai-test --changed 0-test pass, archive DEBT-048, and scan dist/ for hardcoded passwords

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `scripts/`, `todo/`
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:13:35.756Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T18:51:13.643Z

---

## 1. Objective

Three minor tooling and hygiene gaps remain: (1) `scripts/ai-test.mjs:65-67` exits 0 when `--changed` runs 0 tests; (2) `DEBT-048` is `[x] CLOSED` in active tasks while `todo/INDEX.md` prints no active debt; (3) the no-password-in-packages test only scans source files rather than built `dist/` artifacts.

---

## 2. Scope & Requirements

- scripts/ai-test.mjs (lines 65-67)
- todo/INDEX.md and DEBT-048 archival
- No-password-in-packages security test

---

## 3. Notes

Trimmed replacement for draft TASK-192. Rejected loosening .agents/rules/rules.md MCP-first/bounded-read rules (core Lower AI Token Usage design) and rejected requiring auth on public showcase demo endpoint /api/demoCryptoSession.

---

## 4. Notes

Elevated from `post-opensource` to `v0.5.0-opensource` because scanning built `dist/` artifacts for hardcoded secrets and preventing `ai-test --changed` 0-test false positives are essential pre-release gates.

---

## 5. Acceptance Criteria

- [x] scripts/ai-test.mjs --changed warns clearly or exits non-zero instead of silently succeeding when 0 tests ran
- [x] Archive closed DEBT-048 and ensure todo/INDEX.md active debt reporting stays accurate
- [x] Extend the no-password-in-packages check to scan built dist/ output in addition to source files
