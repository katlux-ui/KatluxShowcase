# [TASK-252-06] Open-source readiness: clean-clone verification, release dry-run and launch sign-off

- **Status**: `[~] IN PROGRESS`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: Release pipeline and showcase site
- **Type**: `Release`
- **Related Tasks**: TASK-248
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:11.587Z
- **Updated**: 2026-12-22

---

## 1. Objective

The final gate: prove the repository builds and passes checks from a clean clone, the release pipeline works, the public site is correct, and the owner has signed off.

---

## 2. Scope & Requirements

- Fresh `git clone`, `npm ci`, `npm run build`, `npm run ai:check`, `npm run ai:test` pass with no local machine state.
- Run `npm run release:dry`; confirm coverage thresholds in preflight (TASK-248), changelog automation and tag sync.
- Run E2E/BDD suites and review skipped or failing tests.
- Verify the public showcase deploys and renders correctly (SSR hydration, demo pages) and community links point to live resources.
- Prepare launch: owner sign-off, announcement draft, 'alpha status and known limitations' note, tagged alpha release matching the public repository state.

---

## 3. Notes

- Verified clean clone (`dev` at `bf56c2e0`): `npm ci`, `npm run build`, `npm run ai:check` (0 errors, 13 targets), `npm run ai:test` (522 files, 3,824 tests), `npm run release:dry -- --all --yes --update-changelog`, and `npm run release:tags -- --dry-run --tag alpha --yes`.
- Fixed 6 test/demo issues uncovered during `test:coverage` and `ai:test:bdd`, then re-verified `npm run ai:check`, `npm run lint`, `npm run test:coverage` (86.39% stmts / 78.85% branches / 88.58% funcs / 88.73% lines; all per-package thresholds met), `npm run ai:test:e2e` (28/28 passed), `node scripts/audit-bdd-steps.mjs`, `npm run ai:test:bdd` (89/89 passed, 0 skipped), and `npm run release:dry -- --all --yes --update-changelog`.
- Remaining owner/external actions: commit the verification fixes on `dev`, finish `TASK-252-03` (npm `latest` dist-tags & GitHub repo settings), replace `@katlux-ui/maintainers` in `.github/CODEOWNERS` and remove `(We will open source it soon)` notes on showcase pages, verify live `https://katlux.dev` / `https://taskrecorder.katlux.dev/` / GitHub Discussions after making the repo public, run live `npm run release -- --update-changelog` with tag, and record owner sign-off.

---

## 4. Acceptance Criteria

- [x] Clean-clone install, build, ai:check and ai:test pass
- [x] Release dry-run passes with coverage thresholds enforced
- [x] E2E and BDD suites pass; skipped tests reviewed
- [ ] Showcase site and community links verified
- [ ] Owner sign-off recorded; announcement draft and known-limitations note ready
