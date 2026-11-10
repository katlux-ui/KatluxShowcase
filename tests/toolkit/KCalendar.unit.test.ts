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
})

