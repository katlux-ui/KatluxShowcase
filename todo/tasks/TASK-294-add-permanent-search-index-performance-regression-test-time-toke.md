# [TASK-294] Add permanent search-index performance regression test (time, tokens, memory) and run providers test and check gate

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/**`)
- **Type**: `Testing`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-22T11:25:58.690Z
- **Updated**: 2026-12-25

---

## 1. Objective

A one-off benchmark of 2,000 rows x 3 encrypted fields measured about 0.4-0.55 s and 11-33 MB heap growth (previously reported 7.2 s, 250,000 tokens, 26.6 MB). Memory did not clearly improve, token counts were not measured, and nothing prevents regressions. The full providers test suite and `npm run ai:check` were also not run in this review.

---

## 2. Scope & Requirements

- Add a permanent regression test indexing 2,000 rows x 3 fields (blind-only, trigram-only, mixed) with deterministic data, asserting a generous time ceiling, a bounded token count and bounded heap growth, stable in CI.
- Investigate why heap growth stays near 26 MB and whether token interning, cache limits or compact entries can reduce it; record findings.
- Run `npm run ai:test` and `npm run ai:check` for the providers package and fix or report failures.
- IMPORTANT: if any option, default or usage changes, the documentation pages, MCP manifests (rebuild the generated data with the manifests build script) and skill files MUST be updated accordingly.

---

## 3. Notes

Wave 2 (post-opensource): target before the main Jan 5–7 public announcement, after soft launch. Normalized milestone from 'post opensource'.

---

## 4. Acceptance Criteria

- [ ] Regression test asserts time, token count and heap bounds for the 2,000 rows x 3 fields scenario.
- [ ] Memory findings recorded; improvements implemented or explicitly deferred with rationale.
- [ ] Providers package test and check gates pass.
- [ ] If options, defaults or usage change: docs, MCP manifests (rebuilt) and skill files are updated.
