# [TASK-027] Katlux MCP Server for AI-Assisted Development

- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-10-01
- **Target Milestone**: `v0.3.0`
- **Component / Package**: `@katlux/mcp` / `@katlux/toolkit`
- **Assignee**: Antigravity Agent

---

## Description
Build an MCP (Model Context Protocol) server that gives AI coding assistants surgical, on-demand access to Katlux APIs — replacing bulk skill file loading with targeted tool calls. Instead of an agent loading a 42KB component reference to find one prop table, it calls `get_component_api("KDatatable")` and gets ~800 tokens of exactly what it needs.

---

## Acceptance Criteria & Delivered Features
- [x] Implement MCP server as `@katlux/mcp` (standalone package, zero Nuxt dependency).
- [x] **`katlux_get_component(name)`**: Returns props, slots, events, and a usage example for a single component.
- [x] **`katlux_get_provider(name)`**: Returns targeted usage examples for a specific `ADataProvider` subclass.
- [x] **`katlux_list_icons(query?)`**: Returns the full list of available `KIcon` icon names (48 SVG icons) with fuzzy search.
- [x] **`katlux_get_tokens(category?)`**: Returns CSS custom properties for a given token category.
- [x] **`katlux_scaffold(template, options)`**: Generates boilerplate Nuxt page patterns.
- [x] **`katlux_validate_code(code)`**: Validates a Pug/Vue snippet against known Katlux component APIs.
- [x] **`katlux_create_preset(name, base?)`**: Scaffolds custom presets using the single source of truth `createPreset` engine.
- [x] Full unit test suite in `packages/katlux-mcp/tests/` (18/18 passing tests).
