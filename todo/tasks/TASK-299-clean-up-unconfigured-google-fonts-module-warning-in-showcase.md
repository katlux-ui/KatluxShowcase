# [TASK-299] Clean up unconfigured google-fonts module warning in showcase

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/showcase` (`apps/showcase/nuxt.config.ts`, `apps/showcase/package.json`)
- **Type**: `Chore`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-23T15:30:01.929Z

---

## 1. Objective

`apps/showcase/nuxt.config.ts` registers both the Nuxt Fonts module and the Nuxt Google Fonts module in `modules`, without configuring `googleFonts.families`. Every showcase build emits `[nuxt:google-fonts] WARN No provided fonts.`

---

## 2. Scope & Requirements

- apps/showcase/nuxt.config.ts
- apps/showcase/package.json

---

## 3. Acceptance Criteria

- [ ] Confirm whether the Nuxt Google Fonts module is still needed alongside the built-in Nuxt Fonts module in apps/showcase/nuxt.config.ts
- [ ] Either remove the unused module from nuxt.config.ts and apps/showcase/package.json (updating lockfile) or add an explicit googleFonts.families configuration
- [ ] Verify npm run ai:build:showcase emits no google-fonts warning and fonts render properly in showcase
