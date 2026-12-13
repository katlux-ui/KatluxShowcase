import { describe, it, expect, vi } from 'vitest'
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

	describe('Keyboard Interaction', () => {
		it('allows keyboard focus on enabled textarea and blocks focus when disabled', () => {
			const enabledWrapper = mount(KTextarea, {
				attachTo: document.body,
				props: { modelValue: '' }
			})
			const enabledTextarea = enabledWrapper.find('textarea.KTextarea')
			;(enabledTextarea.element as HTMLTextAreaElement).focus()
			expect(document.activeElement).toBe(enabledTextarea.element)
			enabledWrapper.unmount()

			const disabledWrapper = mount(KTextarea, {
				attachTo: document.body,
				props: { modelValue: '', disabled: true }
			})
			const disabledTextarea = disabledWrapper.find('textarea.KTextarea')
			expect(disabledTextarea.attributes('disabled')).toBeDefined()
			;(disabledTextarea.element as HTMLTextAreaElement).focus()
			expect(document.activeElement).not.toBe(disabledTextarea.element)
			disabledWrapper.unmount()
		})

		it('preserves multiline Enter newline characters in emitted modelValue', async () => {
			const wrapper = mount(KTextarea, {
				props: { modelValue: '' }
			})

			const textarea = wrapper.find('textarea.KTextarea')
			await textarea.trigger('keydown', { key: 'Enter' })
			await textarea.setValue('First line\nSecond line\nThird line')

			expect(wrapper.emitted('update:modelValue')).toEqual([
				['First line\nSecond line\nThird line']
			])
		})

		it('forwards Arrow, Home/End, Enter, Escape, and Tab keydown events to textarea', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KTextarea, {
				props: { modelValue: 'Line 1\nLine 2' },
				attrs: { onKeydown }
			})

			const textarea = wrapper.find('textarea.KTextarea')
			const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', 'Escape', 'Tab']
			for (const key of keys) {
				await textarea.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(keys.length)
			expect(onKeydown.mock.calls.map(c => c[0].key)).toEqual(keys)
			expect(onKeydown.mock.calls[0][0].target).toBe(textarea.element)
		})
	})
})

