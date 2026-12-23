# [DEBT-066] Resolve mixed named and default export Rollup warnings in unbuild bundles

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: Workspace package build configs (`packages/*/build.config.ts`)
- **Type**: `Refactor`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-23T15:29:57.774Z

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

## 3. Acceptance Criteria

- [ ] Identify which workspace packages emit the Rollup mixed named/default export warnings for src/module.ts and src/index.ts during npm run ai:build:packages
- [ ] Configure rollup output.exports or adjust exports only after confirming CommonJS require() compatibility for consumers
- [ ] Verify npm run ai:build:packages no longer emits mixed named/default export warnings and npm run ai:check / npm run ai:test pass
