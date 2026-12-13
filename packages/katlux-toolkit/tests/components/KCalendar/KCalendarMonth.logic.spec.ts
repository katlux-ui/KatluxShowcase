import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { useKCalendarMonthLogic } from '#toolkit/components/KCalendar/KCalendarMonth.logic'
import KCalendarMonth from '#toolkit/components/KCalendar/KCalendarMonth.global.vue'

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

	it('translates weekday names via useKatluxI18n', () => {
		const prevUseAppConfig = (globalThis as any).useAppConfig
		;(globalThis as any).useAppConfig = () => ({
			katluxToolkit: {
				translations: {
					Mon: 'Pzt',
					Tue: 'Sal',
					Sun: 'Paz',
				},
			},
		})
		try {
			const { weekdays } = useKCalendarMonthLogic(
				{ year: 2026, month: 6, startingWeekday: 'mon' },
				vi.fn()
			)
			expect(weekdays.value[0]).toBe('Pzt')
			expect(weekdays.value[1]).toBe('Sal')
			expect(weekdays.value[6]).toBe('Paz')
		} finally {
			;(globalThis as any).useAppConfig = prevUseAppConfig
		}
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

	describe('Disabled Days & Min/Max Bounds', () => {
		it('identifies disabled days from definedDays, markedDays, and min/max bounds', () => {
			const emit = vi.fn()
			const props = {
				year: 2026,
				month: 6,
				definedDays: [
					{ date: new Date(2026, 5, 12), dayStyle: { isDisabled: true } },
				],
				markedDays: [
					{ date: '2026-06-18', dayStyle: { isDisabled: true }, label: 'Holiday' },
				],
				min: '2026-06-05',
				max: new Date(2026, 5, 25),
			}

			const { isDayDisabled } = useKCalendarMonthLogic(props, emit)

			expect(isDayDisabled('')).toBe(false)
			expect(isDayDisabled(4)).toBe(true) // before min
			expect(isDayDisabled(5)).toBe(false) // min boundary (inclusive)
			expect(isDayDisabled(12)).toBe(true) // disabled via definedDays
			expect(isDayDisabled(15)).toBe(false) // normal enabled day
			expect(isDayDisabled(18)).toBe(true) // disabled via markedDays
			expect(isDayDisabled(25)).toBe(false) // max boundary (inclusive)
			expect(isDayDisabled(26)).toBe(true) // after max
		})

		it('prevents programmatic selectDay and keyboard Enter/Space selection on disabled or out-of-range days', () => {
			const emit = vi.fn()
			const props = {
				year: 2026,
				month: 6,
				definedDays: [
					{ date: new Date(2026, 5, 12), dayStyle: { isDisabled: true } },
				],
				markedDays: [],
				min: '2026-06-05',
				max: '2026-06-25',
			}

			const { selectDay, onDayKeyDown } = useKCalendarMonthLogic(props, emit)

			// Programmatic calls
			selectDay(4) // before min
			selectDay(12) // disabled
			selectDay(26) // after max
			expect(emit).not.toHaveBeenCalled()

			// Keyboard Enter / Space on disabled and out-of-range days
			const enterEvent = { key: 'Enter', preventDefault: vi.fn() } as unknown as KeyboardEvent
			const spaceEvent = { key: ' ', preventDefault: vi.fn() } as unknown as KeyboardEvent
			onDayKeyDown(enterEvent, 12)
			onDayKeyDown(spaceEvent, 4)
			onDayKeyDown(enterEvent, 26)
			expect(emit).not.toHaveBeenCalled()

			// Enabled boundary day still selects
			onDayKeyDown(enterEvent, 5)
			expect(emit).toHaveBeenCalledWith('update:selectedDay', new Date(2026, 5, 5))
			expect(emit).toHaveBeenCalledWith('dayClicked', new Date(2026, 5, 5))
		})

		it('emits null on dayHover for disabled or out-of-range days in range mode', () => {
			const emit = vi.fn()
			const props = {
				year: 2026,
				month: 6,
				range: true,
				definedDays: [
					{ date: new Date(2026, 5, 12), dayStyle: { isDisabled: true } },
				],
				markedDays: [],
				min: '2026-06-05',
				max: '2026-06-25',
			}

			const { onDayHover } = useKCalendarMonthLogic(props, emit)

			onDayHover(12)
			expect(emit).toHaveBeenLastCalledWith('dayHover', null)

			onDayHover(3)
			expect(emit).toHaveBeenLastCalledWith('dayHover', null)

			onDayHover(15)
			expect(emit).toHaveBeenLastCalledWith('dayHover', new Date(2026, 5, 15))
		})

		it('renders matching aria-disabled, tabindex, and disabled class and blocks click/keydown on disabled days', async () => {
			const wrapper = mount(KCalendarMonth, {
				props: {
					year: 2026,
					month: 6,
					definedDays: [
						{ date: new Date(2026, 5, 12), dayStyle: { isDisabled: true } },
					],
					min: '2026-06-05',
					max: '2026-06-25',
				},
			})

			const disabledDay = wrapper.find('[data-day="12"]')
			expect(disabledDay.attributes('aria-disabled')).toBe('true')
			expect(disabledDay.attributes('tabindex')).toBe('-1')
			expect(disabledDay.classes()).toContain('disabled')

			const outOfRangeMin = wrapper.find('[data-day="4"]')
			expect(outOfRangeMin.attributes('aria-disabled')).toBe('true')
			expect(outOfRangeMin.attributes('tabindex')).toBe('-1')
			expect(outOfRangeMin.classes()).toContain('disabled')

			const enabledDay = wrapper.find('[data-day="15"]')
			expect(enabledDay.attributes('aria-disabled')).toBeUndefined()
			expect(enabledDay.attributes('tabindex')).toBe('0')
			expect(enabledDay.classes()).not.toContain('disabled')

			await disabledDay.trigger('click')
			await disabledDay.trigger('keydown', { key: 'Enter' })
			await outOfRangeMin.trigger('keydown', { key: ' ' })
			expect(wrapper.emitted('dayClicked')).toBeUndefined()
			expect(wrapper.emitted('update:selectedDay')).toBeUndefined()

			await enabledDay.trigger('click')
			expect(wrapper.emitted('dayClicked')?.length).toBe(1)
			expect(wrapper.emitted('update:selectedDay')?.length).toBe(1)
		})
	})
})

