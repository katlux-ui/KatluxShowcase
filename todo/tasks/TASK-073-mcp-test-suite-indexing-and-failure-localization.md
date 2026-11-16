# [TASK-073] Katlux MCP Core: Test Suite & BDD `.feature` / Step-Definition Indexing (`scope: 'tests'`), Test↔Source Graph & Failure Localization

- **Status**: `PAUSED (Feature Freeze)`
- **Priority**: `P2 (Medium / AI Test Diagnostics & Coverage Intelligence)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/introspection/analyzers/testAnalyzer.ts`, `packages/katlux-mcp-core/src/tools/inspectProject.ts`, `packages/katlux-mcp-core/src/introspection/graph.ts`)
- **Related Tasks**: `[TASK-071]`, `[TASK-072]`, `[TASK-075]`, `[DEBT-040]`, `[DEBT-044]`
- **Assignee**: Unassigned

---

## 1. Objective

Enable AI agents in any project using `@katlux/mcp-core` to:
1. Instantly see **which unit, component, e2e, or BDD `.feature` tests cover a symbol, component, or page** (with exact `[Lstart-Lend]` ranges for `describe` / `it` / `test` / `Scenario` blocks).
2. **Track Gherkin `.feature` files and `Given` / `When` / `Then` step definitions (`*.steps.ts`) in `Core`**:
   - Map `.feature` scenario steps to their matching `Given(...)` / `When(...)` / `Then(...)` implementation `[Lstart-Lend]` ranges without the AI reading multiple `.steps.ts` files.
   - Instantly detect **unmatched/missing step definitions** in `.feature` files and surface existing reusable steps.
3. Spot **untested symbols or missing positive/negative test pairs** when modifying code.
4. **Locate the root cause of a failing test** by joining test blocks + their imported source symbols + the working-tree semantic diff (`TASK-071`) and optional standard test runner report files (Vitest/Jest JSON, Playwright JSON, JUnit XML) — without the MCP spawning test runner processes itself.

---

## 2. Deliverables & Architecture

### 2.1 Framework-Agnostic Test & BDD Analyzer (`introspection/analyzers/testAnalyzer.ts` in `@katlux/mcp-core`)
1. **File Classification**:
   - Classify `*.spec.{ts,js,mjs}`, `*.test.{ts,js,mjs}`, `__tests__/**`, `e2e/**`, `*.feature` (Gherkin BDD), and `*.steps.{ts,js,mjs}` (BDD step definitions) as `kind: 'test'` (`testKind: 'unit' | 'e2e' | 'bdd' | 'bdd-steps'`).
   - Auto-detect configured test runners from `package.json` (`vitest`, `jest`, `@playwright/test`, `playwright-bdd`, `@cucumber/cucumber`, `cypress`).
2. **Block, Scenario & Step-Definition Range Extraction**:
   - Extract `describe(...)`, `it(...)`, `test(...)` blocks with 1-based `[lineStart-lineEnd]` ranges and nesting hierarchy.
   - For `.feature` files, extract `Feature:`, `Background:`, and `Scenario:` / `Scenario Outline:` blocks with `[lineStart-lineEnd]` ranges, `@tags` (e.g. `@positive`, `@negative`, `@a11y`), and normalized step lines (`Given` / `When` / `Then` / `And` / `But`).
   - For `*.steps.{ts,js,mjs}` files, extract `Given(...)`, `When(...)`, `Then(...)`, and `defineStep(...)` patterns (Cucumber expressions such as `{string}`, `{int}` and regular expressions) with `[lineStart-lineEnd]` ranges and parameter signatures.
3. **Test ↔ Step ↔ Source Graph Edges**:
   - Wire `testedBy` / `tests` edges in `ProjectGraph` from test and step files to:
     - Explicitly imported source files and symbols (`import { getApplicableRows } from './KBulkActions.logic'`).
     - Mounted/referenced `<K*>` or custom components (`mount(KDatatable, ...)`) and target routes/pages visited in e2e/BDD steps.
     - Co-located sibling source files (`Foo.spec.ts` → `Foo.ts` / `Foo.vue`) with confidence `'inferred'`.
   - Wire **BDD `Scenario Step ↔ Step Definition` edges**:
     - Match each step in a `.feature` scenario against registered `Given` / `When` / `Then` patterns in `*.steps.{ts,js,mjs}`.
     - Record **unmatched steps** (steps in `.feature` files with no matching implementation in `*.steps.ts`) and link `Feature Scenario → Step Definition [Lstart-Lend] → Exercised Component/Route/Symbol`.

### 2.2 Surfacing in `inspect_project` (`@katlux/mcp-core`)
1. **In `scope: 'slice'`**:
   - Add a `Related Tests:` section listing unit/e2e test files and BDD `.feature` scenarios (`[Lstart-Lend]`) that cover the target symbol/file, plus any linked `*.steps.ts` `[Lstart-Lend]` ranges.
   - Flag modified symbols (when combined with `TASK-071`) that have **0 linked tests**.
2. **New `scope: 'tests'`**:
   - Filterable by `target`:
     - Symbol name, component name, file path, or test/scenario title.
     - `'bdd'` or `'steps'` (or `steps:<keyword>`): lists indexed `.feature` scenarios, reusable `Given`/`When`/`Then` step patterns with `[file:Lstart-Lend]`, and any **unmatched `.feature` steps** needing implementation.
     - `'failing'` / `'untested'` / `'unmatched-steps'`.
   - **Shared Index Access for `@katlux/mcp-workflow`**: Expose test and `.feature` coverage / unmatched-step facts on `IWorkspaceIndex` so `@katlux/mcp-workflow` (`doctor`) can flag broken `.feature` steps or missing test links without re-parsing files.
   - **Passive Failure Correlation (Optional Report Ingestion)**: If a recent standard test output file exists in the workspace (e.g. `.vitest-results.json`, `test-results/*.json`, `junit.xml`, or configured path) with `mtimeMs` newer than or near the last edit:
     - Map each failed test (`file`, `line`, `title`, short error message) → its `[Lstart-Lend]` test/scenario block → the source symbols it exercises → whether any of those source symbols were modified in the working tree (`TASK-071`).

Example output:
```text
[tests] Target: "KDatatable" — 3 test files (16 test cases, 2 BDD scenarios)

  packages/katlux-toolkit/.../KDatatable.spec.ts (unit, vitest)
    covers: KDatatable.vue [L1-L240]
    L12-L85 describe("KDatatable sorting")
      L44-L68 it("sorts rows ascending when allowSortButtons is enabled")
  tests/bdd/features/datatable-sorting.feature (bdd, playwright-bdd)
    L8-L16 Scenario: Sort column ascending (@positive)
      -> Given "a datatable with 10 rows" -> tests/bdd/steps/datatable.steps.ts [L15-L28]
      -> When "the user clicks sort on column {string}" -> tests/bdd/steps/datatable.steps.ts [L30-L42]
      -> Then "rows are ordered ascending by {string}" -> [UNMATCHED STEP: no step definition found]
```

---

## 3. Acceptance Criteria

- [ ] **Positive (Unit & BDD Block Extraction)**: `testAnalyzer.ts` in `@katlux/mcp-core` extracts `describe`/`it`/`test` blocks from `.spec.ts`/`.test.ts`, `Feature`/`Scenario` blocks from `.feature` files, and `Given`/`When`/`Then` step definitions from `*.steps.ts` with accurate `[Lstart-Lend]` ranges.
- [ ] **Positive (Scenario ↔ Step Definition ↔ Source Linking)**: `ProjectGraph` links `.feature` scenario steps to matching `Given`/`When`/`Then` definitions (supporting Cucumber `{string}`/`{int}` expressions and regexes) and links test/step files to imported symbols, mounted components, and co-located source files.
- [ ] **Negative (Unmatched BDD Step Detection)**: When a `.feature` scenario contains a `Given`/`When`/`Then` step with no matching definition in `*.steps.ts`, `inspect_project({ scope: 'tests' })` explicitly flags the unmatched step and its `[file:line]` location.
- [ ] **Positive & Negative (`slice` Isolation)**: `scope: 'slice'` includes `Related Tests:` (including BDD scenarios and step ranges) with `[Lstart-Lend]` ranges and does not leak test fixture providers/components into application sections.
- [ ] **Positive (`tests` Scope Queries)**: `scope: 'tests'` supports querying by symbol/component name, test/scenario name, `'steps'`, `'unmatched-steps'`, or `'untested'`.
- [ ] **Passive Report Correlation**: Passive report reader parses a fixture Vitest/Playwright JSON report and links a failing test to the modified source symbol from `TASK-071` without spawning a test runner.
- [ ] Unit tests in `packages/katlux-mcp-core/tests/testAnalyzer.spec.ts`.

---

## 4. Verification
- `npm run ai:test -- packages/katlux-mcp-core/tests/testAnalyzer.spec.ts`
- `npm run ai:check`

