# [TASK-252-07] Open-source launch: verify public links, publish release, and post announcements

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `opensource-announcements`
- **Component / Package**: Release pipeline and showcase site
- **Type**: `Release`
- **Related Tasks**: TASK-252-06
- **Assignee**: Unassigned
- **Created At**: 2026-12-23T21:55:56.046Z

---

## 1. Objective

Final public-launch and announcement items moved from TASK-252-06. Clean-clone verification, release dry-run, E2E/BDD suites, pre-launch copy/doc updates, CODEOWNERS update, and ai:check pass are complete; flipping repos public, redeploying katlux.dev, publishing with npm 2FA OTP, tagging/posting the GitHub Release, and recording final sign-off remain.

---

## 2. Scope & Requirements

- Flip `katlux-ui/KatluxShowcase` and `katlux-ui/TaskRecorder` to Public on GitHub and enable GitHub Discussions.
- Redeploy `https://katlux.dev` and confirm all public GitHub/community links return HTTP 200 unauthenticated.
- Run `npm run release` with npm 2FA OTP (and `npm run release:tags -- --tag=latest --force-latest` if syncing `latest`), then commit the release edits.
- Create and push the alpha release git tag, publish the GitHub Release, and post the approved Alpha Launch Announcement and Alpha Status & Known Limitations note.
- Record final owner sign-off and close the parent open-source readiness umbrella once all `pre-opensource` tasks are done.

---

## 3. Notes

Split from TASK-252-06. Pre-work already verified: live katlux.dev (8 routes) and taskrecorder.katlux.dev passed Playwright checks with 0 console errors, 0 hydration warnings, and 0 failed requests; CODEOWNERS updated to @toprakcagatay; (We will open source it soon) removed from 4 showcase pages; SECURITY.md, README.md, and CHANGELOG.md updated; scripts/ai-build.mjs ESLint error fixed; ai:check passed (0 errors); publish.mjs --dry-run --all --yes passed (9 packages simulated); announcement and known-limitations drafts approved.

---

## 4. Acceptance Criteria

- [ ] Showcase site redeployed and public GitHub/community links verified (KatluxShowcase, TaskRecorder, Discussions, Issue templates, SECURITY.md, CI badge all return HTTP 200)
- [ ] Owner sign-off recorded; npm release published, git tag/GitHub Release created, and approved announcement + known-limitations note posted
