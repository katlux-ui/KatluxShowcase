# [TASK-268] Reduce AI reasoning tokens with decision-complete katlux_query responses and auto-fix lint hints

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-helper` (`packages/katlux-mcp-helper/src/tools/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:40:03.617Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T15:21:04.631Z

---

## 1. Objective

AI models burn extra reasoning tokens and multi-turn retries when katlux_query returns partial component specs without critical Katlux invariants (Zero-Import, :dataProvider binding, Pug + Tabs) or throws dead-end errors on minor query variations, and when katlux_validate_code reports violations without concrete drop-in code replacements.

---

## 2. Scope & Requirements

- Enhance packages/katlux-mcp-helper/src/tools/formatters/compactQueryFormatter.ts and query.ts with compact decision-complete constraint headers, inline essential type signatures, and fuzzy/synonym domain auto-resolution
- Add drop-in replacement fix hints for top hallucination patterns in packages/katlux-mcp-helper/src/tools/validateCode.ts

---

## 3. Acceptance Criteria

- [x] Compact katlux_query component and provider responses include a concise anti-hallucination constraint header (Zero-Import reminder, :dataProvider binding rule, Pug + Tabs convention) and essential linked option/prop type signatures in one round-trip.
- [x] detectDomain in packages/katlux-mcp-helper/src/tools/query.ts performs synonym and Levenshtein fuzzy auto-resolution on near-misses so minor naming variations return the intended spec directly instead of error-retry loops.
- [x] katlux_validate_code in packages/katlux-mcp-helper/src/tools/validateCode.ts emits exact drop-in replacement snippets for common hallucinations (top-level Katlux imports, :rows/:items on DataProvider components, raw HTML template tags, hardcoded hex colors).
- [x] Unit tests verify token-bounded decision-complete query outputs, fuzzy domain resolution, and actionable validator fix hints.
