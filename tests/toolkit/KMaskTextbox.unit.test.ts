import { describe, it, expect, vi } from 'vitest'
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

	describe('Keyboard Interaction', () => {
		it('focuses inner masked input and enforces mask maxlength', () => {
			const wrapper = mount(KMaskTextbox, {
				attachTo: document.body,
				props: {
					mask: '999-999',
					modelValue: ''
				}
			})

			const input = wrapper.find('input')
			expect(input.attributes('maxlength')).toBe('7')
			;(input.element as HTMLInputElement).focus()
			expect(document.activeElement).toBe(input.element)
			wrapper.unmount()
		})

		it('forwards Backspace, Arrow, Home/End, Enter, and Escape keydown events from masked input', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KMaskTextbox, {
				props: {
					mask: '99/99/9999',
					modelValue: '12052025'
				},
				attrs: {
					onKeydown
				}
			})

			const input = wrapper.find('input')
			const keys = ['Backspace', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', 'Escape']
			for (const key of keys) {
				await input.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(keys.length)
			expect(onKeydown.mock.calls.map(c => c[0].key)).toEqual(keys)
			expect(onKeydown.mock.calls[0][0].target).toBe(input.element)
		})

		it('handles typed mask formatting, case conversion, overflow rejection, and Backspace value updates', async () => {
			const wrapper = mount(KMaskTextbox, {
				props: {
					mask: 'AA-99',
					modelValue: ''
				}
			})

			const input = wrapper.find('input')
			await input.setValue('ab12')
			expect((input.element as HTMLInputElement).value).toBe('AB-12')
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['AB12'])

			// Input exceeding mask length is rejected and retains current raw modelValue
			await input.setValue('AB-129')
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['AB12'])

			// Simulate Backspace deleting the trailing character
			await input.trigger('keydown', { key: 'Backspace' })
			await input.setValue('AB-1')
			expect((input.element as HTMLInputElement).value).toBe('AB-1')
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['AB1'])
		})

		it('clears masked input via close icon when showClear is enabled', async () => {
			const wrapper = mount(KMaskTextbox, {
				props: {
					mask: '999-999',
					modelValue: '123456',
					showClear: true
				}
			})

			const clearBtn = wrapper.find('.closeIcon')
			expect(clearBtn.exists()).toBe(true)
			expect(clearBtn.attributes('role')).toBe('button')
			await clearBtn.trigger('click')

			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([''])
			expect((wrapper.find('input').element as HTMLInputElement).value).toBe('')
		})
	})
})

