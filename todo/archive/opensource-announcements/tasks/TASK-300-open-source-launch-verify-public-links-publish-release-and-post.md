# [TASK-300] Open-source launch: verify public links, publish release, and post announcements

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `opensource-announcements`
- **Component / Package**: Release pipeline and showcase site
- **Type**: `Release`
- **Related Tasks**: TASK-252-06
- **Assignee**: Unassigned
- **Created At**: 2026-12-23T22:05:27.824Z
- **Updated**: 2026-12-30
- **Closed At**: 2026-12-30T18:06:32.219Z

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

All open-source launch items verified and completed on 2026-12-30:
- Public links verified HTTP 200: https://katlux.dev, https://github.com/katlux-ui/KatluxShowcase, https://github.com/katlux-ui/TaskRecorder (public), Discussions, /issues/new/choose, SECURITY.md (on master), and CI badge.
- npm packages published (@alpha): @katlux/toolkit@0.1.1-alpha.153, @katlux/providers@0.1.1-alpha.140, @katlux/preset-modern@0.1.1-alpha.127, @katlux/preset-dark@0.1.1-alpha.58, @katlux/block-charts@0.1.1-alpha.127, @katlux/block-ecommerce@0.1.1-alpha.127, @katlux/mcp-core/helper/workflow@0.1.0-alpha.32 (2026-12-26).
- Annotated git tag v0.1.1-alpha.153 created and pushed on origin/master (94ab2fae).
- GitHub Release published: https://github.com/katlux-ui/KatluxShowcase/releases/tag/v0.1.1-alpha.153 (pre-release, draft: false).
- Announcements posted in GitHub Discussions: #276 ("Katlux is now Open Source (Public Alpha)") and #277 ("Alpha Status & Known Limitations").
- No pre-opensource active tasks remaining; owner sign-off recorded.

---

## 4. Acceptance Criteria

- [x] Showcase site redeployed and public GitHub/community links verified (KatluxShowcase, TaskRecorder, Discussions, Issue templates, SECURITY.md, CI badge all return HTTP 200)
- [x] Owner sign-off recorded; npm release published, git tag/GitHub Release created, and approved announcement + known-limitations note posted
