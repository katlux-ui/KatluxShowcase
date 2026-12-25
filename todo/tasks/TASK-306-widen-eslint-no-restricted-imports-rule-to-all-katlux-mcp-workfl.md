# [TASK-306] Widen ESLint no-restricted-imports rule to all @katlux/mcp-workflow source modules

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Component / Package**: `@katlux/mcp-workflow` (`eslint.config.mjs`)
- **Type**: `Refactor`
- **Related Tasks**: TASK-180
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T00:56:23.636Z

---

## 1. Objective

`eslint.config.mjs` bans direct `node:fs` and `fs` imports in `packages/katlux-mcp-*/src/tools/**/*.ts` and `packages/katlux-mcp-workflow/src/indexManager.ts`, leaving other workflow helper modules (such as `concernGate.ts` and `parser.ts`) outside the rule's glob.

---

## 2. Scope & Requirements

- Update `eslint.config.mjs` to include `packages/katlux-mcp-workflow/src/**/*.ts` in the `no-restricted-imports` rule banning `node:fs` and `fs`.

---

## 3. Notes

Follow-up from security audit of derived-path and symlink/junction confinement.

---

## 4. Acceptance Criteria

- [ ] Widen the `no-restricted-imports` rule in `eslint.config.mjs` from `packages/katlux-mcp-workflow/src/indexManager.ts` to `packages/katlux-mcp-workflow/src/**/*.ts`.
- [ ] Verify `eslint` passes cleanly with no unexpected violations across `@katlux/mcp-workflow`.
