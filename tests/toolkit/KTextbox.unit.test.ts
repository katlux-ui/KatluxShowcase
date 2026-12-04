import { describe, it, expect, vi } from 'vitest'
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

	describe('Keyboard Interaction', () => {
		it('focuses inner input via exposed focus() and associates label for attribute with input id', () => {
			const wrapper = mount(KTextbox, {
				attachTo: document.body,
				props: {
					label: 'Email',
					modelValue: ''
				}
			})

			const label = wrapper.find('label.k-input-label')
			const input = wrapper.find('input')
			expect(label.attributes('for')).toBe(input.attributes('id'))

			;(wrapper.vm as { focus: () => void }).focus()
			expect(document.activeElement).toBe(input.element)
			wrapper.unmount()
		})

		it('prevents focus on disabled input', () => {
			const wrapper = mount(KTextbox, {
				attachTo: document.body,
				props: {
					modelValue: 'locked',
					disabled: true
				}
			})

			const input = wrapper.find('input')
			expect(input.attributes('disabled')).toBeDefined()
			;(wrapper.vm as { focus: () => void }).focus()
			expect(document.activeElement).not.toBe(input.element)
			wrapper.unmount()
		})

		it('forwards Enter, Escape, Arrow, and Home/End keydown events directly to the input element', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KTextbox, {
				props: {
					modelValue: 'hello'
				},
				attrs: {
					onKeydown
				}
			})

			const input = wrapper.find('input')
			for (const key of ['Enter', 'Escape', 'ArrowLeft', 'ArrowRight', 'Home', 'End']) {
				await input.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(6)
			expect(onKeydown.mock.calls.map(c => c[0].key)).toEqual([
				'Enter',
				'Escape',
				'ArrowLeft',
				'ArrowRight',
				'Home',
				'End'
			])
			expect(onKeydown.mock.calls[0][0].target).toBe(input.element)
		})

		it('allows focus and navigation keys on readonly input without emitting value edits', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KTextbox, {
				attachTo: document.body,
				props: {
					modelValue: 'readonly-text',
					readonly: true
				},
				attrs: {
					onKeydown
				}
			})

			const input = wrapper.find('input')
			;(wrapper.vm as { focus: () => void }).focus()
			expect(document.activeElement).toBe(input.element)

			await input.trigger('keydown', { key: 'Home' })
			await input.trigger('keydown', { key: 'End' })
			expect(onKeydown).toHaveBeenCalledTimes(2)
			expect(wrapper.emitted('update:modelValue')).toBeUndefined()
			wrapper.unmount()
		})
	})
})
