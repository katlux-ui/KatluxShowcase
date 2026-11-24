import { describe, it, expect, vi } from 'vitest'
import { useKCalendarMonthLogic } from '#toolkit/components/KCalendar/KCalendarMonth.logic'

describe('useKCalendarMonthLogic Unit Tests & Edge Cases', () => {
	it('calculates calendar days and weekdays correctly', () => {
		const emit = vi.fn()
		const props = {
			year: 2026,
			month: 6, // June 2026
			startingWeekday: 'mon',
			definedDays: [],
			markedDays: [],
		}

		const { weekdays, calendarDays } = useKCalendarMonthLogic(props, emit)

		expect(weekdays.value[0]).toBe('Mon')
		expect(calendarDays.value).toContain(1)
		expect(calendarDays.value).toContain(30)
	})

	describe('Range Track Highlighting', () => {
		it('correctly identifies range start, range end, and in-range days', () => {
			const emit = vi.fn()
			const dStart = new Date(2026, 5, 10) // 10th June 2026
			const dEnd = new Date(2026, 5, 15) // 15th June 2026

			const props = {
				year: 2026,
				month: 6,
				range: true,
				selectedDay: [dStart, dEnd],
				definedDays: [],
				markedDays: [],
			}

			const { isRangeStart, isRangeEnd, isInRange, isSelectedDay } = useKCalendarMonthLogic(props, emit)

			// 10th is range start and selected
			expect(isRangeStart(10)).toBe(true)
			expect(isRangeEnd(10)).toBe(false)
			expect(isInRange(10)).toBe(false)
			expect(isSelectedDay(10)).toBe(true)

			// 12th is in-range
			expect(isRangeStart(12)).toBe(false)
			expect(isRangeEnd(12)).toBe(false)
			expect(isInRange(12)).toBe(true)
			expect(isSelectedDay(12)).toBe(false)

			// 15th is range end and selected
			expect(isRangeStart(15)).toBe(false)
			expect(isRangeEnd(15)).toBe(true)
			expect(isInRange(15)).toBe(false)
			expect(isSelectedDay(15)).toBe(true)

			// 20th is outside range
			expect(isRangeStart(20)).toBe(false)
			expect(isRangeEnd(20)).toBe(false)
			expect(isInRange(20)).toBe(false)
			expect(isSelectedDay(20)).toBe(false)
		})

		it('supports hover preview when start date is picked and user hovers over end date', () => {
			const emit = vi.fn()
			const dStart = new Date(2026, 5, 10)
			const hoverDate = new Date(2026, 5, 14)

			const props = {
				year: 2026,
				month: 6,
				range: true,
				selectedDay: [dStart, null],
				hoverDate,
				definedDays: [],
				markedDays: [],
			}

			const { isRangeStart, isRangeEnd, isInRange } = useKCalendarMonthLogic(props, emit)

			expect(isRangeStart(10)).toBe(true)
			expect(isInRange(12)).toBe(true)
			expect(isRangeEnd(14)).toBe(true)
		})
	})

	describe('Keyboard Navigation', () => {
		it('selects date on Enter or Space key', () => {
			const emit = vi.fn()
			const props = {
				year: 2026,
				month: 6,
				range: true,
				definedDays: [],
				markedDays: [],
			}

			const { onDayKeyDown } = useKCalendarMonthLogic(props, emit)

			const enterEvent = {
				key: 'Enter',
				preventDefault: vi.fn(),
			} as unknown as KeyboardEvent

			onDayKeyDown(enterEvent, 15)
			expect(enterEvent.preventDefault).toHaveBeenCalled()
			expect(emit).toHaveBeenCalledWith('update:selectedDay', new Date(2026, 5, 15))
			expect(emit).toHaveBeenCalledWith('dayClicked', new Date(2026, 5, 15))

			const spaceEvent = {
				key: ' ',
				preventDefault: vi.fn(),
			} as unknown as KeyboardEvent

			onDayKeyDown(spaceEvent, 20)
			expect(spaceEvent.preventDefault).toHaveBeenCalled()
			expect(emit).toHaveBeenCalledWith('dayClicked', new Date(2026, 5, 20))
		})
	})
})

