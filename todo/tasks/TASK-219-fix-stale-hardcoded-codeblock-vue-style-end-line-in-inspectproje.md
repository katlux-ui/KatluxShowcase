# [TASK-219] Fix stale hardcoded CodeBlock.vue style end line in inspectProject Vue test

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/tests/inspectProject.vueAndI18n.spec.ts`)
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-27T00:53:44.765Z
- **Updated**: 2026-11-27
- **Closed At**: 2026-11-27T00:58:57.910Z

---

## 1. Objective

`packages/katlux-mcp-core/tests/inspectProject.vueAndI18n.spec.ts:133` hardcodes `<style L211-L282>` for the live workspace file `apps/showcase/components/CodeBlock.vue`, which now ends on line 286 after styling updates. The MCP indexer reports the exact actual range `<style L211-L286>`, causing the stale test assertion to fail.

---

## 2. Scope & Requirements

- Update `packages/katlux-mcp-core/tests/inspectProject.vueAndI18n.spec.ts:133` to derive the expected final line of `CodeBlock.vue` from the actual file on disk while preserving exact section-range verification.
- Verify `packages/katlux-mcp-core/tests/inspectProject.vueAndI18n.spec.ts` passes.

---

## 3. Acceptance Criteria

- [x] `packages/katlux-mcp-core/tests/inspectProject.vueAndI18n.spec.ts` asserts exact indexed SFC section ranges against the current `CodeBlock.vue` file without a stale hardcoded closing line.
- [x] `npm run ai:test -- packages/katlux-mcp-core/tests/inspectProject.vueAndI18n.spec.ts` passes cleanly.
