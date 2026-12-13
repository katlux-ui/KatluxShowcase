# [TASK-252-02] Open-source readiness: secret, history and privacy scans and public-content decisions

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Component / Package**: Repository history and tracked files
- **Type**: `Release`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:10.750Z

---

## 1. Objective

The repository has a long git history, several remotes and internal working files. Before publishing, history and tracked files must be scanned for secrets and personal data, and decisions made on which internal content is public.

---

## 2. Scope & Requirements

- Run gitleaks and/or trufflehog over all branches and tags; rotate any credential found, including demo passphrases and tokens.
- Review `.gitignore` coverage and confirm no generated, personal or local-tool files are tracked.
- Scan tracked files for personal data: emails, local absolute paths, internal hostnames, private URLs.
- Decide history strategy (publish full history vs fresh squashed history) and clean up extra git remotes and legacy repository references.
- Decide visibility of the roadmap and agent files (`todo/`, `plan.md`, `AGENTS.md`, `.agents/`): public, private or sanitized; remove internal-only content from what stays public.
- Confirm the hardcoded-secrets test passes and covers showcase server code.

---

## 3. Acceptance Criteria

- [ ] Full-history secret scan finished with zero unresolved findings; exposed credentials rotated
- [ ] No personal data or machine-specific absolute paths in tracked files
- [ ] History strategy decided and applied; extra remotes and legacy references removed
- [ ] Visibility decision for roadmap and agent files recorded and applied
- [ ] Hardcoded-secrets test passes and covers showcase server code
