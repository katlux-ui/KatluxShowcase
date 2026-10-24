# [TASK-053] AI Token Efficiency: Ultra-Compact Test Runner (`ai:test`), Git-Delta Testing & Build Optimization

- **Status**: `[x] DONE`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `Scripts / Build / Workspace`
- **Assignee**: Unassigned

---

## 1. Description

Eliminate massive terminal output token drain caused by verbose test and build processes across the monorepo:
1. `npm test` runs 218 test files (1,532 tests) using `--reporter=verbose`, generating **over 150,000 lines of output** (~1.5M potential tokens, causing extreme buffer compaction/truncation and context drain).
2. Any small change to a single package currently triggers a full 75-second multi-package test run if `npm test` is called without path targets.
3. Build scripts in `package.json` sequentially run 7 separate package builds with verbose npm banners, and `@katlux/preset-dark` has a typo invoking `npm run dev` instead of `npm run build`.

---

## 2. Technical Specification

### 2.1 Ultra-Compact Test Runner: `scripts/ai-test.mjs` (`npm run ai:test`)
Implement `scripts/ai-test.mjs` matching the design pattern established by `scripts/ai-check.mjs`:
- Executes Vitest silently with streamlined/custom reporter parsing.
- Accepts passthrough arguments (e.g. `npm run ai:test -- packages/katlux-mcp/tests/tools.spec.ts` or `npm run ai:test -- --changed`).
- **On Success**:
  Outputs a single, token-efficient line:
  `✔ All 218 test files passed (1,532 tests) in 14.2s`
  *(Token footprint: ~15 tokens instead of 150,000+ tokens)*
- **On Failure**:
  Intercepts output and filters out:
  - All passing tests and passing file paths
  - Live progress spinners, elapsed clocks, and framework ASCII art
  - Vitest environment warnings
  Only prints:
  - Total failed test count and file paths
  - Failing test name
  - Precise diff/assertion message (Expected vs Received)
  - Capped at top 5 failing tests to prevent context flooding.

### 2.2 Git-Delta & Targeted Testing Scripts in `package.json`
- Add `"test:changed": "vitest run --changed"`
- Add `"test:related": "vitest related"`
- Add `"ai:test": "node scripts/ai-test.mjs"`
- Add `"ai:test:changed": "node scripts/ai-test.mjs --changed"`

### 2.3 Build Process Fixes & Optimization
- Fix `@katlux/preset-dark` in `build:packages`: change `npm run dev -w @katlux/preset-dark` to `npm run build -w @katlux/preset-dark`.
- Add clean build scripts with `--silent` to prevent multi-screen build output spam.

### 2.4 Agent Rules Sync
- Update `.agents/rules/rules.md` to instruct AI agents to always use `npm run ai:test` or targeted `vitest run <path>` instead of full verbose `npm test`, and never run full Playwright E2E suites during iterative tasks.

---

## 3. Acceptance Criteria

- [x] `scripts/ai-test.mjs` created and registered as `"ai:test"` in `package.json`.
- [x] Passing test suite produces < 3 lines of output (~15 tokens).
- [x] Failing tests are intercepted and displayed with concise assertion diffs capped to top 5 failures without noise.
- [x] `"test:changed"` and `"ai:test:changed"` added to `package.json`.
- [x] Fix typo in `build:packages` for `@katlux/preset-dark`.
- [x] `.agents/rules/rules.md` updated with AI testing and building guidelines.
- [x] All tests verified with 100% success rate.
