# [TASK-176] Security: Bind git to pinned root .git and reject filter.*/gpg.* configs

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/introspection/git/runGit.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:55:59.941Z
- **Updated**: 2026-11-26

---

## 1. Objective

Git executes commands defined in repository configuration (e.g., `filter.x.clean` with `*.ts filter=x`), and the assistant can choose which repository to use via `cwd` (such as a nested `.git` directory). In evaluation, `katlux_inspect_project {scope:"diff"}` executed the filter command even though the tool is marked read-only (while `core.fsmonitor` and `diff.external` are already disabled).

Reference: `introspection/git/runGit.ts:17-25, 155-168`

---

## 2. Scope & Requirements

- Bind git execution to the pinned workspace root's own `.git` directory.
- Reject repositories whose git configuration contains `filter.*` or `gpg.*` entries.
- Add tests verifying that nested `.git` directories and `filter.*`/`gpg.*` configs are rejected.

---

## 3. Acceptance Criteria

- [ ] Git execution is bound to the pinned workspace root's own `.git` directory; `cwd` cannot select a nested or external `.git` directory.
- [ ] Repositories with `filter.*` or `gpg.*` in git config are rejected before running git commands.
- [ ] `katlux_inspect_project {scope:"diff"}` no longer executes `filter.x.clean` or similar config-driven commands.
- [ ] Unit tests cover nested `.git` rejection and `filter.*`/`gpg.*` config rejection.
