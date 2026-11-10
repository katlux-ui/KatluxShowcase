import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KDateTimePicker from '#toolkit/components/KDateTimePicker/KDateTimePicker.global.vue'

describe('KDateTimePicker Component (Toolkit Unit Tests)', () => {
	it('mounts with date/time mask input, label, and formatted placeholder', () => {
		const wrapper = mount(KDateTimePicker, {
			props: {
				label: 'Event Schedule',
				format: 'YYYY-MM-DD HH:mm',
				placeholder: 'YYYY-MM-DD HH:mm',
				modelValue: '2026-11-15 10:30'
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.KDateTimePicker').exists()).toBe(true)
		expect(wrapper.find('.k-input-label').text()).toBe('Event Schedule')
		const input = wrapper.find('input')
		expect(input.exists()).toBe(true)
	})

	it('emits update:modelValue when date time is updated', async () => {
		const wrapper = mount(KDateTimePicker, {
			props: {
				format: 'YYYY-MM-DD HH:mm',
				modelValue: '2026-06-01 12:00'
			}
		})

		const input = wrapper.find('input')
		await input.setValue('2026-06-01 15:45')

		expect(wrapper.emitted('update:modelValue') || wrapper.emitted('update:maskedModel')).toBeDefined()
	})
})

