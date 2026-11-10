import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KHourSelect from '#toolkit/components/KHourSelect/KHourSelect.global.vue'

describe('KHourSelect Component (Toolkit Unit Tests)', () => {
	it('mounts and generates time slots list based on format and step', () => {
		const wrapper = mount(KHourSelect, {
			props: {
				label: 'Select Time',
				format: 'HH:mm',
				step: 30,
				modelValue: '09:00'
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.k-input-label').text()).toBe('Select Time')
		const items = wrapper.findAll('.time-item')
		expect(items.length).toBeGreaterThan(0)
		expect(items.some(i => i.text() === '09:00')).toBe(true)
		const selected = wrapper.find('.time-item.selected')
		expect(selected.exists()).toBe(true)
		expect(selected.text()).toBe('09:00')
	})

	it('emits update:modelValue when a time slot is clicked', async () => {
		const wrapper = mount(KHourSelect, {
			props: {
				format: 'HH:mm',
				step: 60,
				modelValue: '10:00'
			}
		})

		const items = wrapper.findAll('.time-item')
		const targetSlot = items.find(i => i.text() === '11:00')
		expect(targetSlot).toBeDefined()

		await targetSlot!.trigger('click')
		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual(['11:00'])
	})
})

