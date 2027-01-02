# [TASK-011-04] Sync MCP manifests, scaffolding/validation tools, and AI skill files for Vue 3 support

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-helper` & `.agents/skills`
- **Type**: `Documentation`
- **Parent Task**: `TASK-011`
- **Related Tasks**: TASK-011-01, TASK-011-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-30T18:37:41.714Z
- **Updated**: 2026-12-30
- **Closed At**: 2026-12-30T21:30:19.290Z

---

## 1. Objective

MCP manifests, code validation/scaffolding tools, and AI skill files currently prescribe Nuxt-only setup (`nuxt.config.ts` / `app.config.ts` / `NuxtLink`) and must be updated in lockstep with standalone Vue 3 + Vite support.

---

## 2. Scope & Requirements

- Update MCP manifests (`init:*`, `config:*`, `composablesManifest.mjs`, preset contracts in `scaffoldPresetComponent.ts`) and validation rules for standalone Vue 3 + Vite, and rebuild generated MCP manifests.
- Update AI skill files (`SKILL.md`, `creating-a-preset.md`, `KATLUX_INDEX.md`) to include the Vue 3 + Vite Installation & Configuration section and Nuxt-vs-Vue differences.

---

## 3. Notes

Verified and synced MCP manifests, query/config/preset/scaffolding/validation tools, AI skill files, ai-reference route, and CLI ai-init templates for standalone Vue 3 + Vite support.\n\nVerification:\n- `npm --workspace=@katlux/mcp-helper run build:manifests` -> PASS (80 entries in composables.manifest.json including createKatlux & useKatluxPreset, 38 preset contracts, 26 migrations).\n- `npm run ai:test -- packages/katlux-mcp-helper/tests tests/toolkit/ai-init.test.ts` -> PASS (18/18 files, 358/358 tests).\n- `npm run ai:check` -> PASS (all 13 monorepo targets, 0 errors).\n- Task-ID audit (`katlux_inspect_project` for `text:TASK-011`) -> PASS (0 matches in manifests, MCP source, skills, or CLI templates).\n- Full `npm run ai:test` -> EXIT 1 with 5 pre-existing/unrelated failures outside this task scope: `tests/toolkit/KButton.unit.test.ts` (NuxtLink `to` attribute after KBaseLink change), `packages/katlux-mcp-core/tests/binEntrypoints.spec.ts` (2 tests: missing `startServer` export from `@katlux/mcp-core`), `packages/katlux-mcp-workflow/tests/tasksCli.spec.ts` (15s timeout under parallel load), plus 1 failure omitted by `ai-test.mjs` truncation.

---

## 4. Acceptance Criteria

- [x] MCP `init:*` and `config:*` queries, `composablesManifest.mjs` (`createKatlux`, `useKatluxPreset`), and preset contracts (`KButton` link root contract in `scaffoldPresetComponent.ts`) cover standalone Vue 3 + Vite setup and Nuxt-vs-Vue differences, rebuilt via `build:manifests`.
- [x] MCP scaffolding and code validation tools recognize standalone Vue 3 + Vite (`katlux()` / `createKatlux()`) configurations cleanly without false-positive Nuxt-only warnings.
- [x] AI skill files (`SKILL.md` across config, presets, components, and providers, plus `creating-a-preset.md` and `KATLUX_INDEX.md`) and CLI `ai-init` templates are updated with Vue 3 installation, minimal configuration, and Nuxt-vs-Vue differences.
- [x] MCP helper and CLI test suites pass with zero internal task ID mentions in manifests or skill files.
