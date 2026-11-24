import { describe, it, expect } from 'vitest'
import {
	expandRecurringForMonth,
	expandAllDefinedDaysForMonth,
	expandAllMarkedDaysForMonth,
	expandAllRecurringDaysForRange
} from '#toolkit/components/KCalendar/recurringUtils'
import type { IDefinedDay, IMarkedDay } from '#toolkit/components/KCalendar/types'

describe('recurringUtils branch coverage', () => {
	describe('expandRecurringForMonth', () => {
		it('returns empty array when date is not a recurring date or missing rules', () => {
			expect(expandRecurringForMonth(2026, 3, { date: null as any, label: 'x' })).toEqual([])
			expect(expandRecurringForMonth(2026, 3, { date: {} as any, label: 'x' })).toEqual([])
		})

		it('expands monthly rules with daysOfWeek, daysOfMonth, daysOfYear, reverse, and unitOccurrenceLimit', () => {
			const day: IMarkedDay = {
				label: 'First & Last Mon',
				date: {
					recurringRules: [
						{
							unit: 'month',
							daysOfWeek: ['Mon'],
							reverse: true,
							unitOccurrenceLimit: 2
						}
					]
				}
			}
			const res = expandRecurringForMonth(2026, 3, day)
			expect(res.length).toBe(2)
			expect((res[0].date as Date).getDate()).toBeGreaterThan((res[1].date as Date).getDate())
		})

		it('expands monthly rules with daysOfMonth and daysOfYear', () => {
			const day: IMarkedDay = {
				type: 'error',
				date: {
					recurringRules: [
						{
							unit: 'month',
							daysOfMonth: [1, 15],
							daysOfYear: { month: 3, day: 15 } as any
						},
						{
							unit: 'month',
							daysOfYear: [{ month: 3, day: 1 }]
						}
					]
				}
			}
			const res = expandRecurringForMonth(2026, 3, day)
			expect(res.length).toBe(2)
		})

		it('expands weekly rules for matching daysOfWeek', () => {
			const day: IMarkedDay = {
				label: 'Fridays',
				date: {
					recurringRules: [
						{
							unit: 'week',
							daysOfWeek: ['Fri']
						},
						{
							unit: 'week'
						}
					]
				}
			}
			const res = expandRecurringForMonth(2026, 3, day)
			expect(res.length).toBe(4)
		})

		it('expandAllDefinedDaysForMonth and expandAllMarkedDaysForMonth flatten results', () => {
			const defined: IDefinedDay[] = [
				{ date: { recurringRules: [{ unit: 'month', daysOfMonth: [1] }] } }
			]
			const marked: IMarkedDay[] = [
				{ type: 'primary', date: { recurringRules: [{ unit: 'month', daysOfMonth: [2] }] } }
			]
			expect(expandAllDefinedDaysForMonth(2026, 3, defined)).toHaveLength(1)
			expect(expandAllMarkedDaysForMonth(2026, 3, marked)).toHaveLength(1)
		})
	})

	describe('expandAllRecurringDaysForRange', () => {
		it('handles non-recurring single item and filters by range', () => {
			const start = new Date(2026, 2, 1)
			const end = new Date(2026, 2, 31)
			const inRange: IMarkedDay = { label: 'In', date: new Date(2026, 2, 10) }
			const outOfRange: IMarkedDay = { label: 'Out', date: new Date(2026, 3, 5) }
			const invalid: IMarkedDay = { label: 'Bad', date: 'invalid-date' as any }

			expect(expandAllRecurringDaysForRange(start, end, inRange)).toHaveLength(1)
			expect(expandAllRecurringDaysForRange(start, end, [outOfRange, invalid])).toEqual([])
		})

		it('returns empty when recurringDate has no rules or clamped end < start', () => {
			const start = new Date(2026, 2, 10)
			const end = new Date(2026, 2, 20)
			const noRules: IMarkedDay = { label: 'NoRules', date: { recurringRules: undefined as any } }
			const clampedOut: IMarkedDay = {
				label: 'Clamped',
				date: {
					startDate: new Date(2026, 2, 25),
					endDate: new Date(2026, 2, 15),
					recurringRules: [{ unit: 'week', daysOfWeek: ['Mon'] }]
				}
			}
			expect(expandAllRecurringDaysForRange(start, end, [noRules, clampedOut])).toEqual([])
		})

		it('expands week, month, and year rules with reverse, startIndex, limit, and occurrenceCountLimit', () => {
			const start = new Date(2025, 11, 25)
			const end = new Date(2026, 1, 15)
			const day: IMarkedDay = {
				label: 'Multi',
				date: {
					startDate: new Date(2025, 11, 20),
					endDate: new Date(2026, 1, 20),
					occurrenceCountLimit: 4,
					recurringRules: [
						{
							unit: 'week',
							daysOfWeek: ['Mon', 'Wed'],
							reverse: true,
							unitOccuranceStartIndex: 0,
							unitOccurrenceLimit: 1
						},
						{
							unit: 'month',
							daysOfMonth: [1],
							daysOfYear: [{ month: 1, day: 1 }]
						},
						{
							unit: 'year',
							daysOfYear: { month: 1, day: 15 } as any
						}
					]
				}
			}
			const res = expandAllRecurringDaysForRange(start, end, day)
			expect(res.length).toBeLessThanOrEqual(4)
			expect(res.length).toBeGreaterThan(0)
		})

		it('handles occurrenceCountLimit across multiple rules', () => {
			const start = new Date(2026, 0, 1)
			const end = new Date(2026, 1, 5)
			const day: IMarkedDay = {
				label: 'Limited',
				date: {
					occurrenceCountLimit: 1,
					recurringRules: [
						{ unit: 'year', daysOfMonth: [1] },
						{ unit: 'month', daysOfMonth: [2] }
					]
				}
			}
			const res = expandAllRecurringDaysForRange(start, end, day)
			expect(res).toHaveLength(1)
		})
	})
})

