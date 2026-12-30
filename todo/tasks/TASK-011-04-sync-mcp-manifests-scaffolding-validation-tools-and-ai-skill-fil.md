# [TASK-011-04] Sync MCP manifests, scaffolding/validation tools, and AI skill files for Vue 3 support

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-helper` & `.agents/skills`
- **Type**: `Documentation`
- **Parent Task**: `TASK-011`
- **Related Tasks**: TASK-011-01, TASK-011-02
- **Assignee**: Unassigned
- **Created At**: 2026-12-30T18:37:41.714Z

---

## 1. Objective

MCP manifests, code validation/scaffolding tools, and AI skill files currently prescribe Nuxt-only setup (`nuxt.config.ts` / `app.config.ts` / `NuxtLink`) and must be updated in lockstep with standalone Vue 3 + Vite support.

---

## 2. Scope & Requirements

- Update MCP manifests (`init:*`, `config:*`, `composablesManifest.mjs`, preset contracts in `scaffoldPresetComponent.ts`) and validation rules for standalone Vue 3 + Vite, and rebuild generated MCP manifests.
- Update AI skill files (`SKILL.md`, `creating-a-preset.md`, `KATLUX_INDEX.md`) to include the Vue 3 + Vite Installation & Configuration section and Nuxt-vs-Vue differences.

---

## 3. Acceptance Criteria

- [ ] MCP `init:*` and `config:*` queries, `composablesManifest.mjs` (`createKatlux`, `useKatluxPreset`), and preset contracts (`KButton` link root contract in `scaffoldPresetComponent.ts`) cover standalone Vue 3 + Vite setup and Nuxt-vs-Vue differences, rebuilt via `build:manifests`.
- [ ] MCP scaffolding and code validation tools recognize standalone Vue 3 + Vite (`katlux()` / `createKatlux()`) configurations cleanly without false-positive Nuxt-only warnings.
- [ ] AI skill files (`SKILL.md` across config, presets, components, and providers, plus `creating-a-preset.md` and `KATLUX_INDEX.md`) and CLI `ai-init` templates are updated with Vue 3 installation, minimal configuration, and Nuxt-vs-Vue differences.
- [ ] MCP helper and CLI test suites pass with zero internal task ID mentions in manifests or skill files.
