# [TASK-258] Add live watcher dirty-flag invalidation and incremental graph sync in @katlux/mcp-core

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/introspection/**`)
- **Type**: `Feature`
- **Related Tasks**: TASK-244
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:39:03.358Z
- **Updated**: 2026-12-16
- **Closed At**: 2026-12-16T21:48:37.676Z

---

## 1. Objective

Currently getOrSyncWorkspaceIndex in packages/katlux-mcp-core/src/introspection/cache.ts re-walks and stats every workspace file on every katlux_inspect_project call (including 8+ redundant full walks inside a single katlux_batch call) and rebuilds the entire ProjectGraph from scratch whenever even a single file changes.

---

## 2. Scope & Requirements

- Add lazy fs.watch dirty-flag invalidation and per-batch/short-TTL snapshot coalescing in packages/katlux-mcp-core/src/introspection/cache.ts
- Implement incremental per-file node and edge patching in packages/katlux-mcp-core/src/introspection/graph.ts for modified, renamed, and deleted files

---

## 3. Acceptance Criteria

- [x] getOrSyncWorkspaceIndex in packages/katlux-mcp-core/src/introspection/cache.ts skips full workspace stat walks when a bounded fs.watch dirty flag or per-batch snapshot indicates zero filesystem changes.
- [x] Single-file and small-delta edits incrementally patch affected nodes and edges in packages/katlux-mcp-core/src/introspection/graph.ts instead of rebuilding the entire ProjectGraph from scratch.
- [x] Watcher handles file creations, modifications, renames, and deletions cleanly with automatic disposal and fallback to mtime delta sync when OS watchers are unavailable.
- [x] Unit tests verify 0-walk clean batch reads, live file edit/rename/delete propagation, and identical ProjectGraph output between incremental and cold builds.
