# [TASK-188] Update outdated CHANGELOG.md, SECURITY.md, and CONTRIBUTING.md documentation

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:02.861Z
- **Updated**: 2026-12-02
- **Closed At**: 2026-12-02T11:14:04.206Z

---

## 1. Objective

Release and project documentation is out of sync with HEAD:
- `CHANGELOG.md:34, 42-43` states `KProductList` `@page-change` event and provider state `selectedRows`/`selectAll` were removed, but both are back in code.
- `CHANGELOG.md` is missing entries for splitting MCP into three packages, changing PBKDF2 default iterations to 600,000, and the `alpha.147`/`alpha.148` releases.
- `SECURITY.md:20` lists a private repository as the "preferred" reporting channel, which returns 404 for external users.
- `CONTRIBUTING.md:64` states Node >= 18, whereas the installed Nuxt version requires at least Node 20.19.

---

## 2. Scope & Requirements

CHANGELOG.md, SECURITY.md, CONTRIBUTING.md

---

## 3. Acceptance Criteria

- [x] CHANGELOG.md accurately reflects KProductList @page-change, selectedRows/selectAll, MCP 3-package split, PBKDF2 600,000 default, and alpha.147/148 releases
- [x] SECURITY.md preferred reporting channel does not point to a 404 private repo for external users
- [x] CONTRIBUTING.md Node version requirement matches installed Nuxt (>= 20.19)
