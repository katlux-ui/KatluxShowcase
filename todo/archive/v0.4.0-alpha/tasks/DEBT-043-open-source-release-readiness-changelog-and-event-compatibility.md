# DEBT-043: Open-Source Release Readiness: Monorepo Public Release Manifest, Breaking Change Event Aliases Grace Period & Automated Changelog Pipeline

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P2` (Release Engineering & Open Source Readiness Debt) |
| **Package** | `root (release & documentation tooling)` |
| **Subsystem** | Monorepo Release Tooling (`publish.mjs`, `CHANGELOG.md`, `README.md`) |
| **Affected Files** | `publish.mjs`<br>`CHANGELOG.md`<br>`README.md`<br>`packages/katlux-toolkit/`<br>`packages/katlux-providers/` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

External audit of the project's trajectory toward open-source publication and public release highlighted several release engineering and backwards-compatibility deficits:

1. **Abrupt Removal of Event Contracts Without Compatibility Grace Periods**:
   - In recent refactoring, several component event contracts were abruptly removed or renamed (e.g. `page-change` in `KProductList` was eliminated, and custom event names were replaced with pure Vue 3 `update:*` contracts without backward-compatible alias fallback).
   - In open-source library ecosystems, breaking changes must provide at least a one-minor-version deprecation grace period where both the legacy event (with a console deprecation warning) and the new event contract are simultaneously supported.

2. **Absence of Unified Public Changelog & Breaking Changes Migration Guide**:
   - The repository currently lacks a standardized root `CHANGELOG.md` tracing features, bug fixes, breaking changes, and migration steps across packages (`@katlux/toolkit`, `@katlux/providers`, `@katlux/presets`, `@katlux/mcp`).
   - Consumers upgrading versions have no clear guidance on required code modifications.

3. **Public Repository Preparation**:
   - Preparing the repository for public visibility requires sanitizing git history of any mock secrets, standardizing package licenses, updating stale README versions and badges, and establishing clean contribution guidelines.

---

## 2. Root Cause Analysis

- **Rapid Internal Iteration Prior to Public Release**:
  - Focus was centered on rapid feature iteration, leading to abrupt breaking API cleanups without deprecation bridges or public-facing documentation.

---

## 3. Required Remediation

1. **Implement Event Compatibility Bridges**:
   - In components where legacy events were renamed (such as `page-change` in `KProductList` or event aliases in `MultiTabs`), emit both the new `update:*` contract and the legacy event, logging a single `console.warn` advising developers of the upcoming deprecation in the next major milestone.
2. **Scaffold Standardized `CHANGELOG.md`**:
   - Establish a Conventional Commits-based or release-synced `CHANGELOG.md` generator in `publish.mjs`.
   - Document breaking changes and migration steps for `v0.1.x` -> `v0.2.x` -> `v0.3.x`.
3. **Public Release Audit Checklist**:
   - Update all package `README.md` files with accurate current version badges and installation instructions.
   - Verify that all secrets in showcase and tests are explicitly mocked or generated client-side.

---

## 4. Acceptance Criteria

- [x] Deprecated event contracts are bridged with single-warn deprecation notices (`MultiTabs.global.vue` via `warnDeprecatedOnce`, plus existing `createLegacyEventEmitter` bridges in `KDataIterator`, `KDatePicker`, `KTreePicker`, `KCombobox`, `KGantt`). *Maintainer decision*: `KProductList` `@page-change` remains removed per closed `DEBT-037` and is documented in `CHANGELOG.md` breaking changes & migration guide.
- [x] Root `CHANGELOG.md` is populated with release history (`v0.1.x` -> `v0.2.x` -> `v0.3.x`), breaking change notes, and upgrade migration guide.
- [x] Root `README.md`, `CONTRIBUTING.md`, `LICENSE` files across all 7 packages, and all package `README.md` files reflect current architecture, versions, and installation instructions.
- [x] `publish.mjs` incorporates pre-release `validateChangelog`, Conventional Commits `syncChangelog` (`--update-changelog`), and `syncReadmeVersions`, covered by unit tests in `tests/release/publish.test.ts`.

