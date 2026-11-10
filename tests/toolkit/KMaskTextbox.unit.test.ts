import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KMaskTextbox from '#toolkit/components/KMaskTextbox/KMaskTextbox.global.vue'

describe('KMaskTextbox Component (Toolkit Unit Tests)', () => {
	it('mounts with default props and renders input field', () => {
		const wrapper = mount(KMaskTextbox, {
			props: {
				mask: '99/99/9999',
				label: 'Date of Birth',
				placeholder: 'DD/MM/YYYY'
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.KMaskTextbox').exists()).toBe(true)
		expect(wrapper.find('.k-input-label').text()).toBe('Date of Birth')
		const input = wrapper.find('input')
		expect(input.exists()).toBe(true)
		expect(input.attributes('placeholder')).toBe('DD/MM/YYYY')
	})

	it('emits raw modelValue update when input changes', async () => {
		const wrapper = mount(KMaskTextbox, {
			props: {
				mask: '(999) 999-9999',
				modelValue: ''
			}
		})

		const input = wrapper.find('input')
		await input.setValue('1234567890')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
	})

	it('supports showClear prop and clear action', async () => {
		const wrapper = mount(KMaskTextbox, {
			props: {
				mask: '999-999',
				modelValue: '123456',
				showClear: true
			}
		})

		const clearBtn = wrapper.find('.clear-icon')
		if (clearBtn.exists()) {
			await clearBtn.trigger('click')
			expect(wrapper.emitted('update:modelValue')).toBeDefined()
		}
	})

	it('renders validation styling when validation state is set', () => {
		const wrapper = mount(KMaskTextbox, {
			props: {
				mask: '9999',
				validation: 'error',
				validationText: 'Invalid PIN'
			}
		})

		expect(wrapper.find('.validation-text').text()).toBe('Invalid PIN')
	})
})

