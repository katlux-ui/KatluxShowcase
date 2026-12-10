# [TASK-193-16] Eliminate no-explicit-any in @katlux/providers CacheProvider and RequestProvider

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/providers
- **Type**: `Refactor`
- **Related Tasks**: TASK-193-12
- **Assignee**: Unassigned
- **Created At**: 2026-12-10T00:47:12.942Z

---

## 1. Objective

Resolve the 229 @typescript-eslint/no-explicit-any warnings across 14 runtime files in @katlux/providers CacheProvider (8 files, 82 warnings) and RequestProvider (6 files, 147 warnings) without breaking cache or request queue generic contracts.

---

## 2. Scope & Requirements

packages/katlux-providers/services/CacheProvider/** (8 files), packages/katlux-providers/services/RequestProvider/** (6 files), and eslint.config.mjs override promotion

---

## 3. Acceptance Criteria

- [ ] Replace unintended explicit any usages in packages/katlux-providers/services/CacheProvider/** (8 files, 82 warnings)
- [ ] Replace unintended explicit any usages in packages/katlux-providers/services/RequestProvider/** (6 files, 147 warnings)
- [ ] Update eslint.config.mjs to enforce @typescript-eslint/no-explicit-any as error on these cleaned subdirectories
- [ ] Verify npm run ai:check and npm run ai:test pass cleanly
