# [TASK-075] Three-Package Katlux MCP Plugin Architecture (`Core`, `Helper`, `Workflow`), Auto-Discovery & Showcase `/mcp` Documentation Hub

- **Status**: `PAUSED (Feature Freeze)`
- **Priority**: `P1 (High / Core MCP Ecosystem Architecture & Token Efficiency)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core`), `@katlux/mcp-helper` (`packages/katlux-mcp-helper`), `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow`), `apps/showcase` (`AppHeader.vue`, `layouts/default.vue`, `navigation.json`, `pages/mcp/`, `pages/home/install.vue`), `.agents/skills/`
- **Related Tasks**: `[TASK-071]`, `[TASK-072]` (depends on `TASK-075`), `[TASK-073]`, `[TASK-074]`, `[DEBT-044]` (depends on `TASK-075`)
- **Assignee**: Unassigned

---

## 1. Objective

Restructure the Katlux MCP ecosystem into **3 modular NPM packages** that operate at runtime as a **single unified MCP server process** (avoiding multi-server context/token overhead):

1. **`Katlux MCP Core` (`@katlux/mcp-core`) — Katlux-Agnostic Host & Dynamic Workspace Indexer**:
   - Acts as the **single MCP server entry point** configured in the developer's IDE and skill files.
   - Provides the **100% Katlux-agnostic** dynamic codebase introspection engine (`inspect_project`: `overview`, `stats`, `components`, `types`, `sql`, `tests` including BDD `.feature` scenarios & `Given`/`When`/`Then` step definitions, `diff`, `slice`), RAM workspace cache, `pathConfinement`, secret redaction, `runGit`, and cross-tool `batch` execution.
   - Automatically detects installed plugins (`@katlux/mcp-helper`, `@katlux/mcp-workflow`) in the workspace, mounts their tools and AST/graph enrichers into the same process, and directs the AI agent to use them.
2. **`Katlux MCP Helper` (`@katlux/mcp-helper`) — Katlux-Specific Toolkit Plugin**:
   - Works exclusively with Katlux UI / Providers projects.
   - Declares `@katlux/mcp-core` as a direct **NPM dependency** (`dependencies` in `package.json`) — installing `Helper` automatically installs `Core`.
   - Plugs into `Core` to provide static Katlux documentation & code tools (`katlux_query`, `katlux_scaffold`, `katlux_validate_code`) and registers the **Katlux Workspace Enricher** (`K*` component tracking, `C*DataProvider` $\leftrightarrow$ server API route edges, `--k-*` CSS token extraction, and `presets` / `providers` scopes).
3. **`Katlux MCP Workflow` (`@katlux/mcp-workflow`) — Katlux-Agnostic AI Engineering Workflow Plugin**:
   - Works in **any** software project (Katlux or non-Katlux).
   - Declares `@katlux/mcp-core` as a direct **NPM dependency** (`dependencies` in `package.json`) — installing `Workflow` automatically installs `Core`.
   - Plugs into `Core` (implementing `[TASK-072]`) to provide schema-enforced `todo/` task, bug, debt, and archive lifecycle management while sharing `Core`'s in-memory workspace index.
4. **Dedicated `/mcp` Documentation Section in Showcase & Unified Skill Routing**:
   - Add a top-level **MCP** navigation item in the Showcase header (`AppHeader.vue`, `layouts/default.vue`, `navigation.json`) with a dedicated `/mcp` documentation section explaining all 3 packages, their plugin architecture, and installation scenarios, while keeping a streamlined quick-setup section in `pages/home/install.vue` that links to `/mcp`.
   - Update `.agents/skills/` so skill files reference **only MCP Core** as the entry point; MCP Core dynamically informs and directs the AI agent to use the detected plugins (`Helper` and/or `Workflow`).

---

## 2. Deliverables & Architecture

### 2.1 Package Topology & NPM Dependency Graph

```
              ┌───────────────────────────────────────────────────┐
              │           @katlux/mcp-core (Katlux-Agnostic)       │
              │  - Single stdio MCP Server Host & Plugin Loader   │
              │  - Agnostic Workspace Indexer (inspect_project,   │
              │    slice, diff, tests, sql, types, stats)         │
              │  - Cross-plugin batch runner (batch)              │
              │  - Shared RAM Index, pathConfinement, runGit      │
              └───────────────▲───────────────────▲───────────────┘
                              │                   │
       npm dependency +       │                   │  npm dependency +
       runtime plugin to Core │                   │  runtime plugin to Core
    ┌─────────────────────────┘                   └─────────────────────────┐
    │                                                                       │
┌───┴───────────────────────────────────────┐   ┌───────────────────────────┴───────────────┐
│   @katlux/mcp-helper (Katlux-Specific)    │   │   @katlux/mcp-workflow (Katlux-Agnostic)  │
│  - package.json depends on:               │   │  - package.json depends on:               │
│    "@katlux/mcp-core"                     │   │    "@katlux/mcp-core"                     │
│  - Tools: katlux_query, katlux_scaffold,  │   │  - Tools: katlux_dev_task,                │
│    katlux_validate_code                   │   │    katlux_dev_inspect (list, get,         │
│  - Enricher: K* components, --k-* tokens, │   │    archive, doctor) & init                │
│    C*DataProvider <-> route linking,      │   │  - Shares Core's RAM workspace index      │
│    presets & providers scopes             │   │    for doctor stale-path & @workaround    │
└───────────────────────────────────────────┘   └───────────────────────────────────────────┘
```

1. **NPM Dependency Guarantee**:
   - `@katlux/mcp-helper/package.json` includes `"@katlux/mcp-core": "<version>"` in `"dependencies"`. Running `npm i -D @katlux/mcp-helper` installs both `Helper` and `Core`.
   - `@katlux/mcp-workflow/package.json` includes `"@katlux/mcp-core": "<version>"` in `"dependencies"`. Running `npm i -D @katlux/mcp-workflow` installs both `Workflow` and `Core`.
   - Developers in non-Katlux projects who only want workspace introspection can run `npm i -D @katlux/mcp-core` standalone.
2. **Plugin Host & Auto-Detection Contract (`@katlux/mcp-core`)**:
   - Define `IMcpPlugin` and `IWorkspaceEnricher` in `@katlux/mcp-core`:
     - `getTools(ctx: IMcpHostContext): Tool[]` — registers plugin tools into `ListToolsRequestSchema`.
     - `handleTool(name: string, args: Record<string, unknown>, ctx: IMcpHostContext)` — dispatches tool calls and makes them automatically callable inside Core's `batch` tool in a single turn.
     - `enrichFileFacts?(relPath: string, content: string, baseFacts: IFileFacts): void` & `enrichGraph?(index: IWorkspaceIndex): void` — allows `Helper` to inject `katluxComponents`, `providers`, `styles.tokens`, and `presets` scopes without `Core` containing any Katlux UI code.
   - At startup, `Core` resolves installed plugins from the workspace (`@katlux/mcp-helper`, `@katlux/mcp-workflow`).
   - If `@katlux/mcp-helper` is installed in a non-Katlux directory (no `@katlux/*` UI/provider packages in `package.json`), `Helper` gracefully reports that no Katlux UI packages are present or disables Katlux-only scopes.
   - `Core`'s `inspect_project(scope: 'overview')` and server instructions explicitly output the **Active MCP Plugins** (`core`, `helper`, `workflow`) and direct the AI agent on which tools to invoke.

### 2.2 Skill Files & AI Direction (`.agents/skills/` & `AGENTS.md`)
1. **Single Entry Point in Skills**:
   - Skill files (`.agents/skills/KATLUX_INDEX.md`, `.agents/skills/katlux-config/SKILL.md`, and `katlux-ai-init` templates) configure and reference **only `@katlux/mcp-core`** as the MCP server entry point.
2. **Dynamic AI Guidance from Core**:
   - When the AI connects to `Core` (or calls `inspect_project` / `query`), `Core` reports the active plugins (`Helper` for Katlux component/provider/token queries and code validation; `Workflow` for parameter-only `todo/` task management) and directs the AI to use the corresponding plugin tools.

### 2.3 Showcase Header Navigation & `/mcp` Documentation Page (`apps/showcase`)
1. **Header & Sidebar Navigation**:
   - [`apps/showcase/components/AppHeader.vue`](../../apps/showcase/components/AppHeader.vue): Add `MCP` (`to="/mcp"`) to both `.header-navigation` (`L12-L20`) and `.mobile-navigation` (`L29-L37`).
   - [`apps/showcase/layouts/default.vue`](../../apps/showcase/layouts/default.vue): Add `if (p.startsWith('/mcp')) return 'mcp'` to `currentSection` (`L114-L123`) and `case 'mcp': return 'MCP'` to `currentSectionLabel` (`L125-L135`).
   - [`apps/showcase/assets/data/navigation.json`](../../apps/showcase/assets/data/navigation.json): Add the `"mcp"` navigation tree (Overview & Architecture, `Katlux MCP Core`, `Katlux MCP Helper`, `Katlux MCP Workflow`, IDE Setup & Token Efficiency).
2. **Dedicated MCP Documentation Pages (`apps/showcase/pages/mcp/`)**:
   - Create `apps/showcase/pages/mcp/index.vue` (and sub-views or tabs) covering:
     - **Single-Unit Plugin Architecture**: Why running 1 host server (`Core`) with auto-detected plugins (`Helper`, `Workflow`) prevents multi-server token bloat and enables single-turn `batch` calls.
     - **`@katlux/mcp-core` (Katlux-Agnostic)**: Dynamic codebase indexing (`slice`, `diff`, `tests` + BDD `.feature` / `Given`/`When`/`Then` step linking, `sql`, `types`), security confinement, and secret redaction for any TS/Vue/Nuxt/Node project.
     - **`@katlux/mcp-helper` (Katlux-Specific)**: Zero-hallucination `K*` component, `C*DataProvider`, `--k-*` token, preset scaffolding, and `validate_code` self-correction (noting that installing `Helper` automatically installs `Core`).
     - **`@katlux/mcp-workflow` (Katlux-Agnostic)**: Opt-in deterministic AI task/bug/debt management (`todo/` state machine, `doctor` auto-repair reading `Core`'s shared workspace & test/`.feature` index) (noting that installing `Workflow` automatically installs `Core`).
3. **Installation Guide Cross-Reference (`apps/showcase/pages/home/install.vue`)**:
   - Keep the concise AI & MCP setup section in [`apps/showcase/pages/home/install.vue`](../../apps/showcase/pages/home/install.vue#L129-L208), updated with the new package install commands (`@katlux/mcp-helper` for Katlux projects, optional `@katlux/mcp-workflow`) and add a prominent callout/link to `/mcp` for full documentation.

### 2.4 Downstream Dependency Alignment
- **`[DEBT-044]`** depends on `[TASK-075]`: Decoupling `todo/` and Katlux-specific analyzers out of `scanner.ts` and `inspectProject.ts` happens along the `Core` vs. `Helper` vs. `Workflow` package boundary established here.
- **`[TASK-072]`** depends on `[TASK-075]`: `@katlux/mcp-workflow` is built as a plugin package depending on `@katlux/mcp-core` rather than a disconnected standalone server.
- **`[TASK-073]`** lives in `@katlux/mcp-core`: Unit/e2e test indexing, Gherkin `.feature` scenario ranges, `Given`/`When`/`Then` step definition mapping, and unmatched-step detection are built directly into `Core`'s `testAnalyzer.ts` (`scope: 'tests'` and `scope: 'slice'`).

---

## 3. Acceptance Criteria

- [ ] **Positive (3-Package Build & NPM Dependency Chain)**: `packages/katlux-mcp-core`, `packages/katlux-mcp-helper`, and `packages/katlux-mcp-workflow` compile cleanly; both `Helper` and `Workflow` declare `@katlux/mcp-core` in their `package.json` `dependencies`.
- [ ] **Positive (Single-Unit Plugin Auto-Discovery)**: Starting `@katlux/mcp-core` in a workspace with `Helper` and `Workflow` installed exposes Core + Helper + Workflow tools through a single MCP server instance, shares one in-memory `IWorkspaceIndex`, and allows `batch` to invoke tools across all three packages in a single turn.
- [ ] **Negative (Katlux-Agnostic Core & Workflow Isolation)**: Running `@katlux/mcp-core` (with or without `@katlux/mcp-workflow`) in a non-Katlux project without `@katlux/mcp-helper` exposes zero Katlux UI static tools (`katlux_query`, `katlux_scaffold`, `katlux_validate_code`) and zero `K*`/`C*DataProvider` enrichers.
- [ ] **Positive (Showcase Header & `/mcp` Documentation)**: The Showcase header displays the `MCP` link on desktop and mobile, `/mcp` renders the documentation for `Core`, `Helper`, and `Workflow`, and `/home/install` links to `/mcp` for detailed MCP documentation.
- [ ] **Positive (Skill Files Single Entry Point)**: `.agents/skills/` references only `MCP Core`, and `Core` dynamically directs the AI to installed plugins in its tool/overview responses.
- [ ] `npm run ai:test` and `npm run ai:check` pass across all monorepo targets.

---

## 4. Verification
- `npm run ai:test -- packages/katlux-mcp-core/ packages/katlux-mcp-helper/ packages/katlux-mcp-workflow/`
- `npm run ai:check`

