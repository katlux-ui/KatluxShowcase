# [TASK-253-03] Expose useOfflineSync composable in @katlux/toolkit and sync docs, MCP, and skills

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/toolkit` (`composables/**`)
- **Type**: `Feature`
- **Parent Task**: `TASK-253`
- **Related Tasks**: TASK-253-01, TASK-253-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-14T23:52:54.005Z
- **Updated**: 2026-12-22

---

## 1. Objective

Vue/Nuxt consumers need a reactive composable (`useOfflineSync`) and updated documentation/MCP schemas to observe and control parametric offline sync, pending counts, and conflict resolution in UI components.

---

## 2. Scope & Requirements

- Add `useOfflineSync` reactive composable in `@katlux/toolkit` bridging `RequestQueue` / `ADataProvider` sync and conflict state to Vue refs
- Update provider showcase docs, MCP manifests, and AI skill references for parametric offline sync

---

## 3. Notes

Follows `useRequestQueue` pattern for reactive subscription and SSR-safe scope cleanup.

---

## 4. Acceptance Criteria

- [ ] `useOfflineSync` composable in `@katlux/toolkit` exposes reactive `isOnline`, `syncState`, `pendingCount`, `conflicts`, `resolveConflict()`, and `syncNow()` with automatic scope disposal
- [ ] Showcase docs (`apps/showcase/pages/providers/**`), MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`), and `.agents/skills/katlux-providers/**` updated without internal task IDs
- [ ] Unit tests cover composable reactivity, manual/automatic sync triggers, and conflict resolution callbacks with `npm run ai:test` and `npm run ai:check` passing
