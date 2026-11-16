# Katlux Toolkit: Skills Index

> [!NOTE]
> This file is **auto-generated** by `npx @katlux/toolkit katlux-add-ref`.
> Do not edit manually — re-run the command to update.

## Katlux MCP Server (Recommended for AI Agents)

When the **Katlux MCP Server** (`katlux` / `@katlux/mcp-core` host auto-discovering installed `@katlux/mcp-helper` and opt-in `@katlux/mcp-workflow` plugins) is configured in your agent environment, **always call MCP tools first** instead of loading full `SKILL.md` reference files. MCP tools return exact, atomic schemas on demand, saving up to ~93% context tokens and preventing hallucinations.

| MCP Tool | Provider Plugin | Purpose & Usage | Token Advantage |
| --- | --- | --- | --- |
| `katlux_inspect_project` | `@katlux/mcp-core` (+ enriches from active plugins) | Fast read-only project introspection and bidirectional cross-stack map. Core scopes: `overview`, `stats`, `components`, `types`, `sql`, `slice`, `diff`. Helper plugin adds `providers` and `presets` when `@katlux/*` is detected | ~200-500 tokens vs 20k+ reading multiple project files |
| `katlux_batch` | `@katlux/mcp-core` | Executes multiple MCP tool calls across Core and active plugins in one round-trip | Eliminates redundant turns |
| `katlux_query` | `@katlux/mcp-helper` | Unified compact lookup (`component:Name`, `prop:Comp.prop`, `provider:Name`, `type:Name`, `tokens:cat`, `icon:kw`, `encryption:topic`) | ~40-400 tokens vs 28k in skill docs |
| `katlux_scaffold` | `@katlux/mcp-helper` | Generates clean Pug components, providers, pages, presets, or preset-component overrides | Clean boilerplate with zero prompt bloat |
| `katlux_validate_code` | `@katlux/mcp-helper` | Self-correction linter checking snippets or workspace files against component APIs, preset contracts, tokens, and deprecated symbols | Catches errors before user sees them |
| `katlux_get_component` / `katlux_lookup_prop` / `katlux_list_components` | `@katlux/mcp-helper` | Atomic component schema, prop/event/slot lookup, and category discovery | ~40-300 tokens vs full docs |
| `katlux_get_provider` / `katlux_get_encryption` / `katlux_get_type` | `@katlux/mcp-helper` | Provider options, encryption recipes, and TS types/enums | ~200-500 tokens vs 15k specs |
| `katlux_list_icons` / `katlux_get_tokens` / `katlux_create_preset` / `katlux_scaffold_preset_component` | `@katlux/mcp-helper` | SVG icon search, CSS variables, preset scaffolding, and typed preset component overrides | ~100-300 tokens per lookup |
| `katlux_workflow_init` | `@katlux/mcp-workflow` (opt-in) | Idempotently bootstraps `todo/tasks/`, `todo/archive/`, and `todo/INDEX.md` | Schema-safe workspace setup |
| `katlux_workflow_task` | `@katlux/mcp-workflow` (opt-in) | Schema-enforced `create`, `update`, `transition` (with close gate), and `archive` over `todo/` | Zero manual markdown corruption |
| `katlux_workflow_inspect` | `@katlux/mcp-workflow` (opt-in) | `list`, `get`, `archive` history indexing, and `doctor` (with `repair: true`) | Automated index & ref hygiene |

## Available Skills (Fallback & Deep Architectural Context)

If the Katlux MCP server is unavailable in the environment, or when deep architectural narratives, end-to-end design patterns, or framework config guidelines are needed, load only the specific skill relevant to your task:

| Skill | Description | When to Use |
| --- | --- | --- |
| [katlux-config](katlux-config/SKILL.md) | Project setup, `nuxt.config.ts`, `app.config.ts`, packages, dev workflow | Setting up the project, installing packages, monorepo commands |
| [katlux-components](katlux-components/SKILL.md) | All UI component APIs (props, slots, events, examples) | Fallback when MCP is inactive or reviewing all components |
| [katlux-providers](katlux-providers/SKILL.md) | Data management, `ADataProvider`, all provider classes, composables, caching, encryption, API protocol | Deep data flow architecture, custom provider subclassing |
| [katlux-presets](katlux-presets/SKILL.md) | Preset system, creating custom presets, runtime switching, KLayout slot forwarding | Advanced visual theming, layout slot cascades |
| [katlux-tokens](katlux-tokens/SKILL.md) | CSS custom properties and design tokens reference | Complete token tables and design variable rules |

## How to Work Efficiently

1. **Project Introspection First**: Call `katlux_inspect_project` (`scope: 'slice'`, `'overview'`, `'presets'`, `'types'`, or `'sql'`) **before** running `grep` or reading multiple workspace files to understand how pages, components, providers, server API routes, database models, and types are wired in the consumer app.
2. **MCP Tools First**: Query `katlux_get_component` or `katlux_get_provider` to verify prop types, slots, and events before writing or editing code.
3. **Icon & Token Lookup**: Use `katlux_list_icons` to verify icon names and `katlux_get_tokens` for theme variables instead of guessing or hardcoding styles.
4. **Self-Validation**: Run `katlux_validate_code` (via `code` snippet or workspace `filePath`) on newly generated or modified Vue/Pug templates, preset components, and stylesheets to self-correct issues with line-numbered diagnostics before delivering code.
5. **Atomic Skills**: Component and Provider skills are divided into atomic, per-component and per-provider markdown files under `components/` and `providers/`. Read only the specific atomic spec required for your task to preserve tokens.
6. **Never Inspect node_modules**: Never search or open files in `node_modules/@katlux/*` or `node_modules/`. All component APIs, props, slots, events, providers, and types are documented in Katlux MCP tools and atomic skill files.
