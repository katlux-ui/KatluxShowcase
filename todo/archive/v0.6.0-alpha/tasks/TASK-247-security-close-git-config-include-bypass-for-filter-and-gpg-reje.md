# [TASK-247] Security: Close git config [include] bypass for filter.* and gpg.* rejection in runGit

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/introspection/git/runGit.ts`)
- **Type**: `Security`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:53:15.503Z
- **Updated**: 2026-12-18
- **Closed At**: 2026-12-18T14:01:02.352Z

---

## 1. Objective

In `packages/katlux-mcp-core/src/introspection/git/runGit.ts:277-296`, local git config validation executes `git config --local --list --name-only` without `--includes` and only checks for `filter.*` and `gpg.*`. Because Git defaults to `--no-includes` when `--local` is specified, a repository `.git/config` using `[include]` or `[includeIf]` to load a secondary config defining `filter.*.clean` or `gpg.*` bypasses the rejection check while still being honored by subsequent `git diff` commands.

---

## 2. Scope & Requirements

- Pass `--includes` to the local config check in `packages/katlux-mcp-core/src/introspection/git/runGit.ts` and reject `include.*` / `includeif.*` keys alongside `filter.*` and `gpg.*`.
- Add unit test coverage in `packages/katlux-mcp-core/tests/runGit.spec.ts` verifying `[include]`-based `filter.*` / `gpg.*` bypass attempts are rejected.

---

## 3. Acceptance Criteria

- [x] runGit.ts inspects local git config with --includes and rejects repositories configuring include.* or includeIf.* directives in addition to filter.* and gpg.*.
- [x] Unit tests in packages/katlux-mcp-core/tests/runGit.spec.ts verify that a repo hiding filter.*.clean or gpg.* behind [include] / [includeIf] in .git/config is rejected before running git commands.
