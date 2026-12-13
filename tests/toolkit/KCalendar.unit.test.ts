import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KCalendar from '#toolkit/components/KCalendar/KCalendar.global.vue'

describe('KCalendar Component (Toolkit Unit Tests)', () => {
	it('mounts with default month view and renders calendar grid', () => {
		const testDate = new Date(2026, 5, 15) // June 15, 2026
		const wrapper = mount(KCalendar, {
			props: {
				day: testDate,
				modelValue: testDate,
				view: 'month'
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.KCalendar').exists()).toBe(true)
		expect(wrapper.find('.month-view').exists()).toBe(true)
		expect(wrapper.text()).toContain('2026')
	})

	it('supports switching to week view', () => {
		const testDate = new Date(2026, 5, 15)
		const wrapper = mount(KCalendar, {
			props: {
				day: testDate,
				view: 'week'
			}
		})

		expect(wrapper.find('.week-view').exists()).toBe(true)
	})

	it('navigates to next and previous periods', async () => {
		const testDate = new Date(2026, 5, 15)
		const wrapper = mount(KCalendar, {
			props: {
				day: testDate,
				view: 'month'
			}
		})

		const nextBtn = wrapper.find('.month-view .next')
		expect(nextBtn.exists()).toBe(true)
		await nextBtn.trigger('click')

		const prevBtn = wrapper.find('.month-view .prev')
		expect(prevBtn.exists()).toBe(true)
		await prevBtn.trigger('click')
	})

	describe('Keyboard Interaction', () => {
		it('moves DOM focus across calendar day cells with Arrow keys and stays within month boundaries', async () => {
			const testDate = new Date(2026, 5, 15) // June 2026 (30 days)
			const wrapper = mount(KCalendar, {
				attachTo: document.body,
				props: {
					day: testDate,
					view: 'month'
				}
			})

			const day15 = wrapper.find('.day[data-day="15"]')
			expect(day15.attributes('tabindex')).toBe('0')
			expect(day15.attributes('role')).toBe('button')
			expect(day15.attributes('aria-label')).toBe('2026-6-15')

			;(day15.element as HTMLElement).focus()
			expect(document.activeElement).toBe(day15.element)

			await day15.trigger('keydown', { key: 'ArrowRight' })
			const day16 = wrapper.find('.day[data-day="16"]')
			expect(document.activeElement).toBe(day16.element)

			await day16.trigger('keydown', { key: 'ArrowLeft' })
			expect(document.activeElement).toBe(day15.element)

			await day15.trigger('keydown', { key: 'ArrowDown' })
			const day22 = wrapper.find('.day[data-day="22"]')
			expect(document.activeElement).toBe(day22.element)

			await day22.trigger('keydown', { key: 'ArrowUp' })
			expect(document.activeElement).toBe(day15.element)

			// Boundary clamping: moving before day 1 or past day 30 keeps focus on boundary cell
			const day1 = wrapper.find('.day[data-day="1"]')
			;(day1.element as HTMLElement).focus()
			await day1.trigger('keydown', { key: 'ArrowLeft' })
			expect(document.activeElement).toBe(day1.element)
			await day1.trigger('keydown', { key: 'ArrowUp' })
			expect(document.activeElement).toBe(day1.element)

			const day30 = wrapper.find('.day[data-day="30"]')
			;(day30.element as HTMLElement).focus()
			await day30.trigger('keydown', { key: 'ArrowRight' })
			expect(document.activeElement).toBe(day30.element)
			await day30.trigger('keydown', { key: 'ArrowDown' })
			expect(document.activeElement).toBe(day30.element)

			wrapper.unmount()
		})

		it('selects enabled days with Enter and Space and blocks disabled or out-of-range days', async () => {
			const wrapper = mount(KCalendar, {
				props: {
					day: new Date(2026, 5, 15),
					view: 'month',
					min: '2026-06-05',
					max: '2026-06-25',
					definedDays: [
						{ date: new Date(2026, 5, 12), dayStyle: { isDisabled: true } }
					]
				}
			})

			const disabledDay = wrapper.find('.day[data-day="12"]')
			const beforeMinDay = wrapper.find('.day[data-day="4"]')
			expect(disabledDay.attributes('tabindex')).toBe('-1')
			expect(disabledDay.attributes('aria-disabled')).toBe('true')
			expect(beforeMinDay.attributes('tabindex')).toBe('-1')
			expect(beforeMinDay.attributes('aria-disabled')).toBe('true')

			await disabledDay.trigger('keydown', { key: 'Enter' })
			await beforeMinDay.trigger('keydown', { key: ' ' })
			expect(wrapper.emitted('update:modelValue')).toBeUndefined()
			expect(wrapper.emitted('update:selectedDay')).toBeUndefined()
			expect(wrapper.emitted('dayClicked')).toBeUndefined()

			const day15 = wrapper.find('.day[data-day="15"]')
			await day15.trigger('keydown', { key: 'Enter' })
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([new Date(2026, 5, 15)])
			expect(wrapper.emitted('update:selectedDay')?.at(-1)).toEqual([new Date(2026, 5, 15)])
			expect(wrapper.emitted('dayClicked')?.at(-1)?.[0]).toEqual(new Date(2026, 5, 15))
			expect(day15.classes()).toContain('selected')

			const day20 = wrapper.find('.day[data-day="20"]')
			await day20.trigger('keydown', { key: ' ' })
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([new Date(2026, 5, 20)])
			expect(wrapper.emitted('update:selectedDay')?.at(-1)).toEqual([new Date(2026, 5, 20)])
			expect(day20.classes()).toContain('selected')
		})

		it('supports range selection via Arrow navigation with Enter and Space', async () => {
			const wrapper = mount(KCalendar, {
				attachTo: document.body,
				props: {
					day: new Date(2026, 5, 10),
					view: 'month',
					range: true
				}
			})

			const day10 = wrapper.find('.day[data-day="10"]')
			;(day10.element as HTMLElement).focus()
			await day10.trigger('keydown', { key: 'Enter' })

			expect(wrapper.emitted('dayClicked')).toHaveLength(1)
			expect(wrapper.emitted('update:modelValue')).toBeUndefined()

			await day10.trigger('keydown', { key: 'ArrowRight' })
			const day11 = wrapper.find('.day[data-day="11"]')
			expect(document.activeElement).toBe(day11.element)

			await day11.trigger('keydown', { key: 'ArrowRight' })
			const day12 = wrapper.find('.day[data-day="12"]')
			expect(document.activeElement).toBe(day12.element)

			await day12.trigger('keydown', { key: ' ' })
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
				[new Date(2026, 5, 10), new Date(2026, 5, 12)]
			])
			expect(wrapper.emitted('update:selectedDay')?.at(-1)).toEqual([
				[new Date(2026, 5, 10), new Date(2026, 5, 12)]
			])

			wrapper.unmount()
		})
	})
})

