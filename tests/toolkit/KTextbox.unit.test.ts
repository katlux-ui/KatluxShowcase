import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KTextbox from '#toolkit/components/KTextbox/KTextbox.global.vue'

describe('KTextbox Component (Toolkit Unit Tests)', () => {
	it('mounts with default props and renders input field', () => {
		const wrapper = mount(KTextbox, {
			props: {
				label: 'Username',
				placeholder: 'Enter username'
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.KTextbox').exists()).toBe(true)
		expect(wrapper.find('.k-input-label').text()).toBe('Username')
		const input = wrapper.find('input')
		expect(input.exists()).toBe(true)
		expect(input.attributes('placeholder')).toBe('Enter username')
		expect(input.attributes('type')).toBe('text')
	})

	it('supports various input types (password, email, number)', () => {
		const types = ['password', 'email', 'number'] as const
		for (const type of types) {
			const wrapper = mount(KTextbox, {
				props: { type }
			})
			expect(wrapper.find('input').attributes('type')).toBe(type)
		}
	})

	it('emits update:modelValue on text input', async () => {
		const wrapper = mount(KTextbox, {
			props: {
				modelValue: ''
			}
		})

		const input = wrapper.find('input')
		await input.setValue('hello world')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual(['hello world'])
	})

	it('renders clear icon and clears text on click', async () => {
		const wrapper = mount(KTextbox, {
			props: {
				modelValue: 'Some text',
				showClear: true
			}
		})

		const clearBtn = wrapper.find('.closeIcon')
		expect(clearBtn.exists()).toBe(true)
		expect(clearBtn.attributes('role')).toBe('button')

		await clearBtn.trigger('click')
		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([''])
	})

	it('forwards disabled and readonly attributes', () => {
		const wrapper = mount(KTextbox, {
			props: {
				disabled: true,
				readonly: true
			}
		})

		const input = wrapper.find('input')
		expect(input.attributes('disabled')).toBeDefined()
		expect(input.attributes('readonly')).toBeDefined()
	})

	it('renders validation state and message', () => {
		const wrapper = mount(KTextbox, {
			props: {
				validation: 'error',
				validationText: 'Username is taken'
			}
		})

		expect(wrapper.find('.KTextbox').classes()).toContain('is-error')
		const valText = wrapper.find('.validation-text.is-error')
		expect(valText.exists()).toBe(true)
		expect(valText.text()).toBe('Username is taken')
	})

	it('renders inline KLoader inside .KTextbox when loading is true and omits it when false', async () => {
		const wrapper = mount(KTextbox, {
			props: {
				modelValue: 'admin',
				showClear: true,
				loading: true
			}
		})

		const textbox = wrapper.find('.KTextbox')
		expect(textbox.classes()).toContain('is-loading')
		expect(wrapper.find('input').attributes('aria-busy')).toBe('true')
		const loader = textbox.find('.KLoader.is-loading')
		expect(loader.exists()).toBe(true)
		expect(loader.classes()).toContain('is-small')
		// Clear icon remains accessible alongside inline loader
		expect(textbox.find('.closeIcon').exists()).toBe(true)

		await wrapper.setProps({ loading: false })
		expect(textbox.classes()).not.toContain('is-loading')
		expect(wrapper.find('input').attributes('aria-busy')).toBeUndefined()
		expect(textbox.find('.KLoader').exists()).toBe(false)
	})
})
