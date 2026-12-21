# [TASK-246] Verify and apply legacy @katlux/mcp npm deprecation and align MCP package dist-tags

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: Release Pipeline (`scripts/deprecate-legacy-mcp.mjs`, `scripts/publish/releaseExecutor.mjs`)
- **Type**: `Release`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:53:05.699Z
- **Updated**: 2026-12-18
- **Closed At**: 2026-12-18T13:46:56.374Z

---

## 1. Objective

The deprecation helper `scripts/deprecate-legacy-mcp.mjs` and dist-tag sync logic exist in the repository, but live npm registry state must be verified and executed: the legacy monolithic `@katlux/mcp` package must be marked deprecated on npm, and npm dist-tags (`latest` vs `alpha`) on the split MCP packages must not lag behind the published release (previously reported as `latest` stuck at `alpha.26`).

---

## 2. Scope & Requirements

- Verify live npm registry deprecation metadata for `@katlux/mcp` and run `npm run release:deprecate-legacy-mcp` if still undeprecated.
- Verify live npm `dist-tags` for the split MCP packages and run `npm run release:tags` if `latest` / `alpha` tags are out of sync with the published release.

---

## 3. Acceptance Criteria

- [x] Legacy @katlux/mcp package is verified as deprecated on the live npm registry (executing scripts/deprecate-legacy-mcp.mjs with npm 2FA OTP if not yet applied).
- [x] Live npm dist-tags (latest and alpha) across the split MCP packages are verified and aligned with the published release so latest does not lag on alpha.26.
