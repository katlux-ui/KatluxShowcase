import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import KSlider from '#toolkit/components/KSlider/KSlider.global.vue'

describe('KSlider Component (Toolkit Unit Tests)', () => {
	it('mounts with default props and renders range input', () => {
		const wrapper = mount(KSlider, {
			props: {
				label: 'Volume',
				modelValue: 50,
				min: 0,
				max: 100,
				step: 5
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.KSlider').exists()).toBe(true)
		expect(wrapper.find('.k-input-label').text()).toBe('Volume')
		const input = wrapper.find('input[type="range"]')
		expect(input.exists()).toBe(true)
		expect(input.attributes('min')).toBe('0')
		expect(input.attributes('max')).toBe('100')
		expect(input.attributes('step')).toBe('5')
		expect((input.element as HTMLInputElement).value).toBe('50')
	})

	it('emits update:modelValue when slider input value changes', async () => {
		const wrapper = mount(KSlider, {
			props: {
				modelValue: 20,
				min: 0,
				max: 100
			}
		})

		const input = wrapper.find('input[type="range"]')
		await input.setValue('75')

		expect(wrapper.emitted('update:modelValue') || wrapper.emitted('update:value')).toBeDefined()
	})

	it('respects disabled prop and disables input element', () => {
		const wrapper = mount(KSlider, {
			props: {
				modelValue: 10,
				disabled: true
			}
		})

		expect(wrapper.find('.KSlider').classes()).toContain('disabled')
		const input = wrapper.find('input[type="range"]')
		expect(input.attributes('disabled')).toBeDefined()
	})

	describe('Keyboard Interaction', () => {
		it('focuses enabled range input and blocks focus when disabled', () => {
			const enabledWrapper = mount(KSlider, {
				attachTo: document.body,
				props: {
					modelValue: 40,
					min: 0,
					max: 100,
					step: 5
				}
			})
			const enabledInput = enabledWrapper.find('input[type="range"]')
			;(enabledInput.element as HTMLInputElement).focus()
			expect(document.activeElement).toBe(enabledInput.element)
			enabledWrapper.unmount()

			const disabledWrapper = mount(KSlider, {
				attachTo: document.body,
				props: {
					modelValue: 40,
					disabled: true
				}
			})
			const disabledInput = disabledWrapper.find('input[type="range"]')
			expect(disabledInput.attributes('disabled')).toBeDefined()
			;(disabledInput.element as HTMLInputElement).focus()
			expect(document.activeElement).not.toBe(disabledInput.element)
			disabledWrapper.unmount()
		})

		it('forwards Arrow, Home, and End keydown events on range slider input', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KSlider, {
				props: {
					modelValue: 50,
					min: 0,
					max: 100,
					step: 10
				},
				attrs: {
					onKeydown
				}
			})

			const input = wrapper.find('input[type="range"]')
			const keys = ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'Home', 'End']
			for (const key of keys) {
				await input.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(keys.length)
			expect(onKeydown.mock.calls.map(c => c[0].key)).toEqual(keys)
			expect(onKeydown.mock.calls[0][0].target).toBe(input.element)
		})

		it('clamps range updates within min/max bounds and preserves fractional step values', async () => {
			const wrapper = mount(KSlider, {
				props: {
					modelValue: 5,
					min: 0,
					max: 10,
					step: 0.5
				}
			})

			const input = wrapper.find('input[type="range"]')
			await input.setValue('5.5')
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([5.5])
			expect(wrapper.emitted('update:value')?.at(-1)).toEqual([5.5])

			await input.setValue('15')
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([10])

			await input.setValue('-4')
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([0])
		})
	})
})
