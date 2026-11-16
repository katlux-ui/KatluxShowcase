# [TASK-071] Katlux MCP: Semantic Git Diff & Change-Impact Indexing (`scope: 'diff'`) with Lazy, Memoized Git Layers

- **Status**: `[x] CLOSED` — Phases 0, 1, 2, RAM-only caches & invalidation, API surface, skill doc update, and unit tests implemented and verified (Phase 3 remains evidence-gated).
- **Priority**: `P2 (Medium / AI Context Efficiency)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`packages/katlux-mcp/src/tools/inspectProject.ts`, `packages/katlux-mcp/src/introspection/` (new `git/` module), `packages/katlux-mcp/src/introspection/cache.ts`, `packages/katlux-mcp/src/index.ts`, `packages/katlux-mcp/src/types/tools.ts`)
- **Related Tasks**: `[TASK-057]`, `[TASK-059]`, `[TASK-061]`, `[BUG-076]`, `[BUG-077]`, `[DEBT-038]`
- **Assignee**: Unassigned

---

## 1. Objective

Agents currently read raw `git diff` / `git log -p` output to work out **which symbols changed** and then make separate `slice` queries to find **what depends on them**. The MCP already holds per-file AST facts with exact `[lineStart-lineEnd]` ranges (Layer 1) and a bidirectional `uses`/`usedBy` graph (Layer 2). Join git changes with those layers so an agent gets a compact **semantic change list + blast radius** without reading diff hunks.

Example target output:

```text
[diff] Ref: working tree — 3 files changed, 4 symbols impacted

Modified Symbols:
  packages/katlux-toolkit/src/runtime/components/KBulkActions/KBulkActions.logic.ts
    ~ fn resolveActionLabel(item) [L24-L39] (body, +6/-2)
  apps/showcase/composables/useOrders.ts
    ~ provider ordersProvider = CAPIFlatServerDataProvider [L12-L28] (options changed)
    + interface IOrderSummary [L4-L10] (added export)
    - type ILegacyOrder (removed export) ! still imported by: apps/showcase/pages/orders.vue

Impact (usedBy):
  ordersProvider <- apps/showcase/pages/orders.vue L18 <KDatatable :data-provider>
                 -> server/api/orders.get.ts (GET /api/orders)
```

### Design decision: lazy and memoized, never eager

Git is **never** invoked during `schedulePrewarm` or the warm delta sync in `getOrSyncWorkspaceIndex`. Each git layer runs on first query and is cached under an explicit invalidation key.

Rationale:
1. **Security**: `git diff` / `git status` honour repo-local `.git/config` (`core.fsmonitor`, `diff.external`, `diff.<driver>.textconv`), which can execute arbitrary commands. Running git automatically on every opened workspace would execute untrusted config with no agent request.
2. **Accuracy**: hunk line numbers only match the in-memory AST for the working tree. Commits behind HEAD need their own before/after parse; intersecting old line numbers with today's AST maps to the wrong symbols.
3. **Cost**: an eager AST diff of N commits is mostly wasted work, and a fixed window ("last 100") is arbitrary across repos.

---

## 2. Deliverables & Architecture

### Phase 0 — Hardened Git Runner (`introspection/git/runGit.ts`)
- Single `runGit(root, args, opts)` wrapper around `execFileSync` (no shell), used by **all** git calls including the existing `getGitHistory` in `inspectProject.ts`.
- Always prepend: `-c core.fsmonitor=false -c core.hooksPath=/dev/null -c diff.external= --no-pager`, and add `--no-ext-diff --no-textconv` to `diff`/`log`/`show`.
- Env: `GIT_TERMINAL_PROMPT=0`, `GIT_OPTIONAL_LOCKS=0`, `LC_ALL=C`.
- **Option-injection guard**: user-supplied refs are validated against a strict ref/range pattern, rejected if they start with `-`, and separated with `--end-of-options` (blocks e.g. `--output=<path>` writes).
- Timeout (2 s default) plus a `maxBuffer` cap. Failure (no git, not a repo, timeout) returns a typed "unavailable" result, never throws to the tool.
- Run with `cwd = index.root` and `--relative` so paths are root-relative even when the root is a repo subdirectory. Use `git rev-parse` for HEAD / git-dir (worktrees and submodules have a `.git` *file*).
- Every path returned by git passes `isDenylistedPath` / confinement checks before use; denylisted files are counted but never named or snippeted.

### Phase 1 — Working-Tree Semantic Diff (`scope: 'diff'`, default target)
1. **Collect**: `git diff HEAD --unified=0 -M --numstat` + hunk headers (`@@ -a,b +c,d @@`), plus `git ls-files --others --exclude-standard` for untracked files. `target: 'staged'` uses `--cached`.
2. **Map new-side hunks → current AST**: intersect `[c, c+d-1]` with `IFileRecord.facts` ranges (`types` + `members`, `providers`, `routes`, `componentUsages`, `database.schemas`). No reparse is needed: the working tree *is* the indexed state.
3. **Structural before/after delta (touched files only)**: `git show HEAD:<file>` → `extractBasicFileFacts(...)` → diff old vs new facts to detect **added / removed / renamed exports, signature changes, provider option changes, prop/slot/event binding changes**. Pure deletions (`+c,0` hunks) are attributed via the old-side ranges.
4. **Impact**: for each changed symbol ID (`file#symbol`), list Layer 2 `usedBy` (callers) and `uses` (dependencies). Removed or renamed exports that still have `usedBy` edges are flagged `! still imported by`.
5. **Bounds**: cap touched files (default 200) and render through the existing section-balanced renderer (`renderSliceSections`) within the `MAX_TEXT_CHARS` / `includeCode` budgets. Binary and oversized files are listed as counts only.
6. **`includeCode: true`**: append only the changed hunk or the current symbol snippet for impacted symbols, passed through the same redaction as `extractSourceSnippet` (and the `BUG-077` deep redaction once landed).
7. **`target: '<symbol|file>'`** (non-ref): filter the working-tree diff to that symbol/file and its graph neighbours.

### Phase 2 — Commit / Range Semantic Diff (lazy, memoized by SHA)
- `target: '<sha>' | 'HEAD~1' | 'HEAD~5..HEAD' | 'log:<n>'` (n ≤ 50).
- For each commit: `git diff-tree --unified=0 -M <parent> <sha>`; parse **both** sides of touched files at `<parent>` and `<sha>` via `git show` + `extractBasicFileFacts`, so the symbol mapping is correct regardless of later line drift.
- Impact is reported against the **current** graph, labelled `impact (current HEAD)`, and symbols no longer present are marked `(since removed)`.
- Commit subjects referencing `TASK-xxx` / `BUG-xxx` / `DEBT-xxx` are linked to `todo#<id>` in the output.

### Phase 3 — History Metadata & Co-Change (optional, evidence-gated)
- Only start after Phases 1–2 land and agent transcripts (`npx @katlux/toolkit tokens`) show a need.
- One lazy `git log -n <N> --since=<window> --name-status --pretty=format:%h|%ct|%s`, cached by HEAD SHA. Replaces per-file `getGitHistory` spawns in `slice` + `includeGit`.
- Co-change edges (`coChangedWith`, confidence `inferred`) between files changed together ≥ K times. **Exclude mass commits** (> ~30 files, lockfile-only, formatting/rename sweeps).

### Caches & Invalidation (mandatory per Cache Invalidation Completeness rule)
| Cache | Key | Evicted when |
| :--- | :--- | :--- |
| Working-tree diff | `HEAD sha` + git index mtime + `index.stats.lastSyncedAt` (any reparse/delete) | any key component changes; `clearWorkspaceIndexCache(root)` |
| Commit diff (LRU, max 50) | commit SHA (immutable) | LRU overflow; `clearWorkspaceIndexCache(root)` |
| History metadata (Phase 3) | `HEAD sha` + window params | HEAD moves; `clearWorkspaceIndexCache(root)` |

All git caches live inside the per-root `IWorkspaceIndex` (RAM-only, never written to disk) so the existing per-root clearing covers them.

### API Surface
- Add `'diff'` to the `scope` enum in `inspectProjectSchema` (zod), the `ListToolsRequestSchema` definition in `src/index.ts`, and `IInspectProjectArgs`.
- `format: 'json'` returns `{ ref, files: [{ path, status, added, removed, symbols: [{ id, kind, change, lineStart, lineEnd, signatureBefore?, signatureAfter? }] }], impact: [{ id, usedBy, uses }], truncated }`.
- No new top-level MCP tool (keeps the tool list compact).
- Update the MCP section of the relevant skill docs to describe `scope: 'diff'`.

---

## 3. Acceptance Criteria

- [x] **Phase 0**: every git call goes through `runGit`; existing `getGitHistory` migrated.
- [x] **Phase 0 (negative)**: a fixture repo with a malicious `core.fsmonitor` / `diff.external` in `.git/config` produces **no** command execution (marker file not created) for `diff`, `slice includeGit`, and commit targets.
- [x] **Phase 0 (negative)**: refs like `--output=/tmp/x`, `-p`, `HEAD;rm`, and `../x` are rejected; no file is written.
- [x] **Phase 0 (positive)**: valid refs (`HEAD~2`, `abc1234`, `main..HEAD`, `HEAD^`) are accepted.
- [x] Non-git directory / git missing / timeout → graceful "git unavailable" message, `isError` not thrown into the server.
- [x] **Phase 1**: modified function body, added export, removed export (with `usedBy` warning), signature change, provider option change, and `<K*>` prop change are each reported with correct `[Lstart-Lend]`.
- [x] Pure-deletion hunks, renames (`-M`), untracked new files, binary files, and staged-only changes (`target: 'staged'`) are handled.
- [x] Denylisted files (e.g. `.env`) appear only as a count; never named, never snippeted.
- [x] Working-tree cache: hit on repeated query; **evicted** after file edit, `git add`, commit (HEAD move), and `clearWorkspaceIndexCache`.
- [x] **Phase 2**: commit diff maps symbols correctly when later commits shifted line numbers (fixture: insert 50 lines above the symbol in a later commit).
- [x] Commit LRU respects max size; cached SHA is not recomputed (spawn counter in test).
- [x] Output respects `MAX_TEXT_CHARS` (and the `includeCode` budget) with section-balanced truncation.
- [x] `schedulePrewarm` and warm sync spawn **zero** git processes (asserted in test).
- [x] Unit tests in `packages/katlux-mcp/tests/inspectProjectDiff.spec.ts` (temp git repo fixtures) + `runGit.spec.ts`.

---

## 4. Verification
- `npm run ai:test -- packages/katlux-mcp/tests/runGit.spec.ts`
- `npm run ai:test -- packages/katlux-mcp/tests/inspectProjectDiff.spec.ts`
- `npm run ai:test -- packages/katlux-mcp/tests/inspectProject.spec.ts` (no regressions in `slice` / `includeGit`)
- `npm run ai:check` (all 4 monorepo targets)
- Manual benchmark on `KatluxShowcase` (`packages/katlux-mcp/dist/index.mjs`, 22 working-tree changed files / 125 symbols):
  - Cold workspace index: `1055.78 ms`
  - Working-tree `scope: 'diff'` cold: `180.98 ms` (`3441 B` text output)
  - Working-tree `scope: 'diff'` warm (cache hit + warm sync): `164.55 ms`
  - Commit `HEAD~1` `scope: 'diff'` cold: `119.48 ms` (`767 B` text output)
  - Commit `HEAD~1` `scope: 'diff'` warm (LRU hit + warm sync): `51.55 ms`

