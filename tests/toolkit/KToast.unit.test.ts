import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KToast from '#toolkit/components/KToast/KToast.global.vue'

describe('KToast Component (Toolkit Unit Tests)', () => {
	it('mounts with role="status" for info/success and renders text and title', () => {
		const wrapper = mount(KToast, {
			props: {
				modelValue: true,
				title: 'Save Successful',
				text: 'Your changes have been saved.',
				type: 'success',
				teleport: false
			}
		})

		expect(wrapper.exists()).toBe(true)
		const toast = wrapper.find('.KToast')
		expect(toast.exists()).toBe(true)
		expect(toast.attributes('role')).toBe('status')
		expect(toast.classes()).toContain('type-success')
		expect(wrapper.find('.KToast--title').text()).toBe('Save Successful')
		expect(wrapper.find('.KToast--text').text()).toContain('Your changes have been saved.')
	})

	it('renders role="alert" when type is error or danger', () => {
		const wrapper = mount(KToast, {
			props: {
				modelValue: true,
				text: 'Payment failed',
				type: 'error',
				teleport: false
			}
		})

		const toast = wrapper.find('.KToast')
		expect(toast.attributes('role')).toBe('alert')
		expect(toast.classes()).toContain('type-error')
	})

	it('emits close event when close button is clicked', async () => {
		const wrapper = mount(KToast, {
			props: {
				modelValue: true,
				text: 'Dismissible toast',
				teleport: false
			}
		})

		const closeBtn = wrapper.find('button.close-btn')
		expect(closeBtn.exists()).toBe(true)

		await closeBtn.trigger('click')
		expect(wrapper.emitted('close') || wrapper.emitted('update:modelValue')).toBeDefined()
	})
})

