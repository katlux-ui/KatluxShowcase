import { describe, it, expect } from 'vitest'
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
})
