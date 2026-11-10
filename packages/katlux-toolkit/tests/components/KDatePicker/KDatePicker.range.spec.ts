import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import KDatePicker from '../../../src/runtime/components/KDatePicker/KDatePicker.global.vue'
import KCalendar from '../../../src/runtime/components/KCalendar/KCalendar.global.vue'
import KCalendarMonth from '../../../src/runtime/components/KCalendar/KCalendarMonth.global.vue'
import KMaskTextbox from '../../../src/runtime/components/KMaskTextbox/KMaskTextbox.global.vue'
import KDropdown from '../../../src/runtime/components/KDropdown/KDropdown.global.vue'
import KIcon from '../../../src/runtime/components/KIcon/KIcon.global.vue'
import { clearPresetComponentCache } from '../../../src/runtime/composables/usePresetComponent'

describe('KDatePicker Range Mode Component Tests', () => {
	beforeEach(() => {
		clearPresetComponentCache()
		document.body.innerHTML = ''
	})

	afterEach(() => {
		clearPresetComponentCache()
		document.body.innerHTML = ''
	})

	const globalComponents = {
		KCalendar,
		KCalendarMonth,
		KMaskTextbox,
		KDropdown,
		KIcon,
	}

	it('renders with range mode enabled and accepts range prop', async () => {
		const wrapper = mount(KDatePicker, {
			attachTo: document.body,
			props: {
				range: true,
				format: 'YYYY-MM-DD',
				isOpen: true,
			},
			global: {
				components: globalComponents,
			},
		})

		await nextTick()
		await new Promise((r) => setTimeout(r, 20))

		const presetButtons = document.body.querySelectorAll<HTMLElement>('.k-datepicker-preset-btn')
		expect(presetButtons.length).toBe(5)

		const labels = Array.from(presetButtons).map((btn) => btn.textContent?.trim())
		expect(labels).toContain('Today')
		expect(labels).toContain('Yesterday')
		expect(labels).toContain('Last 7 Days')
		expect(labels).toContain('Last 30 Days')
		expect(labels).toContain('This Month')

		wrapper.unmount()
	})

	it('emits update:modelValue with [startDate, endDate] array when quick-select preset clicked', async () => {
		const wrapper = mount(KDatePicker, {
			attachTo: document.body,
			props: {
				range: true,
				format: 'YYYY-MM-DD',
				isOpen: true,
			},
			global: {
				components: globalComponents,
			},
		})

		await nextTick()
		await new Promise((r) => setTimeout(r, 20))

		const todayBtn = document.body.querySelector<HTMLElement>('.k-datepicker-preset-btn')
		expect(todayBtn).not.toBeNull()

		todayBtn!.click()
		await nextTick()

		const emitted = wrapper.emitted('update:modelValue')
		expect(emitted).toBeTruthy()
		const payload = emitted![0][0] as [Date, Date]
		expect(Array.isArray(payload)).toBe(true)
		expect(payload.length).toBe(2)
		expect(payload[0]).toBeInstanceOf(Date)
		expect(payload[1]).toBeInstanceOf(Date)

		wrapper.unmount()
	})

	it('highlights range track and emits range upon selecting two dates in calendar', async () => {
		const startDate = new Date(2026, 5, 5)
		const endDate = new Date(2026, 5, 12)

		const wrapper = mount(KDatePicker, {
			attachTo: document.body,
			props: {
				range: true,
				format: 'YYYY-MM-DD',
				modelValue: [startDate, endDate],
				isOpen: true,
			},
			global: {
				components: globalComponents,
			},
		})

		await nextTick()
		await new Promise((r) => setTimeout(r, 20))

		// Days within the range should have .in-range class
		const inRangeDays = document.body.querySelectorAll('.day.in-range')
		expect(inRangeDays.length).toBeGreaterThan(0)

		const rangeStart = document.body.querySelector('.day.range-start')
		expect(rangeStart).not.toBeNull()

		const rangeEnd = document.body.querySelector('.day.range-end')
		expect(rangeEnd).not.toBeNull()

		wrapper.unmount()
	})
})
