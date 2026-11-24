# [TASK-130-04] Migrate @katlux/mcp-* unit tests into per-package tests/ folders and verify monorepo gates

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/mcp-core`, `@katlux/mcp-helper`, `@katlux/mcp-workflow` (`packages/katlux-mcp-*/**`)
- **Type**: `Refactor`
- **Related Tasks**: TASK-130-01
- **Assignee**: Unassigned
- **Created At**: 2026-11-24T14:52:37.963Z
- **Updated**: 2026-11-24

---

## 1. Objective

MCP workspace packages (`@katlux/mcp-core`, `@katlux/mcp-helper`, `@katlux/mcp-workflow`) also co-locate `.spec.ts` files inside `src/**` and should match the monorepo per-package `tests/` convention.

---

## 2. Scope & Requirements

- Move any `packages/katlux-mcp-*/src/**/*.spec.ts` files into 1:1 mirrored paths under `packages/katlux-mcp-*/tests/**` with `<SourceName>.spec.ts` naming and outer `describe('<SymbolName>')` blocks.
- Verify MCP manifest/inspector tools ignore `packages/*/tests/**` when scanning runtime sources if needed, and run full `npm run ai:check` and `npm run ai:test`.

---

## 3. Acceptance Criteria

- [ ] All `*.spec.ts` files under `packages/katlux-mcp-*/src/**` are moved to 1:1 mirrored paths under `packages/katlux-mcp-*/tests/**` following `<SourceName>.spec.ts` naming.
- [ ] MCP package builds (`dist/`), `npm run ai:check`, and full `npm run ai:test` pass with 80%+ global coverage thresholds intact.
