import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useKCalendarLogic } from './KCalendar.logic'
import { useKCalendarMonthLogic } from './KCalendarMonth.logic'

describe('useKCalendarLogic Composable Unit Tests', () => {
	it('initializes month and year correctly from day prop', () => {
		const props = {
			day: '2026-08-19',
			view: 'month',
			viewCount: 1,
		} as any

		const emit = () => {}
		const { actualYear, actualMonth } = useKCalendarLogic(props, emit)

		expect(actualYear.value).toBe(2026)
		expect(actualMonth.value).toBe(8)
	})

	it('navigates next and prev months correctly in month view', () => {
		const props = {
			day: '2026-08-19',
			view: 'month',
			viewCount: 1,
		} as any

		const emit = () => {}
		const { actualYear, actualMonth, goToNext, goToPrev } = useKCalendarLogic(props, emit)

		goToNext()
		expect(actualMonth.value).toBe(9)
		expect(actualYear.value).toBe(2026)

		goToPrev()
		expect(actualMonth.value).toBe(8)
		expect(actualYear.value).toBe(2026)
	})

	it('handles year boundary transitions when stepping backward from January', () => {
		const props = {
			day: '2026-01-15',
			view: 'month',
			viewCount: 1,
		} as any

		const emit = () => {}
		const { actualYear, actualMonth, goToPrev } = useKCalendarLogic(props, emit)

		goToPrev()
		expect(actualMonth.value).toBe(12)
		expect(actualYear.value).toBe(2025)
	})

	it('handles year boundary transitions when stepping forward from December', () => {
		const props = {
			day: '2026-12-15',
			view: 'month',
			viewCount: 1,
		} as any

		const emit = () => {}
		const { actualYear, actualMonth, goToNext } = useKCalendarLogic(props, emit)

		goToNext()
		expect(actualMonth.value).toBe(1)
		expect(actualYear.value).toBe(2027)
	})

	it('advances activeDate by exactly 7 days in week view', () => {
		const props = {
			day: '2026-08-19',
			view: 'week',
			viewCount: 1,
		} as any

		const emit = () => {}
		const { activeDate, goToNext, goToPrev } = useKCalendarLogic(props, emit)

		const initialTime = activeDate.value.getTime()
		goToNext()

		const nextTime = activeDate.value.getTime()
		const diffDays = Math.round((nextTime - initialTime) / (1000 * 60 * 60 * 24))
		expect(diffDays).toBe(7)

		goToPrev()
		const returnedTime = activeDate.value.getTime()
		expect(returnedTime).toBe(initialTime)
	})

	it('dayClicked emits correct markers for the clicked month without view index offset (Finding 5A)', () => {
		const june15 = new Date(2026, 5, 15) // June 15, 2026
		const markedDays = [
			{ date: new Date(2026, 5, 15), label: 'June Release', type: 'primary' },
			{ date: new Date(2026, 10, 15), label: 'November Event', type: 'warning' }
		]

		let clickedDate: Date | null = null
		let receivedMarks: any[] = []
		const emit = (event: string, ...args: any[]) => {
			if (event === 'dayClicked') {
				clickedDate = args[0]
				receivedMarks = args[1]
			}
		}

		const { dayClicked } = useKCalendarLogic({ markedDays, day: june15 } as any, emit as any)

		dayClicked(june15)

		expect(clickedDate).toEqual(june15)
		expect(receivedMarks.length).toBe(1)
		expect(receivedMarks[0].label).toBe('June Release')
		expect(receivedMarks[0].type).toBe('primary')
	})

	it('supports v-model (modelValue) initialization and updates', () => {
		const may20 = new Date(2026, 4, 20)
		const june1 = new Date(2026, 5, 1)

		const emits: Record<string, any[]> = {}
		const emit = (event: string, ...args: any[]) => {
			emits[event] = args
		}

		const { monthSelectedDay, dayClicked, actualMonth, actualYear } = useKCalendarLogic(
			{ modelValue: may20 } as any,
			emit as any
		)

		expect(monthSelectedDay.value).toBe(may20)
		expect(actualMonth.value).toBe(5)
		expect(actualYear.value).toBe(2026)

		dayClicked(june1)
		expect(monthSelectedDay.value).toBe(june1)
		expect(emits['update:modelValue']).toEqual([june1])
		expect(emits['update:selectedDay']).toEqual([june1])
	})
})

describe('useKCalendarMonthLogic Empty Cell Guard (Finding 5B)', () => {
	it('ignores click on empty padding cells without selecting previous month last day', () => {
		const emit = vi.fn()
		const { selectDay } = useKCalendarMonthLogic(
			{ month: 6, year: 2026 } as any,
			emit as any
		)

		// Click on empty padding cell
		selectDay('' as any)
		selectDay(0 as any)

		expect(emit).not.toHaveBeenCalled()

		// Valid day click works
		selectDay(15)
		expect(emit).toHaveBeenCalledWith('update:selectedDay', new Date(2026, 5, 15))
		expect(emit).toHaveBeenCalledWith('dayClicked', new Date(2026, 5, 15))
	})
})
