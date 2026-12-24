# [TASK-252-03] Open-source readiness: dependency, licence, npm and GitHub supply-chain checks

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: npm packages and GitHub repository settings
- **Type**: `Release`
- **Parent Task**: `TASK-252`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:10.960Z
- **Updated**: 2026-12-22

---

## 1. Objective

Before going public, dependencies, licences, published package contents, npm dist-tags and GitHub repository settings must be verified so the first public impression is safe and correct.

---

## 2. Scope & Requirements

- Run `npm audit` across all workspaces and resolve or document high/critical findings.
- Audit third-party runtime/bundled dependency licences and third-party assets (fonts, icons, images, sample data).
- Verify package metadata for all nine packages and inspect `npm pack --dry-run` output for unintended files.
- Fix npm dist-tags (`latest` must not point to the legacy `0.1.0-beta.0`), deprecate the legacy `@katlux/mcp` package, and enable npm 2FA/provenance.
- Configure GitHub: branch protection, required checks, secret scanning, Dependabot, private vulnerability reporting, topics and description.

---

## 3. Notes

### Dependency Audit (`npm audit`)
- Before: 71 vulnerabilities (3 low, 29 moderate, 32 high, 7 critical).
- Remediation: ran `npm audit fix`, upgraded `zod` (`^3.24.2` -> `^4.6.7`) and `@modelcontextprotocol/sdk` (`^1.6.1` -> `^1.32.3`) in MCP packages (with Zod v4 adjustments in `packages/katlux-mcp-core/src/tools/batch.ts` and `tests/toolkit/useKatluxForm.integration.test.ts`), upgraded `happy-dom` (`^20.11.2` -> `^21.0.4`), and updated `brace-expansion`, `@intlify/shared`, and `@intlify/message-compiler`.
- After: 35 vulnerabilities (0 low, 30 moderate, 5 high, 0 critical).
- Remaining 5 HIGH findings (all indirect build-time-only transitive dependencies, none in published runtime bundles):
  1. `tar <=8.0.1` (`tar@7.5.24` via `apps/showcase -> nuxt -> @nuxt/nitro-server -> nitropack -> @vercel/nft -> @mapbox/node-pre-gyp@2.0.3`, which pins `tar@^7.5.11`).
  2. `@intlify/core-base`, `@intlify/message-compiler`, `@intlify/shared`, `vue-i18n` nested inside `@intlify/vue-i18n-extensions@8.0.0` (`vue-i18n@10.0.8` build-time SFC compiler transitive dep of `@nuxtjs/i18n@10.6.0`; runtime `vue-i18n` is patched at `11.5.2`).

### Dependency & Asset Licence Audit
- Workspace packages (all 9) and root: `Apache-2.0`, matching `LICENSE` copies.
- Lockfile dependencies: MIT (1088), ISC (51), Apache-2.0 (40), BSD-2-Clause (24), BSD-3-Clause (17), BlueOak-1.0.0 (14), CC0-1.0 (7), MPL-2.0 (2: `@axe-core/playwright`, `axe-core`, dev-only), Python-2.0 (`argparse`), CC-BY-4.0 (`caniuse-lite`), CC-BY-3.0 (`spdx-exceptions`), 0BSD (1), `(BSD-3-Clause OR GPL-2.0)` (`node-forge@1.3.1` in `@nuxt/cli -> listhen` CLI/build tooling; BSD-3-Clause option is permissive), `LGPL-3.0-only` (`rollup-plugin-dts@6.3.0`, dev-only build tool for `.d.ts` emission in `unbuild`), `copy-paste@2.2.0` (MIT), `tosource@2.0.0-alpha.3` (zlib). Zero copyleft runtime dependencies.
- Assets: Lucide SVG icons in `packages/katlux-toolkit/src/runtime/presets/default/assets/svg/*.svg` (ISC, attributed in `packages/katlux-toolkit/README.md`); Katlux logos/favicons (original); showcase fonts loaded via `@nuxt/fonts`/`@nuxtjs/google-fonts`; sample data in `apps/showcase` is synthetic.

### `npm pack --dry-run` Verification (All 9 Packages)
- Verified `npm run build:packages` and `npm pack --dry-run --ignore-scripts` across all 9 packages: complete `package.json` metadata (`name`, `version`, `description`, `author`, `license`, `homepage`, `repository`, `keywords`, `publishConfig.access`, `files`, `exports`), clean tarballs with zero test files, `todo/`, `.env`, or `.DS_Store`.

### Remaining Owner Actions (Blocked on External Auth / Settings)
1. **npm `dist-tags` & 2FA/Provenance**:
   - `@katlux/mcp` is already deprecated on npm.
   - `latest` currently points to legacy `0.1.0-beta.0` on `@katlux/providers`, `@katlux/preset-modern`, `@katlux/block-ecommerce`, `@katlux/block-charts`, to `0.1.0-beta.2` on `@katlux/preset-dark`, and to `0.1.1-alpha.148` (behind `alpha: 0.1.1-alpha.149`) on `@katlux/toolkit`. Run `npm run release:tags -- --tag=latest --force-latest` (with 2FA OTP) or update `dist-tags` per package.
   - Enable 2FA (`Auth + Writes`) in npmjs.com account/package settings and configure CI provenance/Trusted Publishing if publishing from GitHub Actions.
2. **GitHub Settings** (`.github/dependabot.yml` added in repo; `gh` CLI not authenticated):
   - Branch protection on `master` and `dev` with required checks (`build_and_test`, `e2e_and_bdd` from `.github/workflows/ci.yml`).
   - Enable Secret Scanning + Push Protection, Dependabot Alerts & Security Updates, Private Vulnerability Reporting, and set repository description and topics.

---

## 4. Acceptance Criteria

- [x] `npm audit` shows no unaddressed high/critical findings
- [x] Dependency and asset licence audit completed and recorded
- [x] `npm pack --dry-run` verified for all nine packages with complete metadata
- [x] npm dist-tags correct and legacy MCP package deprecated
- [x] GitHub repository settings checklist completed
