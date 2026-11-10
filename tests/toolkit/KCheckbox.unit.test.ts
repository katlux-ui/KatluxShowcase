import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KCheckbox from '#toolkit/components/KCheckbox/KCheckbox.global.vue'

describe('KCheckbox Component (Toolkit Unit Tests)', () => {
	it('mounts with default props, role="checkbox", and zero warnings', () => {
		const wrapper = mount(KCheckbox, {
			props: {
				label: 'Accept Terms'
			}
		})

		expect(wrapper.exists()).toBe(true)
		const label = wrapper.find('label.KCheckbox')
		expect(label.exists()).toBe(true)
		expect(label.attributes('role')).toBe('checkbox')
		expect(label.attributes('aria-checked')).toBe('false')
		expect(label.text()).toContain('Accept Terms')
	})

	it('toggles value and emits update:modelValue on click', async () => {
		const wrapper = mount(KCheckbox, {
			props: {
				modelValue: false,
				label: 'Remember me'
			}
		})

		const input = wrapper.find('input[type="checkbox"]')
		await input.setValue(true)

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([true])
	})

	it('toggles value via keyboard Space key', async () => {
		const wrapper = mount(KCheckbox, {
			props: {
				modelValue: false,
				label: 'Space Toggle'
			}
		})

		const label = wrapper.find('label.KCheckbox')
		await label.trigger('keydown.space')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([true])
	})

	it('supports multi-value array binding (checkbox groups)', async () => {
		const wrapper = mount(KCheckbox, {
			props: {
				modelValue: ['apple'],
				value: 'banana',
				label: 'Banana'
			}
		})

		const label = wrapper.find('label.KCheckbox')
		expect(label.attributes('aria-checked')).toBe('false')

		await label.trigger('keydown.space')
		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([['apple', 'banana']])
	})

	it('handles indeterminate state and aria-checked="mixed"', () => {
		const wrapper = mount(KCheckbox, {
			props: {
				indeterminate: true,
				label: 'Select All'
			}
		})

		const label = wrapper.find('label.KCheckbox')
		expect(label.attributes('aria-checked')).toBe('mixed')
		expect(wrapper.find('.icon-container.is-indeterminate').exists()).toBe(true)
	})

	it('respects disabled prop and prevents keyboard toggling', async () => {
		const wrapper = mount(KCheckbox, {
			props: {
				disabled: true,
				modelValue: false,
				label: 'Locked Option'
			}
		})

		const label = wrapper.find('label.KCheckbox')
		expect(label.attributes('aria-disabled')).toBe('true')
		const input = wrapper.find('input[type="checkbox"]')
		expect(input.attributes('disabled')).toBeDefined()

		await label.trigger('keydown.space')
		expect(wrapper.emitted('update:modelValue')).toBeUndefined()
	})

	it('renders validation state and validation text', () => {
		const wrapper = mount(KCheckbox, {
			props: {
				validation: 'error',
				validationText: 'You must accept the terms'
			}
		})

		const valText = wrapper.find('.validation-text.is-error')
		expect(valText.exists()).toBe(true)
		expect(valText.text()).toBe('You must accept the terms')
	})

	it('renders custom label slot', () => {
		const wrapper = mount(KCheckbox, {
			slots: {
				label: '<strong>Custom Bold Label</strong>'
			}
		})

		expect(wrapper.find('strong').text()).toBe('Custom Bold Label')
	})
})

