import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KTextarea from '#toolkit/components/KTextarea/KTextarea.global.vue'

describe('KTextarea Component (Toolkit Unit Tests)', () => {
	it('mounts with default props and renders textarea element', () => {
		const wrapper = mount(KTextarea, {
			props: {
				modelValue: '',
				label: 'Description',
				placeholder: 'Enter details...',
				rows: 6
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.k-input-label').text()).toBe('Description')
		const textarea = wrapper.find('textarea.KTextarea')
		expect(textarea.exists()).toBe(true)
		expect(textarea.attributes('placeholder')).toBe('Enter details...')
		expect(textarea.attributes('rows')).toBe('6')
	})

	it('emits update:modelValue on text input', async () => {
		const wrapper = mount(KTextarea, {
			props: {
				modelValue: ''
			}
		})

		const textarea = wrapper.find('textarea.KTextarea')
		await textarea.setValue('Detailed multiline feedback')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual(['Detailed multiline feedback'])
	})

	it('forwards disabled and readonly attributes to textarea', () => {
		const wrapper = mount(KTextarea, {
			props: {
				modelValue: '',
				disabled: true,
				readonly: true
			}
		})

		const textarea = wrapper.find('textarea.KTextarea')
		expect(textarea.attributes('disabled')).toBeDefined()
		expect(textarea.attributes('readonly')).toBeDefined()
	})

	it('renders validation state and text', () => {
		const wrapper = mount(KTextarea, {
			props: {
				modelValue: '',
				validation: 'warning',
				validationText: 'Approaching character limit'
			}
		})

		expect(wrapper.find('textarea.KTextarea').classes()).toContain('is-warning')
		const valText = wrapper.find('.validation-text.is-warning')
		expect(valText.exists()).toBe(true)
		expect(valText.text()).toBe('Approaching character limit')
	})
})

