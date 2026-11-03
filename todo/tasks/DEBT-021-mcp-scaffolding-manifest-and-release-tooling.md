# [DEBT-021] MCP Scaffolding Manifest Sync, Arbitrary CWD Confinement & Release Tooling Tag Convergence

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / Tooling & Release Infrastructure)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/mcp`, `scripts/` / `createPreset.ts`, `scaffold.ts`, `publish.mjs`
- **Related Files**: `packages/katlux-mcp/src/tools/createPreset.ts:13-25`, `packages/katlux-mcp/src/tools/scaffold.ts:43, 151-170`, `packages/katlux-mcp/tests/tools.spec.ts:189-223`, `scripts/publish.mjs:277-289, 369-378`
- **Assignee**: Unassigned

---

## Description

1. **MCP `katlux_create_preset` Arbitrary CWD**:
   - `createPreset.ts` accepts any caller-provided `cwd` path without validation or confinement within the user's workspace root.

2. **`katlux_scaffold` Generates Non-Existent Component APIs**:
   - The scaffolding tool outputs deprecated or non-existent props and components:
     - Generates `KBadge` (does not exist in `@katlux/toolkit`).
     - Generates `KButton :busy` and `htmlType` (actual props are `:loading` and native button attributes).
     - Generates `KTextbox :error` (actual prop is `:validation`).
     - Generates `KCombobox :options` (requires `dataProvider`).
   - The test suite only asserts substring presence without verifying against component prop definitions.

3. **Hardcoded MCP Server Version & Heavy Dependency Footprint**:
   - MCP server hardcodes version string `'0.1.0-alpha.1'`.
   - The package depends directly on the entire toolkit (`nuxt-kit`, `pug`, `sass`, `i18n`), creating a heavy footprint when invoked via `npx`.

4. **Release Tooling (`publish.mjs`) Mismatches**:
   - A single 2FA OTP is shared sequentially across 7 packages within a 30-second window with no rollback or recovery mechanism if a middle package fails.
   - `dist-tag` divergence: the `latest` npm tag for `@katlux/toolkit`, `@katlux/providers`, and `@katlux/preset-modern` is `0.1.0-beta.0`, whereas `@katlux/mcp` was published as `0.1.0-alpha.2`.
   - Typechecking on `packages/katlux-mcp/tests/tools.spec.ts` fails with 10 `isError` type errors.

---

## Acceptance Criteria

1. **Path Confinement in MCP Tools**:
   - Restrict `createPreset` and file writing tools to the workspace root or valid user project directories.
2. **Scaffold Component Prop Manifest Sync**:
   - Update `scaffold.ts` templates to emit only current `@katlux/toolkit` components and validated props.
3. **Release Tooling Hardening**:
   - Add prompt or retry handling for OTP in `publish.mjs`, and support per-package dry-run and atomic publish tags.
   - Synchronize npm dist-tags across all monorepo packages.
4. **Fix MCP Test Type Errors**:
   - Fix 10 `isError` typecheck errors in `katlux-mcp/tests/tools.spec.ts`.
