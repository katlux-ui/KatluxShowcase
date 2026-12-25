import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { useKCalendarLogic } from '#toolkit/components/KCalendar/KCalendar.logic'
import { useKCalendarMonthLogic } from '#toolkit/components/KCalendar/KCalendarMonth.logic'
import KCalendar from '#toolkit/components/KCalendar/KCalendar.global.vue'
import KCalendarWeek from '#toolkit/presets/default/components/KCalendar/KCalendarWeek.vue'
import KIcon from '#toolkit/components/KIcon/KIcon.global.vue'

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

describe('BUG-073: Timezone-Safe Date Parsing in KCalendar & KCalendarMonth', () => {
	it('parses YYYY-MM-DD strings without shifting backward in negative timezones (UTC-8) or skipping end-of-month marks in positive timezones (UTC+3)', () => {
		const prevTz = process.env.TZ
		try {
			// Negative timezone: UTC-8 / UTC-7 (America/Los_Angeles)
			process.env.TZ = 'America/Los_Angeles'

			const cal = useKCalendarLogic(
				{
					day: '2026-03-01',
					modelValue: '2026-03-01',
					markedDays: [{ date: '2026-03-01', label: 'March Start', type: 'primary' }],
					view: 'month',
					viewCount: 1,
				} as any,
				(() => {}) as any
			)

			// Calendar must open to March 2026 (not February 2026)
			expect(cal.actualYear.value).toBe(2026)
			expect(cal.actualMonth.value).toBe(3)
			expect(cal.activeDate.value.getDate()).toBe(1)
			expect(cal.getExpandedMarkedDays(1).length).toBe(1)

			// KCalendarMonth must highlight March 1 (not Feb 28)
			const marchMonth = useKCalendarMonthLogic(
				{
					month: 3,
					year: 2026,
					selectedDay: '2026-03-01',
					markedDays: [{ date: '2026-03-01', label: 'March Start', type: 'primary' }],
				} as any,
				(() => {}) as any
			)
			expect(marchMonth.isSelectedDay(1)).toBe(true)
			expect(marchMonth.isMarked(1)).toBe(true)

			const febMonth = useKCalendarMonthLogic(
				{
					month: 2,
					year: 2026,
					selectedDay: '2026-03-01',
				} as any,
				(() => {}) as any
			)
			expect(febMonth.isSelectedDay(28)).toBe(false)

			// Range selection with YYYY-MM-DD strings in UTC-8
			const rangeMonth = useKCalendarMonthLogic(
				{
					month: 3,
					year: 2026,
					range: true,
					selectedDay: ['2026-03-01', '2026-03-05'],
				} as any,
				(() => {}) as any
			)
			expect(rangeMonth.isSelectedDay(1)).toBe(true)
			expect(rangeMonth.isRangeStart(1)).toBe(true)
			expect(rangeMonth.isInRange(3)).toBe(true)
			expect(rangeMonth.isRangeEnd(5)).toBe(true)

			// Complementary positive timezone: Europe/Istanbul (UTC+3)
			process.env.TZ = 'Europe/Istanbul'
			const istanbulCal = useKCalendarLogic(
				{
					day: '2026-03-01',
					markedDays: [{ date: '2026-03-31', label: 'March End', type: 'success' }],
					view: 'month',
					viewCount: 1,
				} as any,
				(() => {}) as any
			)
			expect(istanbulCal.actualYear.value).toBe(2026)
			expect(istanbulCal.actualMonth.value).toBe(3)
			expect(istanbulCal.getExpandedMarkedDays(1).length).toBe(1)
		} finally {
			process.env.TZ = prevTz
		}
	})
})

describe('BUG-108: KCalendar Range Mode Premature Emit Guard', () => {
	it('does not emit update:modelValue or update:selectedDay with [date, null] on first click, and emits [start, end] on second click', () => {
		const emit = vi.fn()
		const cal = useKCalendarLogic(
			{
				range: true,
				view: 'month',
				viewCount: 1,
			} as any,
			emit as any
		)

		const d1 = new Date(2026, 2, 10)
		const d2 = new Date(2026, 2, 15)

		cal.dayClicked(d1)
		expect(cal.monthSelectedDay.value).toEqual([d1, null])
		expect(emit).not.toHaveBeenCalledWith('update:modelValue', expect.anything())
		expect(emit).not.toHaveBeenCalledWith('update:selectedDay', expect.anything())
		expect(emit).toHaveBeenCalledWith('dayClicked', d1, expect.anything())

		cal.dayClicked(d2)
		expect(cal.monthSelectedDay.value).toEqual([d1, d2])
		expect(emit).toHaveBeenCalledWith('update:modelValue', [d1, d2])
		expect(emit).toHaveBeenCalledWith('update:selectedDay', [d1, d2])
	})
})

describe('KCalendar week view min/max enforcement', () => {
	it('forwards min and max to KCalendarWeek and blocks selection on out-of-range days and hour cells', async () => {
		const wrapper = mount(KCalendar, {
			props: {
				view: 'week',
				day: '2026-06-10', // Wednesday
				min: '2026-06-10',
				max: '2026-06-12',
			},
			global: {
				components: { KCalendarWeek, KIcon },
			},
		})

		const weekComp = wrapper.findComponent(KCalendarWeek)
		expect(weekComp.exists()).toBe(true)
		expect(weekComp.props('min')).toBe('2026-06-10')
		expect(weekComp.props('max')).toBe('2026-06-12')

		const dayDates = weekComp.findAll('.day-date')
		expect(dayDates).toHaveLength(7)
		// Mon (June 8) and Tue (June 9) are before min
		expect(dayDates[0].attributes('aria-disabled')).toBe('true')
		expect(dayDates[1].attributes('aria-disabled')).toBe('true')
		// Wed (June 10) through Fri (June 12) are selectable
		expect(dayDates[2].attributes('aria-disabled')).toBeUndefined()
		expect(dayDates[4].attributes('aria-disabled')).toBeUndefined()
		// Sat (June 13) and Sun (June 14) are after max
		expect(dayDates[5].attributes('aria-disabled')).toBe('true')
		expect(dayDates[6].attributes('aria-disabled')).toBe('true')

		// Disabled day header and hour cell ignore clicks
		await dayDates[0].trigger('click')
		const dayColumns = weekComp.findAll('.day-column')
		await dayColumns[0].find('.hour-cell').trigger('click')
		await dayColumns[6].find('.hour-cell').trigger('click')
		expect(wrapper.emitted('dayClicked')).toBeUndefined()

		// In-range day header and hour cell emit dayClicked
		await dayDates[2].trigger('click')
		await dayColumns[3].find('.hour-cell').trigger('click')
		expect(wrapper.emitted('dayClicked')).toHaveLength(2)

		wrapper.unmount()
	})
})
