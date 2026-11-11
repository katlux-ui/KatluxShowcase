# DEBT-039: Agent Rules & Verification Hygiene: False-Positive `ai:check` Truncation, Scope Confinement & CI Parity

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Development Workflow & CI Parity Technical Debt) |
| **Package** | `root (tooling & agent configuration)` |
| **Subsystem** | Developer Scripts & Agent Rules |
| **Affected Files** | `scripts/ai-check.mjs`, `.agents/rules/rules.md` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External audit of the repository's automated developer tooling and agent operating guidelines identified critical flaws that cause false-positive task verifications and undetected CI regressions:

1. **`ai:check` Deceptive Error Truncation (`scripts/ai-check.mjs:22-57`)**:
   - In `scripts/ai-check.mjs`:
     ```javascript
     const errors = output.split('\n').filter(line => line.includes('error TS')).slice(0, 15)
     if (errors.length > 0) {
       console.log(`Found ${errors.length} error(s):`)
       ...
     }
     ```
   - When TypeScript detects 50 or 100 errors, `errors` is sliced down to 15 *before* `errors.length` is evaluated.
   - The script prints `Found 15 error(s):` regardless of whether there are 15, 80, or 200 errors.
   - Developers and AI agents are misled into believing only a handful of issues remain when the codebase may have pervasive type regressions.

2. **`ai:check` Lacks CI Parity (Root-Only vs Monorepo Packages)**:
   - `scripts/ai-check.mjs` runs `vue-tsc --noEmit` only against the root project without strict settings.
   - In contrast, GitHub Actions CI runs `npm run typecheck:all`, which executes:
     1. `npm run typecheck` (root)
     2. `packages/toolkit` typecheck
     3. `packages/providers` typecheck
     4. `packages/mcp` typecheck
   - Consequently, code changes that break types in `@katlux/providers` or `@katlux/toolkit` pass `npm run ai:check` with `0 errors`, leading AI agents to prematurely declare tasks verified and closed, only to fail in CI.

3. **Agent Rules Restrict Full Verification & Historical Context (`.agents/rules/rules.md:35-61`)**:
   - `.agents/rules/rules.md` contains strict directives:
     - Forbids running unfiltered `npm test` or whole-suite Vitest runs.
     - Forbids running E2E or BDD tests without explicit user authorization.
     - Allows agents to consider tasks done based purely on a single targeted test file plus `npm run ai:check`.
     - Strictly forbids agents from reading `todo/archive/`.
   - Consequence: Agents have zero awareness of past resolved regressions or architectural decisions archived in milestone directories. As a result, regressions fixed in earlier milestones are repeatedly reintroduced, and false-positive task completions occur without monorepo-wide validation.

---

## 2. Root Cause Analysis

- **Optimization for Token Economy over Correctness**:
  - `ai-check.mjs` was designed to keep agent context windows compact by slicing stdout to 15 lines. However, slicing the array before counting total errors corrupts reporting semantics.
  - Slicing to root-only typechecking saved CPU time during agent iterations, but severed parity with GitHub Actions CI.
- **Overly Restrictive Agent Rules**:
  - Directives aimed at preventing agent runaways or test timeouts over-corrected, creating a regime where monorepo packages are never typechecked during verification, and historical regressions cannot be reviewed when designing bug fixes.

---

## 3. Required Remediation

1. **Fix Error Counting & Diagnostic Reporting in `scripts/ai-check.mjs`**:
   - Count the total number of TypeScript errors *before* slicing for terminal display:
     ```javascript
     const allErrors = output.split('\n').filter(line => line.includes('error TS'))
     const displayErrors = allErrors.slice(0, 15)
     if (allErrors.length > 0) {
       console.log(`Found ${allErrors.length} error(s) (showing first ${displayErrors.length}):`)
       displayErrors.forEach(err => console.log(`  - ${err}`))
     }
     ```
2. **Align `ai:check` with CI Typechecks**:
   - Update `scripts/ai-check.mjs` to invoke typechecking across the packages (`packages/toolkit`, `packages/providers`, `packages/mcp`, and root/showcase), or provide a fast multi-package typecheck runner that mirrors `npm run typecheck:all`.
3. **Refine Agent Guidelines in `.agents/rules/rules.md`**:
   - Allow agents to run `npm run typecheck:all` or package-specific typechecks before declaring tasks complete.
   - Clarify that while reading entire archive directories in bulk is discouraged to preserve context, reading specific archived task files or referencing past regression specs when relevant is permitted.
   - Require verification commands to test the actual package being modified (e.g. `npm run test:providers` when changing `@katlux/providers`).

---

## 4. Acceptance Criteria

- [x] `scripts/ai-check.mjs` reports the true total count of TypeScript errors before displaying truncated samples.
- [x] `npm run ai:check` validates monorepo packages or reports package typecheck failures matching CI.
- [x] `.agents/rules/rules.md` updated to clarify verification requirements (package-level typechecking and targeted regression tests).
- [x] Running `npm run ai:check` succeeds with clear, accurate output across all monorepo targets.

