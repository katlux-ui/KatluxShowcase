# [TASK-272] Replace hardcoded 90% token-efficiency percentages with general token savings wording in docs

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/showcase` (`apps/showcase/pages/**`)
- **Type**: `Documentation`
- **Assignee**: Unassigned
- **Created At**: 2026-12-16T20:40:04.439Z
- **Updated**: 2026-12-17
- **Closed At**: 2026-12-17T21:13:27.755Z

---

## 1. Objective

Public documentation and skill index files currently contain hardcoded percentage token-efficiency claims ("saving 90%+ tokens per query" in apps/showcase/pages/home/install.vue:133 and "saving up to ~93% context tokens" in .agents/skills/KATLUX_INDEX.md:9). These should state general token savings without hardcoded percentage claims.

---

## 2. Scope & Requirements

- Replace hardcoded 90%+ and ~93% token-efficiency claims in apps/showcase/pages/home/install.vue and .agents/skills/KATLUX_INDEX.md with general token savings phrasing
- Verify remaining showcase pages, skill files, and package READMEs contain no hardcoded 90% token-efficiency claims

---

## 3. Acceptance Criteria

- [x] apps/showcase/pages/home/install.vue replaces "saving 90%+ tokens per query" with general token savings wording without hardcoded percentages.
- [x] .agents/skills/KATLUX_INDEX.md replaces "saving up to ~93% context tokens" with general context token savings wording.
- [x] Remaining showcase pages, READMEs, and skill files are verified free of hardcoded 90%/93% token-efficiency claims, and showcase page tests pass cleanly.
