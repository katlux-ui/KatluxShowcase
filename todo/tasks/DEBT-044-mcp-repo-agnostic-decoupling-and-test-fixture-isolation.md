# DEBT-044: Public `@katlux/mcp` Repo-Agnostic Decoupling, Test Fixture Isolation & Git Runner Hardening

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Public Package Portability, Signal Hygiene & Security) |
| **Package** | `@katlux/mcp` |
| **Subsystem** | Workspace Scanner, Graph & Slice Formatter (`scanner.ts`, `graph.ts`, `inspectProject.ts`) |
| **Affected Files** | `packages/katlux-mcp/src/introspection/scanner.ts`<br>`packages/katlux-mcp/src/introspection/graph.ts`<br>`packages/katlux-mcp/src/tools/inspectProject.ts` |
| **Depends On** | `[TASK-075]` (Three-Package Katlux MCP Plugin Architecture: `Core`, `Helper`, `Workflow`) |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & Context

`@katlux/mcp` is published to npm for external developers building applications with Katlux, yet several parts of the workspace introspection engine currently hardcode `KatluxShowcase` monorepo conventions or conflate test fixtures with application architecture:

1. **Hardcoded `todo/` Folder & Internal Task Prefixes (`scanner.ts:76, 493, 507`)**:
   - `isInspectableSourceFile` only indexes Markdown files inside `todo/**/*.md` (`kind: 'todo'`).
   - `extractBasicFileFacts` hardcodes `/\b(TASK-\d+(?:-\d+)?|BUG-\d+|DEBT-\d+|RFC-\d+)\b/g`, ignoring standard Jira/Linear keys (`ENG-123`, `PROJ-45`) used by external teams.
   - `kind === 'todo'` pushes regex-matched file paths into `record.exports` (overloading TypeScript symbol exports) and matches bare path substrings like `todo`, polluting `slice` outputs with unrelated archived specs.
2. **Hardcoded `packages/` Monorepo Filter in `handleSlice` (`inspectProject.ts:1414, 1445`)**:
   - `if (!targetIsInPackages && depFile.startsWith('packages/')) continue` assumes a monorepo where `packages/` contains internal library code rather than user application modules.
3. **Test File Fixtures Polluting Application Architecture Sections (`scanner.ts:96`, `inspectProject.ts:1495`)**:
   - `.spec.ts` and `.test.ts` files are classified as `kind: 'other'` instead of a dedicated `test` kind.
   - Dummy `CFlatClientDataProvider` / `CTreeClientDataProvider` instances and `<K*>` usages inside unit tests leak into the application `Data Providers:` and `Components & UI Tree:` sections of `scope: 'slice'`, while actual sibling unit tests (e.g. `KBulkActions.logic.spec.ts`) are dropped when they lack provider/component facts.
4. **Unhardened `execFileSync('git', ...)` in `getGitHistory` (`inspectProject.ts:142-154`)**:
   - Invokes `git log` without disabling repo-local `.git/config` hooks/helpers (`-c core.fsmonitor=false -c diff.external= --no-ext-diff --no-textconv`) or `--end-of-options`.
5. **Indexed Custom Component `declaredProps` / `declaredEmits` Never Rendered & High-Fanout Custom Components Swallowed in `slice` (`inspectProject.ts:442, 1435, 1555`)**:
   - `componentAnalyzer.ts` (`L629-L683`) already extracts `declaredProps` and `declaredEmits` into `IFileFacts` for every custom `.vue` component, but `handleComponents` and `handleSlice` in `inspectProject.ts` never output them.
   - `handleComponents` (`L442`) skips any `.vue` component file whose own template only uses native HTML tags (`componentUsages.length === 0`, such as `CodeBlock.vue`), showing its 121 caller usages instead of the component's own definition.
   - In `handleSlice` (`L1435`), targeting a shared custom component (e.g. `target: "CodeBlock.vue"`, `usedBy.size === 121`) traverses into all 121 caller pages and fills `Components & UI Tree:` with caller pages' unrelated child components (`<KAreaChart>`, `<KBarChart>`), truncating before the target component's own props, slots, and functions (`dedent`, `copyCode`) are shown.

---

## 2. Implementation Requirements

1. **Classify Test Files Explicitly (`kind: 'test'`)**:
   - Detect `*.spec.{ts,js,mjs}`, `*.test.{ts,js,mjs}`, `__tests__/**`, and `tests/**` as `kind: 'test'` in `isInspectableSourceFile`.
   - Exclude `kind: 'test'` records from application `Data Providers:` and `Components & UI Tree:` sections in `scope: 'providers'`, `scope: 'components'`, and `scope: 'slice'`, surfacing matched test files in a dedicated `Related Tests:` section instead.
2. **Remove Repo-Specific `todo/` & `packages/` Hardcoding**:
   - Replace the hardcoded `TASK-|BUG-|DEBT-|RFC-` regex with a generic issue-key pattern (`\b[A-Z][A-Z0-9]{1,9}-\d+(?:-\d+)?\b`) and stop overloading `record.exports` with Markdown file path substrings (store referenced paths in `facts.referencedFiles` instead).
   - Gate `packages/` library boundary skipping on actual workspace package detection (`package.json` `workspaces`) rather than a hardcoded path prefix.
   - Update tool schema descriptions so they do not assume a `todo/` directory exists in user projects.
3. **Harden `getGitHistory` via `runGit` (Phase 0 of `TASK-071`)**:
   - Route `getGitHistory` through a hardened `runGit` helper that passes `-c core.fsmonitor=false -c core.hooksPath=/dev/null -c diff.external= --no-pager` and `--no-ext-diff --no-textconv --end-of-options`.
4. **Surface Custom Component Definitions (`declaredProps`, `declaredEmits`, `<slot>`) & Prioritize Seed Files in `slice`**:
   - Render `declaredProps`, `declaredEmits`, and declared `<slot>` names in `handleComponents` and `handleSlice` for matched `.vue` component files (including leaf custom components with `componentUsages.length === 0`).
   - In `handleSlice`, always render `seedFiles` (the directly targeted component/file) first and cap upward `usedBy` page expansion when `node.usedBy.size > 15` (listing `usedBy: 121 files (top 5: ...)` instead of expanding all 121 caller pages' unrelated component trees).

---

## 3. Verification & Testing Criteria

- [x] **Positive**: Running `scope: 'slice'` on a component or logic file lists its sibling/importing `.spec.ts` / `.test.ts` files under `Related Tests:` and never lists test-fixture `CFlatClientDataProvider` instances under `Data Providers:`.
- [x] **Negative**: Bare directory names (`todo`) and unrelated archived specs no longer appear in `scope: 'slice'` output; external issue keys (`PROJ-101`, `ENG-42`) in comments are recognized.
- [x] **Security (Dual-Case)**: `getGitHistory` in a fixture repo with `core.fsmonitor` set in `.git/config` does not execute the monitor command.
- [x] **Custom Component Definition & High-Fanout `slice`**: Inspecting a leaf/shared custom component (e.g. `CodeBlock.vue`) in `scope: 'components'` and `scope: 'slice'` surfaces its own `declaredProps`, `declaredEmits`, and functions first without drowning the output in caller pages' unrelated child components.
- [x] `npm run ai:test -- packages/katlux-mcp/tests/inspectProject.spec.ts` and `npm run ai:check` pass.

