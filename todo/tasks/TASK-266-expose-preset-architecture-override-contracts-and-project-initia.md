# [TASK-266] Expose preset architecture, override contracts, and project initialization guides in katlux_query

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-helper` (`packages/katlux-mcp-helper/src/tools/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:40:03.176Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T13:42:23.638Z

---

## 1. Objective

In packages/katlux-mcp-helper/src/tools/query.ts, querying preset:<name> fails with a domain error even though preset-contracts.manifest.json is already bundled, leaving AI unable to query preset architecture, priority stacking, custom preset creation rules, or component preset contracts via katlux_query. Meanwhile, config: in getConfig.ts is omitted from querySchema descriptions and only returns a minimal config stub rather than complete project initialization guidance.

---

## 2. Scope & Requirements

- Add a preset: query handler in packages/katlux-mcp-helper/src/tools/ exposing built-in presets, priority cascade architecture, zero-copy custom preset creation steps, and per-component contracts from preset-contracts.manifest.json
- Expand packages/katlux-mcp-helper/src/tools/getConfig.ts into a complete documented init:/config: domain covering project initialization, nuxt.config.ts, app.config.ts, Zero-Import rules, and i18n ordering

---

## 3. Acceptance Criteria

- [x] katlux_query supports preset:<target> queries covering preset architecture overview, built-in presets (default, modern, dark), stacked priority cascade rules, zero-copy --base custom preset creation workflow, and per-component override contracts from preset-contracts.manifest.json.
- [x] katlux_query documents and auto-resolves init:<topic> and config:<topic> queries covering package selection, nuxt.config.ts, app.config.ts, Zero-Import Standard, i18n module ordering, Pug/SCSS conventions, and katlux-ai-init setup.
- [x] querySchema descriptions and domain error hints in packages/katlux-mcp-helper/src/tools/query.ts list all supported prefixes clearly so AI agents discover preset:, init:, and config: without fallback file reads.
- [x] Unit tests verify preset:, init:, and config: compact and JSON query outputs.
