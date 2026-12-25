# [TASK-298] Investigate and reduce oversized client chunks in showcase build

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/showcase` (`apps/showcase/**`)
- **Type**: `Performance`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-23T15:29:58.202Z

---

## 1. Objective

`npm run ai:build:showcase` emits Vite's chunk size advisory (`- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.`), indicating at least one minified client chunk exceeds the default 500 kB limit.

---

## 2. Scope & Requirements

- apps/showcase/nuxt.config.ts
- affected showcase components/pages importing large libraries eagerly

---

## 3. Acceptance Criteria

- [ ] Run bundle analysis (npm run analyze) to identify client chunks exceeding Vite's 500 kB minified warning threshold
- [ ] Split oversized dependencies or showcase pages using lazy imports and/or manualChunks without raising chunkSizeWarningLimit solely to silence the warning
- [ ] Verify npm run ai:build:showcase passes with reduced chunk sizes and no chunk size warning (or document remaining justified chunk sizes)
