# BUG-073: Toolkit Date & Calendar: Unanchored Regex Day-Shift in Positive Timezones, UTC Midnight Negative Timezone Calendar Skew, and Form Date DeepClone Erasure

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Critical Date Integrity & Form Data Loss) |
| **Package** | `@katlux/toolkit` |
| **Subsystem** | Date Components & Form Composable (`KDatePicker`, `KCalendar`, `KCalendarMonth`, `useKatluxForm`) |
| **Affected Files** | `packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.logic.ts`<br>`packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.global.vue`<br>`packages/katlux-toolkit/src/runtime/components/KCalendar/KCalendar.logic.ts`<br>`packages/katlux-toolkit/src/runtime/components/KCalendar/KCalendarMonth.logic.ts`<br>`packages/katlux-toolkit/src/runtime/composables/useKatluxForm.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

Audit of date parsing, calendar rendering, and form utilities identified multiple severe timezone errors, range-clearing bugs, and silent date deletion:

1. **Unanchored Regex in `parseDateValue` Causes 1-Day Date Shift in Positive Timezones (`KDatePicker.logic.ts:130-134`)**:
   - In `KDatePicker.logic.ts`:
     ```typescript
     const isoMatch = val.match(/^(\d{4})-(\d{2})-(\d{2})/)
     if (isoMatch) {
         const d = new Date(parseInt(isoMatch[1], 10), parseInt(isoMatch[2], 10) - 1, parseInt(isoMatch[3], 10))
         return isNaN(d.getTime()) ? null : d
     }
     ```
   - Notice the regex lacks the end-of-string anchor `$`.
   - When a full ISO timestamp is passed (e.g. `2026-03-08T21:00:00.000Z`, which in Europe/Istanbul UTC+3 is 9 March at 00:00:00):
     - The unanchored regex matches `2026-03-08`.
     - It creates a local `Date(2026, 2, 8)` representing 8 March!
     - The selected date shifts backwards by 1 full day from 9 March to 8 March!
2. **UTC Midnight Parsing Skews Calendar in Negative Timezones (`KCalendar.logic.ts:73`, `KCalendarMonth.logic.ts:142-163`)**:
   - In `KCalendar.logic.ts:73` and `KCalendarMonth.logic.ts:143, 162`:
     ```typescript
     const date: Date = typeof target === 'string' ? new Date(target as string) : target as Date
     ```
   - In ECMAScript, date-only strings like `"2026-03-01"` are parsed as UTC midnight (`2026-03-01T00:00:00.000Z`).
   - In negative timezones (e.g. UTC-5 New York, UTC-8 California), UTC midnight falls on the evening of the previous day (February 28 at 7:00 PM).
   - As a result, the text input displays "2026-03-01", but the calendar popup opens to February and highlights February 28!
3. **Typing to Clear Date Range Never Emits `update:modelValue` (`KDatePicker.global.vue:77-94`)**:
   - In `KDatePicker.global.vue`:
     ```typescript
     watch(_date, (newDate) => {
         if (Array.isArray(newDate)) {
             if (newDate.length === 2 && newDate[0] && newDate[1]) {
                 // only emits here!
             }
         } else { ... }
     ```
   - If the user clears the range input by typing (or if it becomes `[]`, `null`, or `[null, null]`), `Array.isArray(newDate)` is true, but `newDate.length === 2 && newDate[0] && newDate[1]` is false!
   - No emit is dispatched. The input field displays empty text, but `v-model` and the parent form retain the old range date values!
4. **`useKatluxForm` `deepClone` Erases `Date` Instances to `{}` (`useKatluxForm.ts:141-149`)**:
   - In `useKatluxForm.ts`:
     ```typescript
     function deepClone<T>(val: T): T {
         if (val === null || typeof val !== 'object') return val
         if (Array.isArray(val)) return val.map(deepClone) as unknown as T
         const copy: Record<string, unknown> = {}
         for (const key of Object.keys(val as Record<string, unknown>)) {
             copy[key] = deepClone((val as Record<string, unknown>)[key])
         }
         return copy as T
     }
     ```
   - A `Date` instance has `typeof val === 'object'`.
   - `Object.keys(new Date())` is `[]` (empty array).
   - Thus, any `Date` instance is cloned into an empty plain object `{}`!
   - `initialValues: { period: [new Date(), new Date()] }` reaches the date picker as `[{}, {}]`, corrupting initial form values.

---

## 2. Root Cause Analysis

### 2.1. Regex Matching on Timestamp Prefix
`val.match(/^(\d{4})-(\d{2})-(\d{2})/)` intended to match pure date strings like `YYYY-MM-DD`, but without `$`, it greedily matches full ISO UTC timestamps and truncates the time and timezone components.

### 2.2. Native `new Date('YYYY-MM-DD')` UTC Parsing
Browsers parse `YYYY-MM-DD` as UTC midnight. Safe date-only parsing requires explicitly extracting year, month, and day components and creating the Date in local time.

### 2.3. Guard Condition in Range Watcher
Clearing a range results in empty or null arrays, which fail `newDate.length === 2 && newDate[0] && newDate[1]`.

### 2.4. Missing `instanceof Date` in `deepClone`
`deepClone` treated all non-array objects as plain dictionaries.

---

## 3. Implementation Requirements

1. **Anchor Regex in `parseDateValue` (`KDatePicker.logic.ts`)**:
   - Update regex to `/^(\d{4})-(\d{2})-(\d{2})$/` so it only intercepts pure date strings.
   - For full ISO timestamps, let `new Date(val)` parse the timestamp with its full time and timezone information.
2. **Timezone-Safe Date Parsing in `KCalendar` & `KCalendarMonth`**:
   - Use `parseDateValue` or split `YYYY-MM-DD` into year, month, day components rather than calling raw `new Date(string)`.
3. **Emit Updates on Range Clear (`KDatePicker.global.vue`)**:
   - Handle empty/null range arrays in the `watch(_date)` handler and emit `update:modelValue` and `update:day` with `null` or `[]` when cleared.
4. **Support `Date` in `deepClone` (`useKatluxForm.ts`)**:
   - Add `if (val instanceof Date) return new Date(val.getTime()) as unknown as T`.

---

## 4. Verification & Testing Criteria

- [x] Timezone test: In Europe/Istanbul (UTC+3), pass `"2026-03-08T21:00:00.000Z"` to `parseDateValue`. Verify it resolves to 9 March, not 8 March.
- [x] Negative timezone test: Parse `"2026-03-01"` in UTC-8. Verify calendar displays March 1.
- [x] Form test: Create a form with `initialValues: { date: new Date() }`. Verify `form.values.date` is an `instanceof Date` and not `{}`.
- [x] Range clear test: Clear a range date picker. Verify `update:modelValue` emits `null` or `[]`.
- [ ] Run full test suite: `npm run ai:test` (verified `@katlux/toolkit` suite 58/58 files & 334/334 tests passing, plus targeted `useKatluxForm.integration.test.ts` & `component-worst-cases.test.ts`; full `npm run ai:test` has 1 unrelated pre-existing failure in `tests/toolkit/KDatatable.virtual.test.ts` tracked under `BUG-074`).

