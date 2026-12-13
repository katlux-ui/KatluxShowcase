import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import KRangeSlider from '#toolkit/components/KRangeSlider/KRangeSlider.global.vue'

describe('KRangeSlider Component (Toolkit Unit Tests)', () => {
	it('mounts with min/max range values and renders both range thumbs', () => {
		const wrapper = mount(KRangeSlider, {
			props: {
				label: 'Price Range',
				modelValue: [20, 80],
				min: 0,
				max: 100,
				step: 1
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.KRangeSlider').exists()).toBe(true)
		expect(wrapper.find('.k-input-label').text()).toBe('Price Range')
		const minInput = wrapper.find('input.slider-min')
		const maxInput = wrapper.find('input.slider-max')
		expect(minInput.exists()).toBe(true)
		expect(maxInput.exists()).toBe(true)
		expect((minInput.element as HTMLInputElement).value).toBe('20')
		expect((maxInput.element as HTMLInputElement).value).toBe('80')
	})

	it('emits update when min thumb moves', async () => {
		const wrapper = mount(KRangeSlider, {
			props: {
				modelValue: [10, 90],
				min: 0,
				max: 100
			}
		})

		const minInput = wrapper.find('input.slider-min')
		await minInput.setValue('30')

		expect(wrapper.emitted('update:modelValue') || wrapper.emitted('update:minValue')).toBeDefined()
	})

	it('respects disabled prop and disables both inputs', () => {
		const wrapper = mount(KRangeSlider, {
			props: {
				modelValue: [20, 50],
				disabled: true
			}
		})

		expect(wrapper.find('.KRangeSlider').classes()).toContain('disabled')
		expect(wrapper.find('input.slider-min').attributes('disabled')).toBeDefined()
		expect(wrapper.find('input.slider-max').attributes('disabled')).toBeDefined()
	})

	describe('Keyboard Interaction', () => {
		it('focuses both min and max range thumbs independently and prevents focus when disabled', () => {
			const enabledWrapper = mount(KRangeSlider, {
				attachTo: document.body,
				props: {
					modelValue: [20, 80],
					min: 0,
					max: 100,
					step: 5
				}
			})

			const minInput = enabledWrapper.find('input.slider-min')
			const maxInput = enabledWrapper.find('input.slider-max')
			;(minInput.element as HTMLInputElement).focus()
			expect(document.activeElement).toBe(minInput.element)

			;(maxInput.element as HTMLInputElement).focus()
			expect(document.activeElement).toBe(maxInput.element)
			enabledWrapper.unmount()

			const disabledWrapper = mount(KRangeSlider, {
				attachTo: document.body,
				props: {
					modelValue: [20, 80],
					disabled: true
				}
			})
			const disabledMin = disabledWrapper.find('input.slider-min')
			const disabledMax = disabledWrapper.find('input.slider-max')
			;(disabledMin.element as HTMLInputElement).focus()
			expect(document.activeElement).not.toBe(disabledMin.element)
			;(disabledMax.element as HTMLInputElement).focus()
			expect(document.activeElement).not.toBe(disabledMax.element)
			disabledWrapper.unmount()
		})

		it('forwards Arrow, Home, and End keydown events from both min and max thumbs', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KRangeSlider, {
				props: {
					modelValue: [25, 75],
					min: 0,
					max: 100,
					step: 5
				},
				attrs: {
					onKeydown
				}
			})

			const minInput = wrapper.find('input.slider-min')
			const maxInput = wrapper.find('input.slider-max')
			const keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End']

			for (const key of keys) {
				await minInput.trigger('keydown', { key })
			}
			for (const key of keys) {
				await maxInput.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(keys.length * 2)
			expect(onKeydown.mock.calls[0][0].target).toBe(minInput.element)
			expect(onKeydown.mock.calls[keys.length][0].target).toBe(maxInput.element)
		})

		it('enforces crossover guards so min thumb cannot exceed max and max thumb cannot drop below min', async () => {
			const wrapper = mount(KRangeSlider, {
				props: {
					modelValue: [30, 70],
					min: 0,
					max: 100
				}
			})

			const minInput = wrapper.find('input.slider-min')
			const maxInput = wrapper.find('input.slider-max')

			// Attempt to move min above currentMaxValue (70) -> ignored
			await minInput.setValue('85')
			expect(wrapper.emitted('update:minValue')).toBeUndefined()

			// Valid min update <= currentMaxValue
			await minInput.setValue('45')
			expect(wrapper.emitted('update:minValue')?.at(-1)).toEqual([45])
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[45, 70]])

			// Attempt to move max below currentMinValue -> ignored
			await wrapper.setProps({ modelValue: [45, 70] })
			await maxInput.setValue('20')
			expect(wrapper.emitted('update:maxValue')).toBeUndefined()

			// Valid max update >= currentMinValue
			await maxInput.setValue('90')
			expect(wrapper.emitted('update:maxValue')?.at(-1)).toEqual([90])
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([[45, 90]])
		})
	})
})
