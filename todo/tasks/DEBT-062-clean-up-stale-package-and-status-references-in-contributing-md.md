# [DEBT-062] Clean up stale package and status references in CONTRIBUTING.md, CHANGELOG.md, and todo/INDEX.md

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: Docs (`CONTRIBUTING.md`, `CHANGELOG.md`, `todo/INDEX.md`)
- **Type**: `Documentation`
- **Assignee**: Unassigned
- **Created At**: 2026-11-24T15:36:59.819Z
- **Updated**: 2026-11-24
- **Closed At**: 2026-11-24T16:21:19.659Z

---

## 1. Objective

Several top-level documentation files contain stale pre-split references (`katlux-mcp/` in `CONTRIBUTING.md`, "seven publishable packages / `@katlux/mcp`" in `CHANGELOG.md`, and an outdated `BUG-063 through BUG-084` feature-freeze banner in `todo/INDEX.md` despite zero active bugs). Cleaning these up ensures external contributors and visitors see accurate project documentation on launch.

---

## 2. Scope & Requirements

- Update the package tree in `CONTRIBUTING.md` to list `katlux-mcp-core`, `katlux-mcp-helper`, and `katlux-mcp-workflow`.
- Update `CHANGELOG.md` `[Unreleased]` notes to match the 9 current publishable packages.
- Remove or refresh the stale feature-freeze banner in `todo/INDEX.md`.

---

## 3. Acceptance Criteria

- [x] `CONTRIBUTING.md` monorepo tree lists the split MCP packages (`katlux-mcp-core`, `katlux-mcp-helper`, `katlux-mcp-workflow`) instead of the legacy `katlux-mcp/` folder.
- [x] `CHANGELOG.md` `[Unreleased]` section accurately reflects all 9 publishable packages (including split `@katlux/mcp-*` packages).
- [x] `todo/INDEX.md` removes or updates the outdated `BUG-063 through BUG-084` strict feature-freeze banner now that active bugs are resolved.
