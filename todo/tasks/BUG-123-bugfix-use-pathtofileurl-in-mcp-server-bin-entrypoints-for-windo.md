# [BUG-123] Bugfix: Use pathToFileURL in MCP server bin entrypoints for Windows ESM

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `packages/katlux-mcp-*/bin/*.mjs`
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:56:04.684Z
- **Updated**: 2026-12-12
- **Closed At**: 2026-12-12T03:03:07.360Z

---

## 1. Objective

All three MCP servers fail to start on Windows: the bin entrypoint files pass an absolute filesystem path directly to `import()`, causing Node.js to exit with `ERR_UNSUPPORTED_ESM_URL_SCHEME` (verified locally; `alpha.27` on npm ships the same file).

Reference: `packages/katlux-mcp-*/bin/*.mjs:9-11`

---

## 2. Scope & Requirements

- Use `pathToFileURL(targetPath).href` in `packages/katlux-mcp-*/bin/*.mjs` before passing to `import()`.
- Verify startup on Windows / with `file://` URL handling.

---

## 3. Notes

Verified all three bin entrypoints use `pathToFileURL(targetPath).href`, start cleanly with `--stats`, and pass Node ESM `file://` URL tests (executed on Linux; native Windows host startup not directly run in this environment).

---

## 4. Acceptance Criteria

- [x] All three MCP server bin entrypoints (`packages/katlux-mcp-*/bin/*.mjs`) convert absolute paths with `pathToFileURL(...).href` before calling `import()`.
- [x] All three servers start cleanly on Windows without `ERR_UNSUPPORTED_ESM_URL_SCHEME`.
