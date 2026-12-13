import { describe, it, expect, vi } from 'vitest'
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

	describe('Keyboard Interaction', () => {
		it('forwards Arrow, Home/End, Enter, Space, and Escape keydown events from time items', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KHourSelect, {
				props: {
					format: 'HH:mm',
					step: 60,
					modelValue: '10:00'
				},
				attrs: {
					onKeydown
				}
			})

			const firstSlot = wrapper.find('.time-item')
			expect(firstSlot.exists()).toBe(true)

			const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ', 'Escape']
			for (const key of keys) {
				await firstSlot.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(keys.length)
			expect(onKeydown.mock.calls.map(c => c[0].key)).toEqual(keys)
			expect(onKeydown.mock.calls[0][0].target).toBe(firstSlot.element)
		})

		it('does not select time slots on keydown alone when only click handlers are attached', async () => {
			const wrapper = mount(KHourSelect, {
				props: {
					format: 'HH:mm',
					step: 60,
					modelValue: '10:00'
				}
			})

			const items = wrapper.findAll('.time-item')
			const slot11 = items.find(i => i.text() === '11:00')
			expect(slot11).toBeDefined()

			await slot11!.trigger('keydown', { key: 'Enter' })
			await slot11!.trigger('keydown', { key: ' ' })
			await slot11!.trigger('keydown', { key: 'ArrowDown' })

			expect(wrapper.emitted('update:modelValue')).toBeUndefined()
			expect(wrapper.find('.time-item.selected').text()).toBe('10:00')

			await slot11!.trigger('click')
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['11:00'])
		})
	})
})

