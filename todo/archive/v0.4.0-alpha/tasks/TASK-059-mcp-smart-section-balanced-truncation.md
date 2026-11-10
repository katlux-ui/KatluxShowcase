# [TASK-059] Katlux MCP: Smart Section-Balanced Truncation, Line-Safe Slicing & Pagination (`offset`) in `katlux_inspect_project`

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / MCP Context Quality & Completeness)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`packages/katlux-mcp/src/tools/inspectProject.ts`, `packages/katlux-mcp/src/types/tools.ts`)
- **Related Tasks**: `[TASK-057]`, `[TASK-058]`
- **Assignee**: Unassigned

---

## 1. Problem Statement

Currently, [`handleInspectProject`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/tools/inspectProject.ts#L1643-L1650) enforces a flat `MAX_TEXT_CHARS = 3400` (~800 tokens) cap at the very end of string generation via `textOutput.slice(0, MAX_TEXT_CHARS)`.

While this protects the LLM context window from runaway output, it has three structural flaws:
1. **Bottom-Section Starvation in `scope: 'slice'`**:
   [`handleSlice`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/tools/inspectProject.ts#L1350-L1580) appends 9 architectural sections sequentially:
   - `UI Pages & Components` → `Data Providers` → `Server API Routes` → `Types & Interfaces` → `Database Schemas & Models` → `Database Queries & NoSQL` → `Stylings & Design Tokens` → `Linked TODO Tasks` → `Recent Git Commits`.
   - When a target has many components/providers or when `includeCode: true` is passed, the top 1–2 sections consume all `3,400` characters, causing `textOutput.slice(0, 3400)` to **completely clip the bottom sections (`Routes`, `Types`, `Database`, `Tasks`, `Git`)** — hiding critical cross-stack links.
2. **Mid-Line & Mid-Code-Block Truncation**:
   Slicing at raw character index `3400` cuts lines in half and can leave unclosed markdown code fences (`` ```ts ``) in `includeCode: true` output.
3. **No Pagination (`offset`) for Large Scopes**:
   When auditing large projects via `scope: 'components' | 'providers' | 'types' | 'sql'`, callers can specify `limit` (default `30`), but there is no `offset` parameter to inspect items beyond the first page or truncated cap.

---

## 2. Deliverables & Architecture

### 2.1 Proportional Section-Balanced Budgeting in `handleSlice`
Instead of concatenating all 9 sections and blindly chopping the tail at character `3400`:
- Represent each non-empty section in `handleSlice` as a structured block `{ title: string, headerLines: string[], detailLines: string[], codeSnippets?: string[], priority: number }`.
- **Guaranteed Structural Skeleton First**:
  - Always include the 1-line summary header of every matched architectural layer (`Page/Component`, `Provider`, `API Route`, `Type`, `DB Table/Query`, `Linked Task`, `Git`) before expanding verbose details (prop lists, column lists, or `includeCode` source snippets).
  - This guarantees **100% cross-stack visibility** even on massive slices: no layer at the bottom is ever starved by verbose prop/column lists at the top.
- **Fair-Share Detail & Snippet Allocation**:
  - Distribute the remaining character budget proportionally across active sections, trimming excess detail lines per section with a clean per-section indicator (`… +N more in <section>`).

### 2.2 Adaptive Budget for `includeCode: true` & Line-Safe Truncation Helper
- Keep the default character budget at **`MAX_TEXT_CHARS = 3400` (~800 tokens)** for standard structural queries (preserving all `TASK-057-2` token-efficiency invariants).
- When `includeCode: true` is explicitly requested, allow a slightly higher snippet-aware cap (or configurable `maxTokens` / `limit` scaling) while keeping security redaction intact.
- Replace raw `textOutput.slice(0, MAX_TEXT_CHARS)` with a **`truncateAtLineBoundary(text, maxChars, hint)`** helper that:
  1. Never cuts a line in half (slices at the last `\n` before `maxChars`).
  2. Automatically closes any open `` ``` `` code fence if truncation occurs inside an `includeCode` block.
  3. Appends an actionable narrowing/pagination hint (`narrow with target="..." or pass offset=N`).

### 2.3 Add `offset` Pagination Support to `katlux_inspect_project`
- Add `offset?: number` (default `0`) to `inspectProjectSchema` in [`inspectProject.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/tools/inspectProject.ts#L33-L66) and `IInspectProjectArgs` in [`types/tools.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/types/tools.ts).
- Apply `offset` + `limit` slicing across list-based scopes (`components`, `providers`, `presets`, `types`, `sql`) and display `(showing X–Y of Total)` in the scope header so the AI knows exact pagination bounds.

---

## 3. Acceptance Criteria

- [x] In `scope: 'slice'`, every matched architectural layer (UI, Provider, Route, Type, DB, Task, Git) retains its summary header line even when `includeCode: true` or large component lists would otherwise exceed `3,400` chars.
- [x] Truncation never splits a line mid-word or leaves an unclosed `` ``` `` markdown block.
- [x] `offset` parameter works across `components`, `providers`, `presets`, `types`, and `sql` scopes and reports `(showing X–Y of Z)`.
- [x] All existing `tokenEfficiency.spec.ts` benchmarks (`<= 4000` chars cap and `>= 70%` token reduction) continue to pass.
- [x] Unit tests added in `packages/katlux-mcp/tests/inspectProject.spec.ts` covering section-balanced slice truncation, line-boundary safety, and `offset` pagination.

---

## 4. Verification
- `npm run ai:check`
- `npm run ai:test -- packages/katlux-mcp/tests/inspectProject.spec.ts packages/katlux-mcp/tests/tokenEfficiency.spec.ts`

