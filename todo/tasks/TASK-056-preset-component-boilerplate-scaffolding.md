# [TASK-056] Preset Component Boilerplate Scaffolding Tool & AI Token Efficiency Strategy

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium / Developer Experience & Tooling)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp`, `@katlux/toolkit` / `packages/katlux-mcp/src/tools/scaffold/`, `packages/katlux-toolkit/bin/`
- **Related Files**: `packages/katlux-mcp/src/tools/scaffold/components.ts`, `packages/katlux-mcp/src/data/components.manifest.json`, `packages/katlux-toolkit/bin/create-preset.mjs`
- **Assignee**: Unassigned

---

## Description

Currently, when developers or AI coding agents build a custom preset or override a specific component template (`presets/<preset-name>/components/<ComponentName>/<ComponentName>.vue`), there is no tool to scaffold the component's preset definition.

- `katlux_create_preset` creates the preset directory structure (`assets/css-variables.scss` and an empty `components/` folder), but does not create component boilerplate.
- `katlux_scaffold_component` is strictly designed for **consumer usage snippets** (invoking `<KDatatable ... />` in a consumer page/view), not for creating the component implementation itself.
- Consequently, developers and AI agents are forced to open internal canonical source files (such as `packages/katlux-toolkit/src/runtime/presets/default/components/...` or `packages/katlux-preset-modern/src/runtime/components/...`) to manually reverse-engineer props, defaults, slots, emits, and CSS class structures.

This task specifies a first-class preset component scaffolding mechanism (CLI + MCP) while establishing strict AI token efficiency rules.

---

## AI Token Usage Analysis & Strategy

A major design consideration for this tooling is whether and how code is scaffolded when an AI coding agent is in the loop.

### 1. The Cost of Not Having Preset Scaffolding (Current State)
When an AI agent is tasked with building or overriding a preset component without a dedicated scaffolding tool:
- **Canonical Source Exploration**: The agent must read 1–3 internal canonical `.vue` files (e.g. `KDatatable.vue` is ~790 lines / ~24 KB).
- **Token Impact**: Reading large source files consumes **4,000–8,000 input tokens** per component inspection.
- **Error Probability**: Synthesizing props and slots from reading large source files often leads to missed emits (`update:currentPage`), missing `withDefaults`, or hardcoded styling values.

### 2. The Cost of Over-Scaffolding (The "Bulk Scaffold" Anti-Pattern)
A naive approach would be for `createPreset` to dump all 20+ component templates into every new preset:
- **Token Impact**: Generating 20+ components into a project creates thousands of lines of redundant code, burning **30,000–50,000 tokens** across context windows during subsequent agent passes.
- **Architectural Violation**: Breaks Katlux's **Zero-Copy Cascading Fallback Architecture**. If a preset copies all base files, it stops inheriting upstream framework bug fixes, security patches, and performance optimizations.

### 3. The Optimal Token Strategy: On-Demand Atomic Scaffolding with Density Modes
The preset component generator must be **strictly atomic** (one component per call) and integrate with the established `density` modes (`TASK-049`):

| Mode | Target User | Output Characteristics | Approximate Token Cost |
| :--- | :--- | :--- | :--- |
| **`density: 'minimal'`** | **AI Coding Agents** | Stripped of redundant comments, emits concise TypeScript `defineProps` and `defineEmits` contracts, slot forwardings, and a semantic CSS root skeleton. No placeholder methods or lengthy docstrings. | **< 350 tokens** |
| **`density: 'full'`** | **Human Developers** | Rich inline comments, complete JSDoc annotations, commented-out CSS custom property token hooks, sample slot fallbacks, and standard event handlers. | **~800–1,200 tokens** |

### 4. Direct File Writing vs. Context Dumping
When invoked by an AI agent with a `preset` argument:
- The tool can directly write the generated SFC file to `presets/<preset-name>/components/<ComponentName>/<ComponentName>.vue` on disk.
- Returning a confirmation payload with path and line count (< 50 tokens) rather than dumping 400 lines of template code into the conversation trajectory preserves context window space for actual feature development.

---

## Technical Architecture & Proposed Design

### 1. Enhancing Existing MCP Tool: `katlux_scaffold_component`
Instead of creating a new tool, extend the parameters of `katlux_scaffold_component`:
```typescript
{
  component: 'KDatatable',
  target?: 'consumer' | 'preset', // 'consumer' (default) | 'preset'
  presetName?: string,            // Target preset identifier (e.g. 'my-brand', required if target='preset')
  density?: 'minimal' | 'full',   // 'minimal' (default) | 'full'
  format?: 'pug' | 'html',        // 'pug' (default) | 'html'
  writeToDisk?: boolean,          // If true, writes component SFC to presets/<presetName>/components/<Component>/<Component>.vue
  withTest?: boolean              // If true, returns companion test snippet in the response payload (never forced to disk)
}
```

> **Design Decision: Test Snippets Returned in Payload, Not Written to Disk**:
> While a preset component `.vue` file has a strictly deterministic location in Katlux (`presets/<presetName>/components/<Component>/<Component>.vue`), test directory conventions vary widely across projects (e.g. `tests/`, `tests/presets/`, or colocated). Because test skeletons are compact (< 200 tokens), `withTest: true` emits the test boilerplate directly in the response text payload rather than writing it to disk. This gives developers and AI agents full flexibility to place or adapt the test in their project's chosen test directory without polluting the preset directory.

### 2. Disk Write Security & Non-Destructive Guardrails
Is it safe for an MCP tool to write to disk?
**Yes, provided strict security boundaries and collision guards are enforced:**

1. **Existence Guard (Never Overwrite)**:
   - Before writing, check `existsSync(targetFilePath)`.
   - If the component file already exists in the target preset, **do NOT overwrite it**.
   - Return an informative response:
     ```json
     {
       "status": "skipped",
       "message": "Component 'KDatatable' already exists at 'presets/my-brand/components/KDatatable/KDatatable.vue'. Disk write skipped to protect existing code."
     }
     ```
2. **Path Confinement & Sandboxing**:
   - The tool strictly confines file operations to the current workspace root (`process.cwd()`).
   - Resolves target path to `<workspaceRoot>/presets/<presetName>/components/<Component>/<Component>.vue` (or `app/presets/...` in Nuxt 4).
   - Validates that `resolvedPath.startsWith(workspaceRoot)` to eliminate arbitrary file write or escape risks.
3. **Input Sanitization (Prevent Path Traversal)**:
   - Validate `presetName` strictly against `/^[a-z0-9]+(-[a-z0-9]+)*$/` (kebab-case).
   - Validate `component` strictly against `/^K[A-Za-z0-9]+$/` (whitelisted PascalCase).
   - Reject any input containing `..`, `/`, `\`, or null bytes.

### 3. CLI Tool Enhancement: `@katlux/toolkit`
Add a companion CLI command in `@katlux/toolkit/bin` that shares the exact same engine:
```bash
# Scaffold a preset component override into presets/my-brand/components/KDatatable/
npx @katlux/toolkit scaffold-preset-component KDatatable --preset=my-brand
```

### 4. Data Source: Single Source of Truth
The generator consumes metadata directly from `components.manifest.json` (`packages/katlux-mcp/src/data/components.manifest.json`), ensuring:
- Exact prop names, types, and fallback defaults matching `*.global.vue`.
- Correct event signatures (`update:*`, action callbacks).
- Accurate slot names.

---

## Acceptance Criteria

- [ ] **Extend Existing `katlux_scaffold_component`**:
  - Add `target: 'consumer' | 'preset'`, `presetName: string`, `writeToDisk: boolean` (for component SFC), and optional `withTest: boolean` (returns companion test snippet in payload, never forced to disk) without breaking existing consumer scaffolding behavior.
- [ ] **Non-Destructive Existence Guard**:
  - If target component `.vue` file already exists on disk, the tool safely skips writing and returns a clean warning/status without throwing or clobbering data.
- [ ] **Strict Path Confinement & Traversal Protection**:
  - Input names validated with regex; path strictly confined to `<workspaceRoot>/presets/<presetName>/components/<Component>/`.
- [ ] **Dual Interface (MCP & CLI)**:
  - Both MCP tool and CLI command (`npx @katlux/toolkit scaffold-preset-component`) share the same core generator.
- [ ] **Density Support (`minimal` vs `full`)**:
  - `minimal` mode produces an ultra-compact contract (< 350 tokens) for AI workflows.
  - `full` mode produces comprehensive boilerplate with comments and CSS token mappings for human developers.
- [ ] **Automated Test Coverage**:
  - Unit tests verifying existing file collision guards, path sanitization, and generated SFC compilation for `KDatatable`, `KButton`, `KModal`, `KCombobox`, and `KDatePicker`.
