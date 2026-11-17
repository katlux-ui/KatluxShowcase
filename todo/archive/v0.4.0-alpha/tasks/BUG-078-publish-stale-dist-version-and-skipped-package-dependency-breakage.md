# BUG-078: Release Pipeline (`publish.mjs`): Pre-Build Publishes Stale `dist/module.json` Version & Skipped Packages Publish Broken Dependencies

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Release Pipeline & Package Integrity Defect) |
| **Package** | `root (release tooling)` |
| **Subsystem** | Release Script (`publish.mjs`) |
| **Affected Files** | `publish.mjs` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

Audit of the monorepo publishing workflow (`publish.mjs`) identified three severe packaging and dependency propagation bugs:

1. **Published Packages Ship Stale Version in `dist/module.json` (`publish.mjs:712-720, 790-811`)**:
   - In `publish.mjs`:
     ```javascript
     // L716:
     prebuildPackages(releasePlan, { isDryRun })
     ...
     // L793 (during per-package publishing):
     pkgJson.version = item.targetVersion
     fs.writeFileSync(item.jsonPath, JSON.stringify(pkgJson, null, '\t') + '\n')
     ```
   - `prebuildPackages` runs `npm run build` on all packages *before* `pkgJson.version` is bumped to the new target release version!
   - When `@nuxt/module-builder` builds `@katlux/toolkit`, it reads the unbumped `package.json` to generate `dist/module.json`.
   - Verified on NPM registry: `@katlux/toolkit@0.1.1-alpha.146` was published with `"version": "0.1.1-alpha.145"` inside its bundled `dist/module.json`!
2. **Skipping a Package Publishes Dependent Packages with Broken/Phantom Versions (`publish.mjs:795-804, 853-859`)**:
   - If a package publish fails or is skipped by the operator with `'s'` / `'skip'` (e.g. `@katlux/toolkit` fails OTP):
     ```javascript
     // L855:
     fs.writeFileSync(item.jsonPath, packageSnapshots.get(item.jsonPath), 'utf-8')
     itemResult.status = 'skipped'
     break // skips toolkit, continues loop to next package!
     ```
   - When the loop continues to dependent packages (e.g. `@katlux/preset-modern`, `@katlux/block-ecommerce`):
     ```javascript
     // L798:
     pkgJson.dependencies['@katlux/toolkit'] = `^${toolkitItem.targetVersion}`
     ```
     `publish.mjs` updates dependent packages to depend on the *target* version of `@katlux/toolkit` that was skipped and never published!
   - The downstream packages are successfully published to NPM with dependencies pointing to a non-existent version of `@katlux/toolkit`, completely breaking `npm install` for all downstream users.
3. **No Pre-Release Guard on Dist-Tags & Stale `latest` Tag (`publish.mjs:425-496`)**:
   - In `syncDistTags`:
     - When running `npm run release:tags`, typing `latest` blindly retags the current local version (e.g. `0.1.1-alpha.146`) without warning or requiring an explicit `--force` confirmation.
     - Meanwhile, `npm i @katlux/toolkit` still installs `0.1.0-beta.0` on npm because dist-tags across toolkit, providers, preset-modern, and blocks were never safely synced.

---

## 2. Root Cause Analysis

### 2.1. Inverted Pre-Build and Version Bump Sequence
`publish.mjs` performed pre-building before bumping package versions in order to minimize OTP latency, but failed to bump `package.json` versions *prior* to running the pre-build step.

### 2.2. Independent Loop Progression After Upstream Failure
Skipping or failing a core dependency (`@katlux/toolkit` or `@katlux/providers`) should immediately abort the entire release pipeline or pin downstream dependencies back to their existing published versions.

### 2.3. Missing Tag Semver Validation
`syncDistTags` treated `latest` identically to pre-release channels (`alpha`, `beta`, `next`), permitting pre-releases to overwrite the `latest` stable tag without validation.

---

## 3. Implementation Requirements

1. **Bump Version Before Pre-Build (`publish.mjs`)**:
   - Update `package.json` files for all packages in the release plan *before* executing `prebuildPackages()`.
   - If pre-build fails, restore all `package.json` files from snapshots.
2. **Cascade Abort on Core Package Skip/Failure (`publish.mjs`)**:
   - If `@katlux/toolkit` or `@katlux/providers` fails or is skipped, immediately abort publishing of all dependent packages (`preset-*`, `block-*`).
   - Do not allow dependent packages to publish with unreleased dependency versions.
3. **Add Pre-Release Tag Protection (`publish.mjs`)**:
   - In `syncDistTags`, if `targetTag === 'latest'` and the version contains a pre-release identifier (`alpha`, `beta`, `rc`), display a prominent warning and require explicit confirmation (`--force-latest` or confirmation prompt).

---

## 4. Verification & Testing Criteria

- [x] Test dry-run build: Verify that `dist/module.json` matches the new target version when `publish.mjs` runs.
- [x] Test skip cascade: Simulate skipping `@katlux/toolkit` during multi-package publish; verify downstream packages are safely aborted and not published with phantom versions.
- [x] Test dist-tag guard: Attempt to set `latest` to an alpha version; verify confirmation guard triggers.

