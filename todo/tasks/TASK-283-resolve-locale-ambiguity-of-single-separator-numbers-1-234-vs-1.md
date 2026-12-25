# [TASK-283] Resolve locale ambiguity of single-separator numbers (1.234 vs 1,234) in shared numeric parser

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/services/utils/numericParsing.ts`)
- **Type**: `Feature`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:52:57.344Z
- **Updated**: 2026-12-21

---

## 1. Objective

`parseNumericValue` has to guess when a string has one separator and exactly three trailing digits. `1.234` is read as 1.234 and `1,234` as 1234. A user in a European locale may mean 1234 for `1.234`, and a user in some locales may mean 1.234 for `1,234`. Bucketing and verification always agree because they share the parser, so rows are not dropped, but the numeric value, and therefore the bucket, can be wrong for those locales. The parser also treats `(1,000)` without a currency as non-numeric by design, and that choice is not documented.

---

## 2. Scope & Requirements

- Investigate an optional locale or separator hint (for example derived from the provider locale) that is passed to the parser.
- Whatever hint is chosen must be applied identically on the bucketing and verification paths, and be part of the bucket configuration so it cannot drift between writer and reader.
- Keep the current heuristic as the default so existing encrypted data and buckets stay valid. Define a migration or rebucketing note if the hint changes bucket assignment.
- Document the ambiguous cases and the rejected accounting negative in MCP manifests, showcase pages and skills.
- Research and design first. Do not change default parsing without a decision.

---

## 3. Acceptance Criteria

- [ ] Design decision recorded: hint API, default behavior and backwards compatibility with existing buckets
- [ ] If implemented, bucketing and verification use the same hint, with tests for `1.234` and `1,234` under each locale
- [ ] Ambiguous single-separator cases and `(1,000)` handling documented in showcase pages, MCP manifests and skills
- [ ] `npm run ai:test` and `npm run ai:check` pass
