# [BUG-134] Fix box-drawing line filtering in ai-build.mjs warning extractor

- **Status**: `[x] CLOSED`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `scripts/ai-build.mjs`
- **Type**: `Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Created At**: 2026-12-23T15:29:57.356Z
- **Updated**: 2026-12-30
- **Closed At**: 2026-12-30T11:32:00.266Z

---

## 1. Objective

In `scripts/ai-build.mjs`, `NOISE_RE` checks `[└├│]\\s`, which does not match unbuild asset tree lines such as `└─ dist/runtime/presets/default/assets/svg/warning.svg (566 B)` because there is no whitespace between `└` and `─`. The filename triggers `WARNING_RE` and inflates the reported warning count by 1.

---

## 2. Scope & Requirements

- scripts/ai-build.mjs

---

## 3. Notes

Updated NOISE_RE in scripts/ai-build.mjs from [└├│]\s to [└├│][\s─] so unbuild tree lines (including └─) are filtered before warning extraction. Verified with npm run ai:build:packages (0 errors, 17 warnings; dist/runtime/presets/default/assets/svg/warning.svg excluded; Rollup, WARN, and 14 cross-check warnings preserved), targeted regex checks (8/8 passed), and npm run ai:check (0 errors across 13 targets).

---

## 4. Acceptance Criteria

- [x] Update NOISE_RE in scripts/ai-build.mjs so unbuild tree lines starting with └, ├, or │ (including └─) are excluded from warning extraction
- [x] Verify dist/runtime/presets/default/assets/svg/warning.svg is no longer counted as a warning during npm run ai:build:packages
- [x] Verify real warnings (e.g. Rollup, cross-check, Nuxt WARN) are still reported
