# [DEBT-061] Add repository, homepage, bugs, and keywords metadata to all publishable package.json files

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: Monorepo Packages (`packages/*/package.json`)
- **Type**: `Release`
- **Assignee**: Unassigned
- **Created At**: 2026-11-24T15:36:51.495Z
- **Updated**: 2026-11-24
- **Closed At**: 2026-11-24T16:15:35.915Z

---

## 1. Objective

Publishable workspace `package.json` files (e.g., `@katlux/toolkit`, `@katlux/providers`, presets, blocks, and `@katlux/mcp-*`) are missing standard npm metadata fields (`repository`, `homepage`, `bugs`, `keywords`). As a result, npmjs.com package pages do not link back to the GitHub repository or issue tracker and suffer from poor search discoverability.

---

## 2. Scope & Requirements

- Add `repository` (including monorepo `directory`), `homepage`, `bugs`, and relevant `keywords` fields to every publishable `packages/*/package.json`.
- Verify metadata formatting and dry-run release scripts (`npm run release:dry`).

---

## 3. Acceptance Criteria

- [x] All 9 publishable workspace `packages/*/package.json` files include valid `repository` (with `type`, `url`, and `directory`), `homepage`, `bugs`, and `keywords` fields.
- [x] Package metadata points consistently to the canonical public GitHub repository URL and `https://katlux.dev`.
- [x] `npm run release:dry` validates cleanly across all packages without schema or manifest errors.
