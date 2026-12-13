# [TASK-252-06] Open-source readiness: clean-clone verification, release dry-run and launch sign-off

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Component / Package**: Release pipeline and showcase site
- **Type**: `Release`
- **Related Tasks**: TASK-248
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:11.587Z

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

## 3. Acceptance Criteria

- [ ] Clean-clone install, build, ai:check and ai:test pass
- [ ] Release dry-run passes with coverage thresholds enforced
- [ ] E2E and BDD suites pass; skipped tests reviewed
- [ ] Showcase site and community links verified
- [ ] Owner sign-off recorded; announcement draft and known-limitations note ready
