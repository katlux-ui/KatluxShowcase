# [TASK-321] Publish new version: npm package and showcase application

- **Status**: `[~] IN PROGRESS`
- **Priority**: `P1 (High)`
- **Component / Package**: `packages/*` & `apps/showcase`
- **Type**: `Release`
- **Assignee**: Unassigned
- **Created At**: 2027-01-01T21:59:18.631Z
- **Updated**: 2027-01-01

---

## 1. Objective

A new version needs to be released by publishing the updated npm package(s), merging the release changes, and publishing the showcase application.

---

## 2. Scope & Requirements

- Bump version(s) and prepare release notes/changelog as needed.
- Run verification checks and tests before publishing.
- Publish the new npm package version(s).
- Merge release branch into main and publish the showcase application.

---

## 3. Notes

Manual step-by-step release sequence: merge to dev -> bump/verify/npm publish -> standalone Vue.js test (in separate window) -> merge all the way to master -> deploy showcase -> post GitHub Discussions announcement.

---

## 4. Acceptance Criteria

- [ ] Package version(s) are bumped and build/verification checks pass (`npm run ai:check`, `npm run ai:test`).
- [ ] New npm package version(s) are published to the registry.
- [ ] Release changes are merged into the main branch.
- [ ] Showcase application is built and published with the new version.
- [ ] New version announcement is posted on the GitHub Discussions page.
- [ ] Standalone Vue.js test passes after npm publish (verified manually before merging to master, deploying showcase, and announcing).
