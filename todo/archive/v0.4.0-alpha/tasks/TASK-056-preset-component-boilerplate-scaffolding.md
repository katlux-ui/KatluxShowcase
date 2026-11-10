# [TASK-056] Preset Component Scaffolding Tool (`katlux_scaffold_preset_component`) & Preset Contract Manifest

- **Status**: `[x] COMPLETED`
- **Priority**: `P2 (Medium / Developer Experience & Tooling)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp`, `@katlux/toolkit` / `packages/katlux-mcp/src/tools/`, `packages/katlux-mcp/scripts/`, `packages/katlux-toolkit/bin/`
- **Related Files**: `packages/katlux-mcp/scripts/buildManifests.mjs`, `packages/katlux-mcp/src/index.ts`, `packages/katlux-mcp/src/tools/createPreset.ts`, `packages/katlux-toolkit/bin/create-preset.mjs`, `packages/katlux-toolkit/bin/cli.mjs`, `packages/katlux-toolkit/src/runtime/presets/default/components/**/*.vue`
- **Related Tasks**: `TASK-049` (density modes), `DEBT-021` (consumer scaffold manifest sync & CWD confinement)
- **Assignee**: Unassigned

---

## Description

Katlux supports custom presets. A preset can be token-only (`assets/css-variables.scss`) or can also override the template of one or more components (`presets/<preset-name>/components/<ComponentName>/<ComponentName>.vue`). Components that are not overridden cascade to the next preset in `activePreset` and finally to `default`.

There is currently no tooling for writing a **preset component**:

- `katlux_create_preset` creates the preset skeleton (`assets/css-variables.scss` + an empty `components/` folder) but no component boilerplate.
- Developers and AI agents must open the canonical default preset files (`packages/katlux-toolkit/src/runtime/presets/default/components/...`) and reverse-engineer the props, emits and slots each template receives (e.g. modern `KDatatable.vue` is ~870 lines / ~26 KB).

This task adds a dedicated preset component scaffolding tool (MCP + CLI) backed by a new, auto-generated **preset contract manifest**.

---

## Scope: Two Distinct Scaffolding Domains

The MCP server serves two different jobs. They must stay in separate tools.

| | **A. Consumer usage** (out of scope) | **B. Preset authoring** (this task) |
| :--- | :--- | :--- |
| User | App developer building pages | Developer building a theme/preset |
| Output | `KDatatable(:dataProvider="dp" ...)` snippet or full page | Full SFC at `presets/<name>/components/<C>/<C>.vue` |
| Contract | **Public props** (consumer API) | **Internal `templateProps` / emits / slots** passed from `*.global.vue` |
| Data source | `components.manifest.json` | **New** `preset-contracts.manifest.json` |
| Disk writes | Never (location is the developer's choice) | Optional (location is fixed by convention) |
| Tools | `katlux_scaffold_component`, `katlux_scaffold`, `katlux_scaffold_provider` | `katlux_create_preset` (exists), **`katlux_scaffold_preset_component` (new)** |

> **Design Decision: Separate Tool, Not a `target` Flag**
> Extending `katlux_scaffold_component` with `target: 'consumer' | 'preset'` was considered and rejected. The two modes share no inputs, outputs, data source or disk behaviour. Overloading one tool forces mode-specific parameters (`presetName`, `writeToDisk`, `variant`) into a single schema, and increases the chance that an agent picks the wrong mode. Consumer scaffold correctness issues are tracked separately in `DEBT-021`.

---

## Why the Consumer Manifest Cannot Be the Data Source

The two-tier component architecture (`*.global.vue` → preset `.vue`) means a preset template does **not** receive the public props. The wrapper runs the logic composable and passes derived `templateProps`.

Example — `KButton` ([KButton.global.vue](../../packages/katlux-toolkit/src/runtime/components/KButton/KButton.global.vue)):

| Public props (`components.manifest.json`) | Preset template props (`presets/*/KButton.vue`) |
| :--- | :--- |
| `type`, `size`, `disabled`, `loading`, `iconOnly`, `href` | `isLink`, `isDisabled`, `buttonClasses`, `onClick`, `href`, `loading` |

A generator built on the consumer manifest would produce templates with broken contracts (e.g. `disabled` instead of `isDisabled`, missing `buttonClasses` / `onClick`).

Likewise for `KDatatable`, the preset template must emit `update:selectedRows`, `update:selectAll`, `update:unselectedRows`, `update:selectAllScope`, `update:currentPage`, `update:pageSize` — exactly the listeners bound in `KDatatable.global.vue` — and receives merged `cellSlots` as a prop rather than raw slots.

---

## Technical Architecture & Proposed Design

### 1. New Preset Contract Manifest (Single Source of Truth)

Extend `packages/katlux-mcp/scripts/buildManifests.mjs` to generate `src/data/preset-contracts.manifest.json` by parsing every `packages/katlux-toolkit/src/runtime/presets/default/components/<C>/<C>.vue`:

```jsonc
{
  "KButton": {
    "props": [
      { "name": "isLink", "type": "boolean", "required": true },
      { "name": "isDisabled", "type": "boolean", "required": true },
      { "name": "buttonClasses", "type": "any", "required": true },
      { "name": "onClick", "type": "(e?: MouseEvent) => void", "required": true },
      { "name": "href", "type": "string", "required": false },
      { "name": "loading", "type": "boolean", "required": false }
    ],
    "defaults": {},
    "emits": [],
    "slots": ["default", "icon"],
    "rootClass": "KButton",
    "imports": [],
    "subComponents": []
  }
}
```

Extraction rules:
- **Props**: `defineProps<{...}>()` type literal (and `withDefaults` second argument for `defaults`). Use `@vue/compiler-sfc` (`compileScript`) rather than regex where possible.
- **Emits**: `defineEmits<{...}>()` call signatures.
- **Slots**: `slot` / `slot(name="...")` in pug, `<slot>` / `<slot name="...">` in HTML templates.
- **Root class**: first class on the template root element (used for the scoped CSS skeleton).
- **Imports**: type-only imports needed by prop types (e.g. `ADataProvider`, `IKDatatableAction` from `@katlux/providers`).
- **Cross-check (build-time warning)**: every key in the `templateProps` computed and every `@update:*` listener in the matching `*.global.vue` must exist in the extracted contract. Mismatches are reported so contract drift is caught at build time.

Because it is generated, the manifest covers all ~38 components with zero hand-maintained templates.

### 2. New MCP Tool: `katlux_scaffold_preset_component`

```typescript
{
  component: string,              // e.g. 'KDatatable' — must exist in preset-contracts.manifest.json
  presetName?: string,            // kebab-case target preset; required when writeToDisk = true
  density?: 'minimal' | 'full',   // 'minimal' (default) | 'full'
  format?: 'pug' | 'html',        // 'pug' (default) | 'html'
  writeToDisk?: boolean,          // default false; writes SFC to presets/<presetName>/components/<C>/<C>.vue
  withTest?: boolean,             // returns companion test snippet in the payload (never written to disk)
  cwd?: string                    // project root, confined to the workspace (see §4)
}
```

Generated SFC structure (both densities):
- `<template>` root element with the canonical root class (`.KButton`, `.k-datatable`, …), slot forwarding for every contract slot, and placeholder markup.
- `<script setup lang="ts">` with exact `defineProps<...>()` (+ `withDefaults` if defaults exist) and `defineEmits<...>()` from the contract, plus required type imports.
- `<style lang="scss" scoped>` skeleton under the root class, using CSS custom properties (no hard-coded colors).

Response payload:
- `writeToDisk: false` → returns the SFC source.
- `writeToDisk: true` → returns a short confirmation (`status`, `path`, `lines`) instead of the source, to preserve agent context.
- Always appends a cascade reminder: *only scaffold the components you intend to change; everything else is inherited.*

Register the tool in `packages/katlux-mcp/src/index.ts`, `src/types/tools.ts` and the `katlux_batch` allow-list.

### 3. Atomic Generation & Density Modes

Strictly **one component per call**. There is no "scaffold all components" option — bulk-copying breaks the zero-copy cascade (overridden components stop receiving upstream fixes).

| Mode | Target User | Output Characteristics | Approx. Token Cost |
| :--- | :--- | :--- | :--- |
| **`minimal`** | AI coding agents | Exact props/emits contract, slot forwarding, root element, empty scoped style block. No comments. | **< 350 tokens** |
| **`full`** | Human developers | Adds JSDoc per prop (from the contract), commented-out CSS token hooks relevant to the component (from `tokens.manifest.json`), example markup per slot, and a header comment explaining the cascade. | **~800–1,200 tokens** |

> **Design Decision: Test Snippets Returned in Payload, Not Written to Disk**
> The preset component path is deterministic, but test directory conventions vary (`tests/`, `tests/presets/`, colocated). Test skeletons are small (< 200 tokens), so `withTest: true` returns the test in the response payload and lets the developer/agent place it.

### 4. Disk Write Security & Non-Destructive Guardrails

1. **Existence Guard (Never Overwrite)**:
   - If the target file exists, do not write. Return:
     ```json
     {
       "status": "skipped",
       "message": "Component 'KDatatable' already exists at 'presets/my-brand/components/KDatatable/KDatatable.vue'. Disk write skipped to protect existing code."
     }
     ```
2. **Preset Must Exist**:
   - If `presets/<presetName>/` (or `app/presets/<presetName>/` in Nuxt 4) does not exist, return an error suggesting `katlux_create_preset` first. Do not implicitly create presets.
3. **Path Confinement**:
   - Resolve the target as `<root>/[app/]presets/<presetName>/components/<C>/<C>.vue`, reusing the Nuxt 4 `app/` detection from `create-preset.mjs`.
   - Verify the resolved path starts with the resolved workspace root (shared helper with `DEBT-021`'s `createPreset` CWD confinement).
4. **Input Sanitization**:
   - `presetName` must match `/^[a-z0-9]+(-[a-z0-9]+)*$/`.
   - `component` must match `/^K[A-Za-z0-9]+$/` **and** exist in `preset-contracts.manifest.json`.
   - Reject `..`, `/`, `\`, and null bytes.

### 5. Architectural Isolation (Zero `node_modules` / Zero Showcase Dependencies)

The preset component scaffolding engine is embedded directly in `@katlux/mcp`. It reads static contract manifests bundled directly in its distribution, requiring:
- Zero runtime imports from `@katlux/toolkit` or `node_modules`
- Zero file access to showcase sources or monorepo dev directories
- Complete standalone operation in external consumer projects

---

## Acceptance Criteria

- [x] **Preset Contract Manifest**:
  - `buildManifests.mjs` generates `preset-contracts.manifest.json` covering every component in `presets/default/components/`.
  - Build emits a warning when a `*.global.vue` `templateProps` key or `@update:*` listener is missing from the extracted contract.
- [x] **New `katlux_scaffold_preset_component` MCP Tool**:
  - Registered in `index.ts`, `types/tools.ts` and `katlux_batch`.
  - `katlux_scaffold_component` is unchanged (consumer scaffolding stays separate).
- [x] **Contract Accuracy**:
  - Generated `defineProps` / `defineEmits` / slots match the default preset component exactly (verified for `KButton`, `KDatatable`, `KModal`, `KCombobox`, `KDatePicker`).
- [x] **Non-Destructive Existence Guard**:
  - Existing target file → `status: "skipped"`, no write, no throw.
  - Missing preset directory → error pointing to `katlux_create_preset`.
- [x] **Path Confinement & Traversal Protection**:
  - Regex + manifest whitelist validation; resolved path confined to `<root>/[app/]presets/<presetName>/components/<C>/`.
- [x] **Standalone Zero-Dependency Tool**:
  - Self-contained inside `@katlux/mcp` without runtime reliance on `node_modules` or external package imports.
- [x] **Density Support**:
  - `minimal` output < 350 tokens for `KButton`; `full` includes JSDoc, token hooks and cascade header.
- [x] **Automated Test Coverage**:
  - Unit tests for collision guard, missing-preset error, path sanitization, and that generated SFCs compile with `@vue/compiler-sfc` for `KDatatable`, `KButton`, `KModal`, `KCombobox`, `KDatePicker`.
  - An integration test that mounts a generated `KButton` override via `usePresetComponent` and confirms it receives `templateProps` without Vue prop warnings.
- [x] **Documentation**:
  - `katlux-presets` skill and MCP README document the new tool and the consumer-vs-preset scaffolding split.
