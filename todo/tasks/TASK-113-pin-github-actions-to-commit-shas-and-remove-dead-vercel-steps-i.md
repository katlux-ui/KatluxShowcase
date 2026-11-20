# [TASK-113] Pin GitHub Actions to commit SHAs and remove dead Vercel steps in ci.yml

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: .github/workflows/ci.yml
- **Type**: `CI`
- **Assignee**: Unassigned
- **Created At**: 2026-11-20T18:34:46.396Z
- **Updated**: 2026-11-20
- **Closed At**: 2026-11-20T18:52:22.979Z

---

## 1. Objective

Split from DEBT-052: `actions/checkout@v4` and `actions/setup-node@v4` in `.github/workflows/ci.yml` (lines 22, 25) are pinned to mutable major version tags rather than immutable commit SHAs, and lines 57–78 still retain commented-out manual Vercel deployment steps.

---

## 2. Scope & Requirements

- Pin `actions/checkout` and `actions/setup-node` to full 40-char commit SHAs in `.github/workflows/ci.yml`.
- Remove commented-out Vercel CLI deployment steps from `.github/workflows/ci.yml`.

---

## 3. Acceptance Criteria

- [x] Pin all GitHub Actions in `.github/workflows/ci.yml` (`actions/checkout`, `actions/setup-node`) to immutable full 40-character commit SHAs with trailing version comments.
- [x] Remove the dead commented-out Vercel deployment steps (lines 57–78) from `.github/workflows/ci.yml`.
