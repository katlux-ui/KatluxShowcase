# [TASK-057-4] `katlux_validate_code`: `filePath` Input & Line-Numbered Diagnostics

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / Token Efficiency Quick Win)`
- **Parent Epic**: `[TASK-057]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-057-mcp-project-introspection-epic.md)
- **Depends On**: `TASK-057-1` (`assertInspectableRoot`, `safeReadFile`)
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`src/tools/validateCode.ts`, `src/index.ts`, `src/types/tools.ts`)
- **Assignee**: Unassigned

---

## 1. Problem

[`validateCode.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/tools/validateCode.ts#L6-L9) accepts only a raw `code` string. To validate a file that already exists on disk, the AI has to **output the entire file content as tool-call arguments**: hundreds of output tokens, often after already spending input tokens reading it. Diagnostics also don't point to line numbers in the original file, so the AI can't jump straight to the problem.

---

## 2. Deliverables

- Add `filePath?: string` (relative to `cwd`) and `cwd?: string`. **Exactly one** of `code` / `filePath` is required (enforced with `zod` refinement).
- `filePath` is read via `safeReadFile` (TASK-057-1): read confinement, symlink protection and the secret denylist all apply.
- For `.vue` files, extract the `<template>` block (Pug or HTML), `<script>` block, and `<style>` block, and **map diagnostic positions back to original file line numbers** (block start offset).
- **Preset Component & Token Validation Mode (Auto-Detected by Path)**:
  - If `filePath` is a preset component override (`presets/**/components/K*/K*.vue` or `packages/katlux-preset-*/**/components/K*/K*.vue`), validate `defineProps`, `defineEmits`, and `<slot>` tags against **`preset-contracts.manifest.json`** (TASK-056) so missing/mismatched `templateProps` or emits are caught immediately.
  - If `filePath` is a preset stylesheet (`presets/**/css-variables.scss` or `.scss`/`.css`), validate `--k-*` variables against **`tokens.manifest.json`** to flag typos or unknown tokens.
- Also flag any **`@deprecated` Katlux props, events, components, `--k-*` tokens, or `@deprecated` project/`node_modules` symbols** used in the file with their replacement message.
- Compact diagnostic format:
  ```text
  pages/orders/index.vue
    L42 error   KDatatable unknown prop "pagesize" (did you mean "pageSize"?)
    L48 warning [deprecated] prop "legacySort" is deprecated — use "sortBy" instead
    L57 warning hardcoded color "#ff0000" — use a --k-* token
  3 issues (1 error, 2 warnings)
  ```
- Clean files return a single line (`pages/orders/index.vue: OK`) to keep tokens minimal.
- Multiple files are validated through `katlux_batch`; no glob/directory mode in this task.

---

## 3. Acceptance Criteria

- [x] `code` mode behaves exactly as before (existing tests unchanged and passing).
- [x] `filePath` mode validates fixture `.vue` files (Pug and HTML) with correct original line numbers.
- [x] Supplying both or neither of `code` / `filePath` returns a clear validation error.
- [x] Denylisted paths and symlink escapes are rejected (reuses TASK-057-1 tests' probes).
- [x] Clean file output is a single line.
- [x] `npm run ai:check` 0 errors; `npm run ai:test` passes.

