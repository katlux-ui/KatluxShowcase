import { describe, it, expect, vi } from 'vitest'
import { nextTick } from 'vue'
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

	describe('Keyboard Interaction', () => {
		it('focuses inner masked input, enforces mask maxlength, and forwards Backspace, Arrow, Home/End, Enter, and Escape keydowns', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KHourPicker, {
				attachTo: document.body,
				props: {
					format: 'HH:mm',
					modelValue: '09:30'
				},
				attrs: {
					onKeydown
				}
			})

			const input = wrapper.find('input')
			expect(input.attributes('maxlength')).toBe('5')
			;(input.element as HTMLInputElement).focus()
			expect(document.activeElement).toBe(input.element)

			const keys = ['Backspace', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', 'Escape']
			for (const key of keys) {
				await input.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(keys.length)
			expect(onKeydown.mock.calls.map(c => c[0].key)).toEqual(keys)
			expect(onKeydown.mock.calls[0][0].target).toBe(input.element)

			wrapper.unmount()
		})

		it('exposes accessible clear button role when showClear is enabled', () => {
			const wrapper = mount(KHourPicker, {
				props: {
					format: 'HH:mm',
					modelValue: '14:30',
					showClear: true
				}
			})

			const clearBtn = wrapper.find('.closeIcon')
			expect(clearBtn.exists()).toBe(true)
			expect(clearBtn.attributes('role')).toBe('button')
		})

		it('opens time dropdown on click, closes it on Escape, and blocks opening when disabled', async () => {
			const disabledWrapper = mount(KHourPicker, {
				attachTo: document.body,
				props: {
					format: 'HH:mm',
					disabled: true
				}
			})

			await disabledWrapper.find('.KMaskTextbox').trigger('click')
			await nextTick()
			await nextTick()
			await nextTick()
			expect(disabledWrapper.emitted('update:isOpen')).toBeUndefined()
			expect(document.body.querySelector('.KHourSelect')).toBeNull()
			disabledWrapper.unmount()

			const wrapper = mount(KHourPicker, {
				attachTo: document.body,
				props: {
					format: 'HH:mm',
					modelValue: '10:00'
				}
			})

			await wrapper.find('.KMaskTextbox').trigger('click')
			await nextTick()
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:isOpen')?.at(-1)).toEqual([true])
			expect(document.body.querySelector('.KHourSelect')).not.toBeNull()

			window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:isOpen')?.at(-1)).toEqual([false])
			expect(document.body.querySelector('.KHourSelect')).toBeNull()

			wrapper.unmount()
		})
	})
})

