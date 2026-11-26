# [TASK-187] Fix npm latest tag for @katlux/toolkit contradicting README and SECURITY.md

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:02.017Z
- **Updated**: 2026-11-26

---

## 1. Objective

The `latest` tag on npm for `@katlux/toolkit` contradicts `README.md:18, 96` and `SECURITY.md:5-10`:
- `npx @katlux/toolkit katlux-ai-init --all` resolves to `latest = 0.1.0-beta.0`, which does not include the script/binary and fails.
- Plain `npm i @katlux/toolkit` installs `0.1.0-beta.0`, which `SECURITY.md` marks as unsupported.

While a guard was added to prevent accidentally moving the tag to alpha, the `latest` tag itself still points to `0.1.0-beta.0`. Update the `latest` tag or documentation so they are consistent and working.

---

## 2. Scope & Requirements

npm @katlux/toolkit latest tag, README.md, SECURITY.md

---

## 3. Acceptance Criteria

- [ ] npm latest tag for @katlux/toolkit points to a supported version containing the katlux-ai-init binary/script
- [ ] npx @katlux/toolkit katlux-ai-init --all and npm i @katlux/toolkit match README.md and SECURITY.md
