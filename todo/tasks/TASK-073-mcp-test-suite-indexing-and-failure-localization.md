# [TASK-073] Katlux MCP: Test Suite Indexing (`scope: 'tests'`), Test↔Source Graph & Failure Localization

- **Status**: `PAUSED (Feature Freeze)`
- **Priority**: `P2 (Medium / AI Test Diagnostics & Coverage Intelligence)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`packages/katlux-mcp/src/introspection/analyzers/testAnalyzer.ts`, `packages/katlux-mcp/src/tools/inspectProject.ts`, `packages/katlux-mcp/src/introspection/graph.ts`)
- **Related Tasks**: `[TASK-071]`, `[TASK-072]`, `[DEBT-040]`, `[DEBT-044]`
- **Assignee**: Unassigned

---

## 1. Objective

Enable AI agents in any Katlux project to:
1. Instantly see **which unit, component, e2e, or BDD tests cover a symbol, component, or page** (with exact `[Lstart-Lend]` ranges for `describe` / `it` / `test` / `Scenario` blocks).
2. Spot **untested symbols or missing positive/negative test pairs** when modifying code.
3. **Locate the root cause of a failing test** by joining test blocks + their imported source symbols + the working-tree semantic diff (`TASK-071`) and optional standard test runner report files (Vitest/Jest JSON, Playwright JSON, JUnit XML) — without the MCP spawning test runner processes itself.

---

## 2. Deliverables & Architecture

### 2.1 Framework-Agnostic Test & BDD Analyzer (`introspection/analyzers/testAnalyzer.ts`)
1. **File Classification**:
   - Classify `*.spec.{ts,js,mjs}`, `*.test.{ts,js,mjs}`, `__tests__/**`, `e2e/**`, and `*.feature` (Gherkin BDD) files as `kind: 'test'` (`testKind: 'unit' | 'e2e' | 'bdd'`).
   - Auto-detect configured test runners from `package.json` (`vitest`, `jest`, `@playwright/test`, `playwright-bdd`, `cypress`).
2. **Block & Range Extraction**:
   - Extract `describe(...)`, `it(...)`, `test(...)` blocks with 1-based `[lineStart-lineEnd]` ranges and nesting hierarchy.
   - For `.feature` files, extract `Feature:` and `Scenario:` / `Scenario Outline:` titles with `[lineStart-lineEnd]` ranges and `@tags`.
3. **Test ↔ Source Graph Edges**:
   - Wire `testedBy` / `tests` edges in `ProjectGraph` from test files to:
     - Explicitly imported source files and symbols (`import { getApplicableRows } from './KBulkActions.logic'`).
     - Mounted/referenced `<K*>` or custom components (`mount(KDatatable, ...)`).
     - Co-located sibling source files (`Foo.spec.ts` → `Foo.ts` / `Foo.vue`) with confidence `'inferred'`.

### 2.2 Surfacing in `katlux_inspect_project`
1. **In `scope: 'slice'`**:
   - Add a `Related Tests:` section listing test files and top matching `describe`/`it`/`Scenario` blocks (`[Lstart-Lend]`) that cover the target symbol/file.
   - Flag modified symbols (when combined with `TASK-071`) that have **0 linked tests**.
2. **New `scope: 'tests'`**:
   - Filterable by `target` (symbol name, component, file path, test title, or `'failing'` / `'untested'`).
   - **Passive Failure Correlation (Optional Report Ingestion)**: If a recent standard test output file exists in the workspace (e.g. `.vitest-results.json`, `test-results/*.json`, `junit.xml`, or configured path) with `mtimeMs` newer than or near the last edit:
     - Map each failed test (`file`, `line`, `title`, short error message) → its `[Lstart-Lend]` test block → the source symbols it exercises → whether any of those source symbols were modified in the working tree (`TASK-071`).

Example output:
```text
[tests] Target: "KBulkActions" — 2 test files (14 test cases)

  packages/katlux-toolkit/.../KBulkActions.logic.spec.ts (unit, vitest)
    covers: useKBulkActionsLogic [L98-L163], getApplicableRows [L31-L96]
    L12-L85 describe("useKBulkActionsLogic")
      L44-L68 it("filters rows using predicate when selectAll is active")
  tests/toolkit/KBulkActions.predicate.test.ts (unit, vitest)
    covers: KBulkActions.vue, getApplicableRows [L31-L96]
```

---

## 3. Acceptance Criteria

- [ ] `testAnalyzer.ts` extracts `describe`/`it`/`test` blocks from `.spec.ts`/`.test.ts` and `Feature`/`Scenario` blocks from `.feature` files with accurate `[Lstart-Lend]` ranges.
- [ ] `ProjectGraph` links test files to imported symbols, mounted components, and co-located source files.
- [ ] `scope: 'slice'` includes `Related Tests:` with `[Lstart-Lend]` ranges and does not leak test fixture providers/components into application sections.
- [ ] `scope: 'tests'` supports querying by symbol/component name, test name, or `'untested'`.
- [ ] Passive report reader parses a fixture Vitest JSON report and links a failing test to the modified source symbol from `TASK-071` without spawning a test runner.
- [ ] Unit tests in `packages/katlux-mcp/tests/testAnalyzer.spec.ts`.

---

## 4. Verification
- `npm run ai:test -- packages/katlux-mcp/tests/testAnalyzer.spec.ts`
- `npm run ai:check`

