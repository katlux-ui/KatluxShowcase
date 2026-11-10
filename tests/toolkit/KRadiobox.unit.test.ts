import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KRadiobox from '#toolkit/components/KRadiobox/KRadiobox.global.vue'

describe('KRadiobox Component (Toolkit Unit Tests)', () => {
	it('mounts with role="radio" and renders label', () => {
		const wrapper = mount(KRadiobox, {
			props: {
				label: 'Option A',
				value: 'opt_a',
				modelValue: 'opt_b'
			}
		})

		expect(wrapper.exists()).toBe(true)
		const radio = wrapper.find('label.KRadiobox')
		expect(radio.exists()).toBe(true)
		expect(radio.attributes('role')).toBe('radio')
		expect(radio.attributes('aria-checked')).toBe('false')
		expect(radio.text()).toContain('Option A')
	})

	it('reflects checked state when modelValue matches value', () => {
		const wrapper = mount(KRadiobox, {
			props: {
				label: 'Active Option',
				value: 'active',
				modelValue: 'active'
			}
		})

		const radio = wrapper.find('label.KRadiobox')
		expect(radio.attributes('aria-checked')).toBe('true')
	})

	it('updates value and emits update:modelValue on click', async () => {
		const wrapper = mount(KRadiobox, {
			props: {
				label: 'Choose Me',
				value: 'choice_1',
				modelValue: 'choice_2'
			}
		})

		const radio = wrapper.find('label.KRadiobox')
		await radio.trigger('click')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual(['choice_1'])
	})

	it('selects option on keyboard Space key', async () => {
		const wrapper = mount(KRadiobox, {
			props: {
				label: 'Space Choice',
				value: 'keyboard_selected',
				modelValue: 'other'
			}
		})

		const radio = wrapper.find('label.KRadiobox')
		await radio.trigger('keydown.space')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual(['keyboard_selected'])
	})

	it('respects disabled state and prevents selection', async () => {
		const wrapper = mount(KRadiobox, {
			props: {
				label: 'Disabled Choice',
				value: 'blocked',
				modelValue: 'other',
				disabled: true
			}
		})

		const radio = wrapper.find('label.KRadiobox')
		expect(radio.attributes('aria-disabled')).toBe('true')
		const input = wrapper.find('input[type="radio"]')
		expect(input.attributes('disabled')).toBeDefined()

		await radio.trigger('click')
		expect(wrapper.emitted('update:modelValue')).toBeUndefined()
	})

	it('renders validation message when validation prop is provided', () => {
		const wrapper = mount(KRadiobox, {
			props: {
				label: 'Validated Radio',
				validation: 'error',
				validationText: 'Selection required'
			}
		})

		const valText = wrapper.find('.validation-text.is-error')
		expect(valText.exists()).toBe(true)
		expect(valText.text()).toBe('Selection required')
	})
})

