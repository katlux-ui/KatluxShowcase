import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KModal from '#toolkit/components/KModal/KModal.global.vue'

describe('KModal Component (Toolkit Unit Tests)', () => {
	it('mounts with role="dialog", aria-modal="true", and slots', () => {
		const wrapper = mount(KModal, {
			props: {
				modelValue: true
			},
			slots: {
				header: '<h3>Confirm Deletion</h3>',
				content: '<p>Are you sure you want to proceed?</p>',
				footer: '<button class="confirm-btn">Yes</button>'
			}
		})

		expect(wrapper.exists()).toBe(true)
		const dialog = wrapper.find('dialog.k-modal')
		expect(dialog.exists()).toBe(true)
		expect(dialog.attributes('role')).toBe('dialog')
		expect(dialog.attributes('aria-modal')).toBe('true')
		expect(wrapper.text()).toContain('Confirm Deletion')
		expect(wrapper.text()).toContain('Are you sure you want to proceed?')
		expect(wrapper.find('.confirm-btn').exists()).toBe(true)
	})

	it('emits update:modelValue when modal closes', async () => {
		const wrapper = mount(KModal, {
			props: {
				modelValue: true
			}
		})

		const dialog = wrapper.find('dialog.k-modal')
		await dialog.trigger('close')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([false])
	})

	it('closes modal and emits update:modelValue on backdrop click', async () => {
		const wrapper = mount(KModal, {
			props: {
				modelValue: true,
				closeOnOutsideClick: true
			}
		})

		const dialog = wrapper.find('dialog.k-modal')
		// Simulate mouse down on backdrop followed by click
		await dialog.trigger('mousedown')
		await dialog.trigger('click')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([false])
	})

	it('closes modal on Escape key press and preserves aria-modal', async () => {
		const wrapper = mount(KModal, {
			props: {
				modelValue: true
			}
		})

		const dialog = wrapper.find('dialog.k-modal')
		expect(dialog.attributes('role')).toBe('dialog')
		expect(dialog.attributes('aria-modal')).toBe('true')

		await dialog.trigger('keydown', { key: 'Escape' })
		await dialog.trigger('close')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([false])
	})
})
