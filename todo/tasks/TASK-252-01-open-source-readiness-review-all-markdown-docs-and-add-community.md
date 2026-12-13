# [TASK-252-01] Open-source readiness: review all markdown docs and add community files

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Component / Package**: Root markdown and community files
- **Type**: `Documentation`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:10.549Z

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

## 3. Acceptance Criteria

- [ ] Root README, LICENSE, SECURITY, CONTRIBUTING, CODE_OF_CONDUCT and CHANGELOG reviewed and corrected, with all links valid
- [ ] All nine package READMEs and LICENSE files reviewed and consistent
- [ ] Issue templates, PR template, support info and CODEOWNERS added
- [ ] CONTRIBUTING setup steps verified on a clean clone
