# [TASK-284] Add permanent regression tests for bucketing and verification numeric parsing parity

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/providers` (`packages/katlux-providers/tests/**`)
- **Type**: `Testing`
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:53:02.838Z
- **Updated**: 2026-12-25

---

## 1. Objective

Range bucketing and post-decryption candidate verification now share one numeric parser, so formatted numbers such as `$100,000`, `1.234,56` and `1e5` parse identically on both paths. The fix was only confirmed by a temporary probe. No permanent end-to-end test pins that a row bucketed from a formatted numeric string is still returned by verification, so a future parser change could silently drop rows again.

---

## 2. Scope & Requirements

- Add a spec that buckets then verifies formatted values (`$100,000`, `1.234,56`, `1e5`, `€1.234,56`, `1,23,456`, `-1.5e-3`) and asserts the row survives range, between, eq and negated operators.
- Add parser table tests pinning rejections: `Infinity`, `NaN`, `1e400`, `0x10`, `1_000`, `--5`, `1,2,3`, `1e5,5`, ISO dates, and `(1,000)` without a currency.
- Assert that the bucketing and filter verification paths return the same number for every fixture, so the two cannot diverge.
- Test-only change. Do not alter parser behavior.

---

## 3. Notes

Wave 2 (post-opensource): target before the main Jan 5–7 public announcement, after soft launch.

---

## 4. Acceptance Criteria

- [ ] End-to-end spec covers bucket then verify for the formatted fixtures and passes
- [ ] Parser rejection table is pinned in a spec
- [ ] Parity assertion between bucketing and filter verification parsing exists
- [ ] No production code changes; `npm run ai:test` passes
