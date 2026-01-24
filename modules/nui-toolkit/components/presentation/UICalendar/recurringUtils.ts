import type { IMarkedDay, IDefinedDay, IRecurringDate, IRecurringRule, TDAY_NAME, TDayOfYear } from './types'
import { DAY_NAMES } from './types'

type TDayWithRecurring = IMarkedDay | IDefinedDay

/**
 * Checks if a given date matches the recurring rules of a RecurringDate.
 */
function isDateMatchingRecurring(date: Date, recurringDate: IRecurringDate): boolean {
  for (const rule of recurringDate.recurringRules) {
    const day = date.getDate()
    const dayOfWeek = DAY_NAMES[date.getDay()]
    const startOfYear = new Date(date.getFullYear(), 0, 0)
    const dayOfYear = Math.floor((date.getTime() - startOfYear.getTime()) / 86400000) + 1
    if (
      (rule.daysOfWeek && rule.daysOfWeek.includes(dayOfWeek)) ||
      (rule.daysOfMonth && rule.daysOfMonth.includes(day)) ||
      matchesDayOfYear(date, rule.daysOfYear)
    ) {
      return true
    }
  }
  return false
}

function isDateMatchingRule(date: Date, rule: IRecurringRule): boolean {
  const day = date.getDate()
  const dayOfWeek = DAY_NAMES[date.getDay()]
  const startOfYear = new Date(date.getFullYear(), 0, 0)
  const dayOfYear = Math.floor((date.getTime() - startOfYear.getTime()) / 86400000) + 1
  return (
    (Array.isArray(rule.daysOfWeek) && rule.daysOfWeek.includes(dayOfWeek)) ||
    (Array.isArray(rule.daysOfMonth) && rule.daysOfMonth.includes(day)) ||
    matchesDayOfYear(date, rule.daysOfYear)
  )
}

// Helper for daysOfYear
function matchesDayOfYear(date: Date, daysOfYear?: TDayOfYear[] | TDayOfYear) {
  if (!daysOfYear) return true;
  const arr = Array.isArray(daysOfYear) ? daysOfYear : [daysOfYear];
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return arr.some(entry => entry.month === m && entry.day === d);
}

// Helper to get the day name for a date, given a week start
function getDayName(date: Date, weekStart: TDAY_NAME = 'Mon'): TDAY_NAME {
  // Default is 'Mon' for Monday-starting calendars
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayIndex = date.getDay(); // 0 (Sun) - 6 (Sat)
  return dayNames[dayIndex] as TDAY_NAME;
}


export function expandRecurringForMonth<T extends IDefinedDay | IMarkedDay>(
  year: number,
  month: number,
  recurringDay: T
): T[] {
  const result: T[] = [];
  const recurringDate = recurringDay.date as IRecurringDate;
  if (!recurringDate || !recurringDate.recurringRules) return [];

  const daysInMonth = new Date(year, month, 0).getDate();

  for (const rule of recurringDate.recurringRules) {
    if (rule.unit === 'month') {
      let matchingDays: Date[] = [];
      for (let d = 1; d <= daysInMonth; d++) {
        const date = new Date(year, month - 1, d);
        const dayOfWeek = getDayName(date); // Now always the correct name
        const dayOfYear = Math.floor((date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / 86400000) + 1;
        if (
          (!rule.daysOfWeek || rule.daysOfWeek.includes(dayOfWeek)) &&
          (!rule.daysOfMonth || rule.daysOfMonth.includes(d)) &&
          matchesDayOfYear(date, rule.daysOfYear)
        ) {
          matchingDays.push(date);
        }
      }
      // Support reverse: true
      let days = matchingDays;
      if (rule.reverse) {
        days = [...matchingDays].reverse();
      }
      const count = rule.unitOccurrenceLimit ?? days.length;
      for (let i = 0; i < count && i < days.length; i++) {
        result.push({ ...recurringDay, date: days[i] });
      }
    } else if (rule.unit === 'week') {
      for (let d = 1; d <= daysInMonth; d++) {
        const date = new Date(year, month - 1, d);
        const dayOfWeek = getDayName(date); // Now always the correct name
        if (rule.daysOfWeek && rule.daysOfWeek.includes(dayOfWeek)) {
          const weekNum = Math.floor((d - 1) / 7);
          // For week, similar logic can be applied if needed
          result.push({ ...recurringDay, date });
        }
      }
    }
    // ... (other units if needed)
  }
  return result;
}

export function expandAllDefinedDaysForMonth(
  year: number,
  month: number,
  days: IDefinedDay[]
): IDefinedDay[] {
  return days.flatMap(day => expandRecurringForMonth(year, month, day));
}

export function expandAllMarkedDaysForMonth(
  year: number,
  month: number,
  days: IMarkedDay[]
): IMarkedDay[] {
  return days.flatMap(day => expandRecurringForMonth(year, month, day));
}

/**
 * Expands an array of TDayWithRecurring into a flat array of days with fixed dates, according to their recurring rules, within the given date range.
 * Accepts either a single TDayWithRecurring or an array.
 */
export function expandAllRecurringDaysForRange<T extends TDayWithRecurring>(
  startDate: Date,
  endDate: Date,
  daysWithRecurring: T | T[]
): T[] {
  const daysArr = Array.isArray(daysWithRecurring) ? daysWithRecurring : [daysWithRecurring];
  return daysArr.flatMap(dayWithRecurring => {
    // If not a RecurringDate, include as-is if in range
    const dateVal = dayWithRecurring.date;
    if (
      !(dateVal && typeof dateVal === 'object' && 'recurringRules' in dateVal)
    ) {
      // Convert to Date for comparison
      const d = typeof dateVal === 'string' ? new Date(dateVal) : dateVal;
      if (
        d instanceof Date &&
        !isNaN(d.getTime()) &&
        d >= startDate &&
        d <= endDate
      ) {
        return [{ ...dayWithRecurring, date: d }];
      } else {
        return [];
      }
    }
    const result: T[] = [];
    const recurringDate = dayWithRecurring.date as IRecurringDate;
    if (!recurringDate || !recurringDate.recurringRules) return [];

    // Adjust range by recurringDate.startDate/endDate
    let rangeStart = startDate;
    let rangeEnd = endDate;
    if (recurringDate.startDate) {
      const s = new Date(recurringDate.startDate);
      if (s > rangeStart) rangeStart = s;
    }
    if (recurringDate.endDate) {
      const e = new Date(recurringDate.endDate);
      if (e < rangeEnd) rangeEnd = e;
    }
    if (rangeEnd < rangeStart) return [];

    // Helper to check AND logic for a rule
    function matchesAll(date: Date, rule: IRecurringRule): boolean {
      const day = date.getDate();
      const dayOfWeek = getDayName(date);
      if (rule.daysOfWeek && !rule.daysOfWeek.includes(dayOfWeek)) return false;
      if (rule.daysOfMonth && !rule.daysOfMonth.includes(day)) return false;
      if (rule.daysOfYear && !matchesDayOfYear(date, rule.daysOfYear)) return false;
      return true;
    }

    let allDates: Date[] = [];
    // Generate all candidate dates in the range
    let cursor = new Date(rangeStart);
    cursor.setHours(0, 0, 0, 0);
    const end = new Date(rangeEnd);
    end.setHours(0, 0, 0, 0);
    while (cursor <= end) {
      allDates.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }

    // For each rule, filter and group by unit
    let occurrences = 0;
    for (const rule of recurringDate.recurringRules) {
      // Group dates by unit (week/month/year)
      let grouped: Date[][] = [];
      if (rule.unit === 'week') {
        let week: Date[] = [];
        let lastWeekNum = null;
        for (const d of allDates) {
          const weekNum = getWeekOfYear(d);
          if (lastWeekNum === null || weekNum === lastWeekNum) {
            week.push(d);
          } else {
            grouped.push(week);
            week = [d];
          }
          lastWeekNum = weekNum;
        }
        if (week.length) grouped.push(week);
      } else if (rule.unit === 'month') {
        let month: Date[] = [];
        let lastMonth = null;
        for (const d of allDates) {
          const m = d.getMonth();
          if (lastMonth === null || m === lastMonth) {
            month.push(d);
          } else {
            grouped.push(month);
            month = [d];
          }
          lastMonth = m;
        }
        if (month.length) grouped.push(month);
      } else if (rule.unit === 'year') {
        let year: Date[] = [];
        let lastYear = null;
        for (const d of allDates) {
          const y = d.getFullYear();
          if (lastYear === null || y === lastYear) {
            year.push(d);
          } else {
            grouped.push(year);
            year = [d];
          }
          lastYear = y;
        }
        if (year.length) grouped.push(year);
      }
      // For each group (unit), apply AND logic and per-unit limits
      let unitOccIdx = 0;
      for (let group of grouped) {
        // Filter by AND logic
        let matches = group.filter(d => matchesAll(d, rule));
        // Apply reverse if needed
        if (rule.reverse) matches = matches.reverse();
        // Apply unitOccuranceStartIndex and unitOccurrenceLimit
        const startIdx = rule.unitOccuranceStartIndex ?? 0;
        const limit = rule.unitOccurrenceLimit ?? matches.length;
        matches = matches.slice(startIdx, startIdx + limit);
        for (const d of matches) {
          if (recurringDate.occurrenceCountLimit && occurrences >= recurringDate.occurrenceCountLimit) break;
          result.push({ ...dayWithRecurring, date: new Date(d) });
          occurrences++;
        }
        if (recurringDate.occurrenceCountLimit && occurrences >= recurringDate.occurrenceCountLimit) break;
        unitOccIdx++;
      }
      if (recurringDate.occurrenceCountLimit && occurrences >= recurringDate.occurrenceCountLimit) break;
    }
    return result;
  });
}

// Helper: get week number of year (ISO week, starting Monday)
function getWeekOfYear(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
} 