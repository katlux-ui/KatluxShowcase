# [DEBT-066] Resolve mixed named and default export Rollup warnings in unbuild bundles

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: Workspace package build configs (`packages/*/build.config.ts`)
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-23T15:29:57.774Z
- **Updated**: 2026-12-30
- **Closed At**: 2026-12-30T23:29:24.447Z

---

## 1. Objective

`npm run ai:build:packages` emits two Rollup warnings during `unbuild` CJS bundling:
- `Entry module "src/module.ts" is using named and default exports together. Consumers of your bundle will have to use chunk.default to access the default export, which may not be what you want. Use output.exports: "named" to disable this warning.`
- `Entry module "src/index.ts" is using named and default exports together. ...`

This is a low-priority CJS interop warning for ESM-first packages.

---

## 2. Scope & Requirements

- packages/*/build.config.ts
- affected package entry files if export structure changes

---

## 3. Notes

Identified all 7 workspace packages emitting mixed named/default export Rollup warnings during unbuild CJS bundling: @katlux/toolkit (src/module.ts, src/vite.ts, src/vue.ts), @katlux/mcp-helper (src/index.ts), @katlux/mcp-workflow (src/index.ts), @katlux/block-charts (src/vite.ts, src/vue.ts), @katlux/block-ecommerce (src/vite.ts, src/vue.ts), @katlux/preset-dark (src/vite.ts, src/vue.ts), and @katlux/preset-modern (src/vite.ts, src/vue.ts). Verified existing CJS output already uses exports.__esModule = true with named exports and exports.default, so added rollup.output.exports = 'named' to each build.config.ts to preserve CJS compatibility without altering exports. Verification: npm run ai:build:packages (0 errors, all mixed-export warnings resolved; 1 unrelated 'Build is done with some warnings:' line remains), npm run ai:check (13/13 targets, 0 errors), npm run ai:test (541/541 files, 4022/4022 tests passed). No public API changes, so showcase docs, MCP manifests, and skills did not require updates.

---

## 4. Acceptance Criteria

- [x] Identify which workspace packages emit the Rollup mixed named/default export warnings for src/module.ts and src/index.ts during npm run ai:build:packages
- [x] Configure rollup output.exports or adjust exports only after confirming CommonJS require() compatibility for consumers
- [x] Verify npm run ai:build:packages no longer emits mixed named/default export warnings and npm run ai:check / npm run ai:test pass
