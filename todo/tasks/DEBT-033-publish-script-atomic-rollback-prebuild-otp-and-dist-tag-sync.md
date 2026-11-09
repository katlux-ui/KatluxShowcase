# [DEBT-033] Release Script (`publish.mjs`) Per-Package OTP Refresh, Atomic Rollback, and Dist-Tag Alignment

- **Status**: `[x] CLOSED`
- **Priority**: `P1`
- **Package**: `root (release tooling)`
- **Created**: `2026-11-08`
- **Completed**: `2026-11-09`

## 1. Summary & Context

Commit `d95cc55` moved the pre-flight verification gate before the initial OTP prompt in [`publish.mjs`](file:///home/cagatay/Desktop/projects/KatluxShowcase/publish.mjs#L370-L383) and added a per-package retry prompt on failure (`L458-L498`). However, three release-engineering gaps identified in Section C5 remain open:

1. **No rollback of uncommitted `package.json` mutations on partial publish or abort**:
   - In [`publish.mjs`](file:///home/cagatay/Desktop/projects/KatluxShowcase/publish.mjs#L438-L503), each package's `package.json` is mutated and written to disk immediately before `npm publish`. If package #4 of 7 fails and the operator chooses `'a'` (abort) or max retries are exhausted (`L479-L496`), `process.exit(1)` terminates the script leaving dirty, partially bumped `package.json` files on disk and no summary table of which packages succeeded vs. remained unpublished.
2. **Single OTP code reused across all 7 sequential `npm publish` invocations**:
   - Because each `npm publish` triggers `prepublishOnly` (`npm run build`), publishing all 7 workspace packages sequentially takes well over the 30-second TOTP validity window, virtually guaranteeing an `EOTP` failure midway through the loop.
3. **No dist-tag management / synchronization path (`npm dist-tag`)**:
   - `publish.mjs` has no mode or helper to inspect and synchronize npm dist-tags (`latest`, `alpha`, `beta`) across the 7 workspace packages without republishing tarballs. On npm, `@katlux/mcp`'s `latest` dist-tag remained stuck on `0.1.0-alpha.2` while `@katlux/toolkit`, `@katlux/providers`, and presets had `latest` on `0.1.0-beta.0` (which directly amplified the `npx @katlux/mcp` supply-chain issue in `BUG-051`).

## 2. Affected Files

- `publish.mjs`
- `tests/release/publish.test.ts`

## 3. Acceptance Criteria

- [x] Snapshot original `package.json` contents in memory before executing the release loop so that if any package fails before being published (or the user aborts), unpublished packages' `package.json` files are cleanly restored and a clear summary of `Published` vs. `Skipped/Reverted` packages is printed.
- [x] Build all selected packages upfront before prompting for the 2FA OTP code (or pass `--ignore-scripts` during `npm publish` after running `npm run build` for each selected package prior to the OTP prompt) so all `npm publish` network calls execute back-to-back within a single 30-second TOTP window.
- [x] Add a `--sync-tags` (or `dist-tag`) mode to `publish.mjs` that can promote or align a dist-tag (e.g. `latest`, `alpha`, `beta`) across all workspace packages using `npm dist-tag add <pkg>@<version> <tag>`.

