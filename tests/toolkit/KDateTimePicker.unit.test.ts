import { describe, it, expect, vi } from 'vitest'
import { nextTick } from 'vue'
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

	describe('Keyboard Interaction', () => {
		it('focuses inner masked input, enforces mask maxlength, and forwards Backspace, Arrow, Home/End, and Enter keydowns', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KDateTimePicker, {
				attachTo: document.body,
				props: {
					format: 'YYYY-MM-DD HH:mm',
					modelValue: '2026-06-15 10:30'
				},
				attrs: {
					onKeydown
				}
			})

			const input = wrapper.find('input')
			expect(input.attributes('maxlength')).toBe('16')
			;(input.element as HTMLInputElement).focus()
			expect(document.activeElement).toBe(input.element)

			const keys = ['Backspace', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter']
			for (const key of keys) {
				await input.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(keys.length)
			expect(onKeydown.mock.calls.map(c => c[0].key)).toEqual(keys)
			expect(onKeydown.mock.calls[0][0].target).toBe(input.element)

			wrapper.unmount()
		})

		it('opens popup, navigates calendar days with Arrow keys, and updates date-time with Enter and Space', async () => {
			const wrapper = mount(KDateTimePicker, {
				attachTo: document.body,
				props: {
					format: 'YYYY-MM-DD HH:mm',
					modelValue: '2026-06-15 10:30'
				}
			})

			await wrapper.find('.KMaskTextbox').trigger('click')
			await nextTick()
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:isOpen')?.at(-1)).toEqual([true])
			const day15 = document.body.querySelector('.KCalendarMonth .day[data-day="15"]') as HTMLElement
			expect(day15).not.toBeNull()

			day15.focus()
			expect(document.activeElement).toBe(day15)

			day15.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
			await nextTick()
			const day16 = document.body.querySelector('.KCalendarMonth .day[data-day="16"]') as HTMLElement
			expect(document.activeElement).toBe(day16)

			day16.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
			await nextTick()
			await nextTick()

			expect((wrapper.find('input').element as HTMLInputElement).value).toBe('2026-06-16 10:30')
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([new Date(2026, 5, 16, 10, 30)])

			day16.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
			await nextTick()
			const day23 = document.body.querySelector('.KCalendarMonth .day[data-day="23"]') as HTMLElement
			expect(document.activeElement).toBe(day23)

			day23.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }))
			await nextTick()
			await nextTick()

			expect((wrapper.find('input').element as HTMLInputElement).value).toBe('2026-06-23 10:30')
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([new Date(2026, 5, 23, 10, 30)])

			wrapper.unmount()
		})

		it('closes open date-time popup on Escape key press', async () => {
			const wrapper = mount(KDateTimePicker, {
				attachTo: document.body,
				props: {
					format: 'YYYY-MM-DD HH:mm',
					modelValue: '2026-06-15 10:30',
					isOpen: true
				}
			})

			await nextTick()
			await nextTick()
			await nextTick()

			expect(document.body.querySelector('.datetime-picker-grid')).not.toBeNull()

			window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:isOpen')?.at(-1)).toEqual([false])
			expect(document.body.querySelector('.datetime-picker-grid')).toBeNull()

			wrapper.unmount()
		})
	})
})

