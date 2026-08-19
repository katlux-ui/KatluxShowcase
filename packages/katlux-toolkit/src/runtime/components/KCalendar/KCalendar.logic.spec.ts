import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKCalendarLogic } from './KCalendar.logic'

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
})
