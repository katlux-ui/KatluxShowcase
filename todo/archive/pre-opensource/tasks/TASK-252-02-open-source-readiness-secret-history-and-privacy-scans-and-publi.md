# [TASK-252-02] Open-source readiness: secret, history and privacy scans and public-content decisions

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: Repository history and tracked files
- **Type**: `Release`
- **Parent Task**: `TASK-252`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:10.750Z
- **Updated**: 2026-12-22
- **Closed At**: 2026-12-19T21:25:48.029Z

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

## 3. Notes

Full-history secret scan ran across all branches/tags (951,874 diff lines, 1,437 commits): 0 real credentials or private keys found; all 37 unique matches were synthetic unit-test fixtures, showcase demo placeholders (combobox.vue updated to demo_*_placeholder_*), or legacy demo passphrases (removed from demoCrypto.ts and replaced with env vars + ephemeral fallback). Tracked-file privacy scan across 2,064 files found 0 real personal emails and 2 machine-specific file:// links in .agents/skills/katlux-providers/providers/encryption-searchable.md (replaced with repo-relative paths). Remotes archive and nuitoolkit removed; full history kept; todo/, plan.md, AGENTS.md, and .agents/ kept public. tests/security/no-hardcoded-secrets.test.ts expanded to cover apps/showcase/server (3/3 passing).

---

## 4. Acceptance Criteria

- [x] Full-history secret scan finished with zero unresolved findings; exposed credentials rotated
- [x] No personal data or machine-specific absolute paths in tracked files
- [x] History strategy decided and applied; extra remotes and legacy references removed
- [x] Visibility decision for roadmap and agent files recorded and applied
- [x] Hardcoded-secrets test passes and covers showcase server code
