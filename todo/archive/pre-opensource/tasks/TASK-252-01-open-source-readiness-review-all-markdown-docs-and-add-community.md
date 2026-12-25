# [TASK-252-01] Open-source readiness: review all markdown docs and add community files

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: Root markdown and community files
- **Type**: `Documentation`
- **Parent Task**: `TASK-252`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:10.549Z
- **Updated**: 2026-12-22
- **Closed At**: 2026-12-19T20:45:13.486Z

---

## 1. Objective

Before going public, every markdown file a visitor will read must be accurate, consistent and free of internal-only content, and the standard community health files must exist.

---

## 2. Scope & Requirements

- Root `README.md`: overview, `@alpha` install, package list, badges, quick start, links.
- `LICENSE` (Apache-2.0): root and nine package copies match; copyright holder/year; NOTICE if required.
- `SECURITY.md`: supported versions, contact and timelines, crypto notice and audit status.
- `CONTRIBUTING.md`: works from a clean clone, Conventional Commits, test/lint commands, PR process, CLA/DCO decision.
- `CODE_OF_CONDUCT.md` and `CHANGELOG.md`: valid enforcement contact; accurate [Unreleased] section and versions.
- Per-package READMEs (nine packages): install, usage, badges, alpha disclaimer, no broken links.
- Add `.github/ISSUE_TEMPLATE/`, `.github/PULL_REQUEST_TEMPLATE.md`, support info and `CODEOWNERS`.

---

## 3. Notes

Reviewed all root markdown docs, synced all 9 package LICENSE files byte-for-byte with root LICENSE (fixing truncated packages/katlux-mcp-workflow/LICENSE and trailing newline in packages/katlux-mcp-core/LICENSE), updated all 9 package READMEs (alpha disclaimer, badges, install/usage, docs/license links), added .github/SUPPORT.md, .github/CODEOWNERS, and .github/ISSUE_TEMPLATE/config.yml, and updated issue/PR templates. Verified 18 markdown files with 0 broken links and 0 internal IDs. Remaining: clean-clone verification of CONTRIBUTING setup steps and confirming @katlux-ui/maintainers team exists in GitHub for CODEOWNERS.

---

## 4. Notes

Clean-clone verification run (npm install, npm run dev:packages, npm run ai:check, npm run ai:test): npm install, dev:packages, and ai:check (all 13 monorepo targets, 0 errors) PASSED. ai:test exited 1 with 3 failures: (1) 2x packages/katlux-mcp-core/tests/binEntrypoints.spec.ts failed because dev:packages stubs @katlux/mcp-core via unbuild --stub without ESM named export startServer (use build:packages instead of dev:packages before running full tests); (2) packages/katlux-mcp-helper/tests/inspectProject.spec.ts:414 expects folder name 'KatluxShowcase' instead of the actual clone directory name ('clean-clone').

---

## 5. Notes

Updated CONTRIBUTING.md and README.md to use `npm run build:packages` before running tests on a clean clone, and fixed hardcoded folder name assertion in packages/katlux-mcp-helper/tests/inspectProject.spec.ts to use `basename(process.cwd())` (23/23 passed). Reminder: replace placeholder @katlux-ui/maintainers in .github/CODEOWNERS with active GitHub handle(s)/team before going public.

---

## 6. Acceptance Criteria

- [x] Root README, LICENSE, SECURITY, CONTRIBUTING, CODE_OF_CONDUCT and CHANGELOG reviewed and corrected, with all links valid
- [x] All nine package READMEs and LICENSE files reviewed and consistent
- [x] Issue templates, PR template, support info and CODEOWNERS added
- [x] CONTRIBUTING setup steps verified on a clean clone
