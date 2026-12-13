# [TASK-252-03] Open-source readiness: dependency, licence, npm and GitHub supply-chain checks

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Component / Package**: npm packages and GitHub repository settings
- **Type**: `Release`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:10.960Z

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

## 3. Acceptance Criteria

- [ ] `npm audit` shows no unaddressed high/critical findings
- [ ] Dependency and asset licence audit completed and recorded
- [ ] `npm pack --dry-run` verified for all nine packages with complete metadata
- [ ] npm dist-tags correct and legacy MCP package deprecated
- [ ] GitHub repository settings checklist completed
