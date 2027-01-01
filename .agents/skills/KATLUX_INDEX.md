# Katlux Toolkit: Skills Index

> [!NOTE]
> This file is **auto-generated** by `npx @katlux/toolkit@alpha katlux-ai-init`.
> Do not edit manually — re-run the command to update.

## Katlux MCP Server (Recommended for AI Agents)

When the **Katlux MCP Server** (`katlux` / `@katlux/mcp-core` host auto-discovering installed `@katlux/mcp-helper` and opt-in `@katlux/mcp-workflow` plugins) is configured in your agent environment, **always call MCP tools first** instead of loading full `SKILL.md` reference files. MCP tools return exact, atomic schemas on demand, saving significant context tokens and preventing hallucinations.

| MCP Tool | Provider Plugin | Purpose & Usage | Token Advantage |
| --- | --- | --- | --- |
| `katlux_inspect_project` | `@katlux/mcp-core` (+ enriches from active plugins) | Fast read-only project introspection and bidirectional cross-stack map. Core scopes: `overview`, `stats`, `components`, `types`, `sql`, `slice`, `diff`, `tests`. Helper plugin adds `providers` and `presets` when `@katlux/*` is detected | ~200-500 tokens vs 20k+ reading multiple project files |
| `katlux_batch` | `@katlux/mcp-core` | Executes multiple MCP tool calls across Core and active plugins in one round-trip | Eliminates redundant turns |
| `katlux_query` | `@katlux/mcp-helper` | Unified compact lookup (`component:Name`, `prop:Comp.prop`, `provider:Name`, `composable:Name`, `helper:Name`, `preset:Target`, `init:Topic`, `config:Section`, `migration:code`, `migration:encryption`, `type:Name`, `token:cat`, `icon:kw`, `crypto:topic`) | ~40-400 tokens vs 28k in skill docs |
| `katlux_scaffold` | `@katlux/mcp-helper` | Generates clean Pug components, providers, pages, presets, or preset-component overrides | Clean boilerplate with zero prompt bloat |
| `katlux_validate_code` | `@katlux/mcp-helper` | Self-correction linter checking snippets or workspace files against component APIs, preset contracts, tokens, and versioned migration deprecations | Catches errors before user sees them |
| `katlux_workflow_init` | `@katlux/mcp-workflow` (opt-in) | Idempotently bootstraps `todo/tasks/`, `todo/archive/`, and `todo/INDEX.md` | Schema-safe workspace setup |
| `katlux_workflow_task` | `@katlux/mcp-workflow` (opt-in) | Schema-enforced `create`, `update`, `transition` (with close gate), and `archive` over `todo/` | Zero manual markdown corruption |
| `katlux_workflow_inspect` | `@katlux/mcp-workflow` (opt-in) | Compact `list` (ID + Title only, with `status`, `priority`, `milestone`, `relatedTask`, `component` filters & `sortBy: "priority"`), full single-task `get`, `archive` history, and `doctor` (`repair: true`) | Automated index & token-lean task discovery |

## Available Skills (Fallback & Deep Architectural Context)

If the Katlux MCP server is unavailable in the environment, or when deep architectural narratives, end-to-end design patterns, or framework config guidelines are needed, load only the specific skill relevant to your task:

| Skill | Description | When to Use |
| --- | --- | --- |
| [katlux-config](katlux-config/SKILL.md) | Standalone Vue 3 + Vite (`vite.config.ts`, `main.ts` / `createKatlux()`), Nuxt 3 (`nuxt.config.ts`, `app.config.ts`), Nuxt-vs-Vue differences, packages, dev workflow | Setting up Vue 3 or Nuxt projects, installing packages, monorepo commands |
| [katlux-mcp](katlux-mcp/SKILL.md) | Katlux MCP installation, IDE setup, `--plugin` wiring, `KATLUX_MCP_BUDGET`, and diagnostics | Configuring or troubleshooting Katlux MCP servers in an editor |
| [katlux-components](katlux-components/SKILL.md) | All UI component APIs (props, slots, events, examples) | Fallback when MCP is inactive or reviewing all components |
| [katlux-providers](katlux-providers/SKILL.md) | Data management, `ADataProvider`, all provider classes, composables, caching, encryption, API protocol | Deep data flow architecture, custom provider subclassing |
| [katlux-presets](katlux-presets/SKILL.md) | Preset system, creating custom presets, runtime switching, KLayout slot forwarding | Advanced visual theming, layout slot cascades |
| [katlux-tokens](katlux-tokens/SKILL.md) | CSS custom properties and design tokens reference | Complete token tables and design variable rules |

## How to Work Efficiently

1. **Project Introspection First**: Call `katlux_inspect_project` (`scope: 'slice'`, `'overview'`, `'stats'`, `'components'`, `'types'`, `'sql'`, `'diff'`, `'tests'`, `'providers'`, or `'presets'`) **before** running `grep` or reading multiple workspace files to understand how pages, components, providers, server API routes, database models, and types are wired in the consumer app.
2. **MCP Tools First**: Query `katlux_query` (`component:Name`, `provider:Name`, `prop:Comp.Prop`, `preset:Target`, `init:Topic`, `config:Section`, `type:Name`) to verify prop types, slots, events, preset override contracts, and project configuration before writing or editing code.
3. **Icon & Token Lookup**: Use `katlux_query` (`icon:Name`, `token:Category`) to verify icon names and theme variables instead of guessing or hardcoding styles.
4. **Self-Validation**: Run `katlux_validate_code` (via `code` snippet or workspace `filePath`) on newly generated or modified Vue/Pug templates, preset components, and stylesheets to self-correct issues with line-numbered diagnostics before delivering code.
5. **Atomic Skills**: Component and Provider skills are divided into atomic, per-component and per-provider markdown files under `components/` and `providers/`. Read only the specific atomic spec required for your task to preserve tokens.
6. **Never Inspect node_modules**: Never search or open files in `node_modules/@katlux/*` or `node_modules/`. All component APIs, props, slots, events, providers, and types are documented in Katlux MCP tools and atomic skill files.
