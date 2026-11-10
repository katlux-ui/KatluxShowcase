import { describe, it, expect } from 'vitest'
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
})
