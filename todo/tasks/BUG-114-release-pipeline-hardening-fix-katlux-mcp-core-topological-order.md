# [BUG-114] Release Pipeline Hardening: Fix @katlux/mcp-core Topological Order, Direct-Publish Prebuild Guard, Publish-Flow latest Protection & README MCP Sync

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `publish.mjs`, `scripts/publish/**`, `README.md`, `packages/katlux-mcp-workflow/README.md`
- **Type**: `Bugfix`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Re-evaluation of M2, M3, M4, m5, and m8 (`publish.mjs`, `scripts/publish/**`, `README.md`) after `BUG-078` revealed remaining flaws in the release pipeline and package documentation:

1. **Inverted Topological Order Between `@katlux/toolkit` and `@katlux/mcp-core` (`scripts/publish/versioningAndPlans.mjs:44-58, 197-200`)**:
   - `applyReleasePlanToPackageJsons()` mutates `@katlux/toolkit/package.json` up front to set `pkgJson.katlux.mcpVersion = mcpCoreItem.targetVersion` (and `syncSkillDocs` updates `packages/katlux-toolkit/bin/ai-init.mjs` with `mcpVersion`).
   - However, `sortPackagesTopologically()` assigns `@katlux/toolkit` priority `2` and `@katlux/mcp-core` priority `30`.
   - As a result, `@katlux/toolkit` is built and published to npm **before** `@katlux/mcp-core` is published. If `@katlux/mcp-core` is subsequently skipped or fails to publish (e.g., OTP error), `@katlux/toolkit` is already live on npm pointing `katlux.mcpVersion` to an unpublished, non-existent version of `@katlux/mcp-core`, and `restoreUnpublishedPackages()` does not revert `@katlux/toolkit/package.json` because `@katlux/toolkit` is already marked as published.
2. **Hardcoded Dependency Sync & Direct `executeReleasePlan` Stale Build Risk (`versioningAndPlans.mjs:137-203`, `releaseExecutor.mjs:215-217`)**:
   - `applyReleasePlanToPackageJsons()` only updates `dependencies` for three hardcoded package names (`@katlux/toolkit`, `@katlux/providers`, `@katlux/mcp-core`), ignoring `peerDependencies` / `optionalDependencies` and any other internal workspace packages.
   - In `executeReleasePlan()`, if `options.alreadyPrepared` is `false`, it calls `applyReleasePlanToPackageJsons()` without running `prebuildPackages()`, and then invokes `npm publish --ignore-scripts`, which would publish a stale `dist/module.json` from before the version bump.
3. **Pre-Release `latest` Guard Missing in Normal Publish Flow (`publish.mjs:136-174`, `releaseExecutor.mjs:195-258`)**:
   - While `runSyncTags` (`npm run release:tags`) now guards against assigning `latest` to a pre-release version (`0.1.1-alpha.x`), `buildInteractiveReleasePlan` and `executeReleasePlan` lack this guard when publishing with `--tag=latest` and a pre-release version string.
   - In addition, on the npm registry, `@katlux/toolkit@0.1.1-alpha.146` still has `"version": "0.1.1-alpha.145"` in its published `dist/module.json` and `latest` dist-tags on npm for toolkit, providers, preset-modern, block-charts, and block-ecommerce remain on `0.1.0-beta.0` until the next release / tag sync is executed.
4. **Partial Publish Interrupt Desync & Missing Lint in Pre-Flight (`publish.mjs:237-249`, `versioningAndPlans.mjs:245-261`)**:
   - If `SIGINT`/`SIGTERM` occurs after one or more packages have been published, `handleInterrupt` restores unpublished `package.json` files and exits without running `syncChangelog`, `syncSkillDocs`, or `syncReadmeVersions` for the already-published packages.
   - `runPreflight()` runs `npm run typecheck:all` and `npm run test`, omitting `npm run lint`.
5. **Stale `@katlux/mcp` Package Entry in Root `README.md` (`README.md:22,58`)**:
   - Root `README.md` still lists the legacy `@katlux/mcp` package instead of `@katlux/mcp-core`, `@katlux/mcp-helper`, and `@katlux/mcp-workflow` (so `syncReadmeVersions` never updates the new MCP packages in `README.md`), and `packages/katlux-mcp-workflow/README.md` lacks a version badge.

---

## 2. Scope & Requirements

- 1. Compute true topological order in `sortPackagesTopologically` and `isDependentOnPackage` (placing `@katlux/mcp-core` before `@katlux/toolkit` and inspecting `dependencies`/`peerDependencies`/`optionalDependencies` dynamically).
- 2. Sync internal `@katlux/*` versions across `dependencies` and `peerDependencies`, and require `prebuildPackages` whenever `executeReleasePlan` mutates `package.json` (`alreadyPrepared: false`).
- 3. Add the pre-release `latest` dist-tag guard (`--force-latest` / explicit confirmation) to `buildInteractiveReleasePlan` and `executeReleasePlan`.
- 4. Add `npm run lint` to `runPreflight()` and sync docs (`CHANGELOG.md`, `README.md`, `SKILL.md`) for any already-published packages even on partial failure/interrupt.
- 5. Update root `README.md` to list `@katlux/mcp-core`, `@katlux/mcp-helper`, and `@katlux/mcp-workflow`, add the version badge to `packages/katlux-mcp-workflow/README.md`, and add unit tests in `tests/release/`.

---

## 3. Acceptance Criteria

- [x] Fix topological sorting and dependency graph detection in `scripts/publish/versioningAndPlans.mjs` (`sortPackagesTopologically`, `isDependentOnPackage`, `findBlockedUpstream`) so `@katlux/mcp-core` (and its plugins) are sorted and published BEFORE `@katlux/toolkit` whenever `@katlux/toolkit` syncs `katlux.mcpVersion`, and dynamically inspect `dependencies`, `peerDependencies`, and `optionalDependencies` across all workspace packages rather than relying on hardcoded package lists.
- [x] In `scripts/publish/versioningAndPlans.mjs` (`applyReleasePlanToPackageJsons`) and `scripts/publish/releaseExecutor.mjs`, sync internal `@katlux/*` version ranges across both `dependencies` and `peerDependencies`, and ensure `executeReleasePlan` never runs `npm publish --ignore-scripts` after mutating `package.json` without executing `prebuildPackages` (so `dist/module.json` can never carry a stale version even when `alreadyPrepared` is false).
- [x] Enforce pre-release `latest` dist-tag protection (`isPrereleaseVersion`) inside `buildInteractiveReleasePlan` (`publish.mjs`) and `executeReleasePlan` (`scripts/publish/releaseExecutor.mjs`) — not only in `runSyncTags` — requiring `--force-latest` or explicit confirmation whenever `targetChannel === 'latest'` is paired with a pre-release version.
- [x] Ensure `runPreflight()` in `scripts/publish/versioningAndPlans.mjs` executes `npm run lint` alongside `npm run typecheck:all` and `npm run test`, and ensure `SIGINT`/`SIGTERM` or partial-publish aborts still synchronize `CHANGELOG.md`, `README.md`, and `.agents/skills/katlux-config/SKILL.md` for any packages that were already published to npm during that session.
- [x] Update root `README.md` (`Packages` table and `AI Skills & MCP Server` section) to replace the legacy `@katlux/mcp` row with `@katlux/mcp-core`, `@katlux/mcp-helper`, and `@katlux/mcp-workflow`, add the missing npm version badge to `packages/katlux-mcp-workflow/README.md`, and add unit tests in `tests/release/` covering `@katlux/mcp-core -> @katlux/toolkit` cascade abort, `alreadyPrepared: false` prebuild enforcement, and `latest` pre-release guard during `executeReleasePlan`.
