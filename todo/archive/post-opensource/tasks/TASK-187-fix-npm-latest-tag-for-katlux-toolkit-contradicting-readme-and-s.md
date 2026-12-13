# [TASK-187] Fix npm latest tag for @katlux/toolkit contradicting README and SECURITY.md

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:58:02.017Z
- **Updated**: 2026-12-02
- **Closed At**: 2026-12-02T10:58:47.094Z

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

## 3. Notes

Updated `README.md`, `SECURITY.md`, `packages/katlux-toolkit/README.md`, CLI help/usage strings (`cli.mjs`, `ai-init.mjs`, `create-preset.mjs`), showcase documentation pages (`apps/showcase/pages/index.vue`, `home/install.vue`, `mcp/setup.vue`, `mcp/core.vue`, `presetting/starting/creating.vue`), and AI skill files (`.agents/skills/KATLUX_INDEX.md`, `katlux-config/SKILL.md`, `katlux-mcp/SKILL.md`, `katlux-presets/SKILL.md`, `katlux-presets/creating-a-preset.md`) to consistently specify `@alpha` and document that unversioned commands resolve to the unsupported legacy `latest` snapshot (`0.1.0-beta.0`). Kept TASK-187 in `[~] IN PROGRESS` because updating the live npm `latest` dist-tag requires maintainer registry access and 2FA OTP locally (`npm run release:tags -- --package @katlux/toolkit --tag latest --version 0.1.1-alpha.148 --force-latest`).

---

## 4. Notes

User confirmed running the npm dist-tag update locally (`npm run release:tags -- --package @katlux/toolkit --tag latest --version 0.1.1-alpha.148 --force-latest`). Documentation (`README.md`, `SECURITY.md`, package docs, CLI help, showcase pages, and AI skills) updated and verified with `npm run ai:check` (0 errors) and `npm run ai:test` (484 files / 3439 tests passed).

---

## 5. Acceptance Criteria

- [x] npm latest tag for @katlux/toolkit points to a supported version containing the katlux-ai-init binary/script
- [x] npx @katlux/toolkit katlux-ai-init --all and npm i @katlux/toolkit match README.md and SECURITY.md
