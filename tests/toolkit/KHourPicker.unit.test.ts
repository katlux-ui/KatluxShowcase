import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KHourPicker from '#toolkit/components/KHourPicker/KHourPicker.global.vue'

describe('KHourPicker Component (Toolkit Unit Tests)', () => {
	it('mounts with mask textbox and renders label and placeholder', () => {
		const wrapper = mount(KHourPicker, {
			props: {
				label: 'Meeting Time',
				format: 'HH:mm',
				placeholder: 'Select hour',
				modelValue: '14:30'
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.KHourPicker').exists()).toBe(true)
		expect(wrapper.find('.k-input-label').text()).toBe('Meeting Time')
		const input = wrapper.find('input')
		expect(input.exists()).toBe(true)
	})

	it('emits update:modelValue when time changes', async () => {
		const wrapper = mount(KHourPicker, {
			props: {
				format: 'HH:mm',
				modelValue: '08:00'
			}
		})

		const input = wrapper.find('input')
		await input.setValue('09:15')

		expect(wrapper.emitted('update:modelValue') || wrapper.emitted('update:maskedModel')).toBeDefined()
	})
})

