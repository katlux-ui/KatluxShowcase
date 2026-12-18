# [TASK-242] Forward min/max bounds in KDatePicker and guard typed/preset dates against disabled bounds

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.6.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`packages/katlux-toolkit/src/runtime/components/KDatePicker/**`)
- **Type**: `Feature`
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T14:42:39.504Z
- **Updated**: 2026-12-18
- **Closed At**: 2026-12-18T01:21:47.690Z

---

## 1. Objective

`KCalendar` and `KCalendarMonth` now implement `min`/`max` date bounds and enforce disabled-day guards for mouse, keyboard, and programmatic `selectDay()` calls. However, `KDatePicker` does not expose or forward `min`/`max` props to `<KCalendar>` (`KDatePicker.logic.ts:27-94`, `KDatePicker.global.vue:43-66`, `presets/default/components/KDatePicker/KDatePicker.vue:26-35`), nor does it guard typed input (`maskedModel` watcher) or `applyQuickPreset` against `min`/`max` bounds or disabled `definedDays`. As a result, users can still type or apply quick presets for disabled or out-of-range dates in `KDatePicker`.

---

## 2. Scope & Requirements

- packages/katlux-toolkit/types.ts — add optional `min?: Date | string | null` and `max?: Date | string | null` to `KDatePickerProps`
- packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.logic.ts — declare `min`/`max` props and validate typed single/range input, `dateSelected`, and `applyQuickPreset` against `min`/`max` and disabled `definedDays`
- packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.global.vue — forward `min` and `max` in `templateProps`
- packages/katlux-toolkit/src/runtime/presets/default/components/KDatePicker/KDatePicker.vue — accept and pass `:min` and `:max` to `<KCalendar>`
- packages/katlux-toolkit/tests/components/KDatePicker/ — add unit tests for `min`/`max` forwarding and disabled/out-of-bounds input guards

---

## 3. Acceptance Criteria

- [x] `KDatePicker` accepts `min` and `max` props (`Date | string | null`) in its props/types and forwards them to `<KCalendar>` in the default preset
- [x] Typing a date (single or range) or invoking `applyQuickPreset` / `dateSelected` rejects dates outside `[min, max]` or marked `dayStyle.isDisabled` in `definedDays`
- [x] Unit tests verify `KDatePicker` forwards `min`/`max` to `KCalendar` and blocks out-of-bounds or disabled dates via both typing and programmatic/preset selection
- [x] Affected showcase docs (`apps/showcase/pages/components/datepicker.vue`), MCP manifests (`npm --workspace=@katlux/mcp-helper run build:manifests`), and `.agents/skills/katlux-components/**` are updated; `npm run ai:test` and `npm run ai:check` pass
