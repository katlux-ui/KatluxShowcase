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

	describe('Keyboard Interaction', () => {
		it('focuses close button when mounted inline or teleported to body', () => {
			const inlineWrapper = mount(KToast, {
				props: {
					modelValue: true,
					text: 'Inline toast',
					teleport: false,
					timeout: 0
				},
				attachTo: document.body
			})

			const inlineCloseBtn = inlineWrapper.find('button.close-btn')
			expect(inlineCloseBtn.exists()).toBe(true)
			expect(inlineCloseBtn.attributes('aria-label')).toBe('Close notification')
			;(inlineCloseBtn.element as HTMLButtonElement).focus()
			expect(document.activeElement).toBe(inlineCloseBtn.element)
			inlineWrapper.unmount()

			const teleportedWrapper = mount(KToast, {
				props: {
					modelValue: true,
					text: 'Teleported toast',
					teleport: true,
					timeout: 0
				},
				attachTo: document.body
			})

			const teleportedCloseBtn = document.body.querySelector('.KToast button.close-btn') as HTMLButtonElement | null
			expect(teleportedCloseBtn).not.toBeNull()
			teleportedCloseBtn!.focus()
			expect(document.activeElement).toBe(teleportedCloseBtn)
			teleportedWrapper.unmount()
		})

		it('does not dismiss on synthetic Enter, Space, or Escape keydown alone and closes on button click', async () => {
			const wrapper = mount(KToast, {
				props: {
					modelValue: true,
					text: 'Keyboard dismiss check',
					teleport: false,
					timeout: 0
				}
			})

			const toast = wrapper.find('.KToast')
			const closeBtn = wrapper.find('button.close-btn')
			for (const key of ['Enter', ' ', 'Escape']) {
				await closeBtn.trigger('keydown', { key })
				await toast.trigger('keydown', { key })
			}

			expect(wrapper.emitted('close')).toBeUndefined()
			expect(wrapper.emitted('update:modelValue')).toBeUndefined()
			expect(wrapper.find('.KToast').exists()).toBe(true)

			await closeBtn.trigger('click')
			expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([false])
			expect(wrapper.emitted('close')).toHaveLength(1)
		})
	})
})

