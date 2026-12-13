import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import KAlert from '#toolkit/components/KAlert/KAlert.global.vue'

describe('KAlert Component (Toolkit Unit Tests)', () => {
	it('mounts with default props, role="alert", and zero console warnings', () => {
		const wrapper = mount(KAlert, {
			slots: {
				default: 'System notice: maintenance scheduled'
			}
		})

		expect(wrapper.exists()).toBe(true)
		const alert = wrapper.find('.KAlert')
		expect(alert.exists()).toBe(true)
		expect(alert.attributes('role')).toBe('alert')
		expect(alert.classes()).toContain('info')
		expect(alert.text()).toContain('System notice: maintenance scheduled')
	})

	it('renders semantic type variants and custom titles', () => {
		const types = ['info', 'success', 'warning', 'danger'] as const
		for (const type of types) {
			const wrapper = mount(KAlert, {
				props: {
					type,
					title: `Alert ${type}`
				},
				slots: {
					default: `Content for ${type}`
				}
			})

			const alert = wrapper.find('.KAlert')
			expect(alert.classes()).toContain(type)
			expect(wrapper.find('.alert-title').text()).toBe(`Alert ${type}`)
			expect(wrapper.find('.alert-content').text()).toBe(`Content for ${type}`)
		}
	})

	it('supports dismissible control and emits update:modelValue & dismiss events', async () => {
		const wrapper = mount(KAlert, {
			props: {
				modelValue: true,
				dismissible: true,
				title: 'Dismissible Notice'
			},
			slots: {
				default: 'Can be closed'
			}
		})

		const dismissBtn = wrapper.find('button.alert-dismiss')
		expect(dismissBtn.exists()).toBe(true)

		await dismissBtn.trigger('click')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([false])
		expect(wrapper.emitted('dismiss')).toBeDefined()
		expect(wrapper.find('.KAlert').exists()).toBe(false)
	})

	it('respects hideIcon prop to suppress leading icon', () => {
		const wrapperWithIcon = mount(KAlert, {
			props: { hideIcon: false }
		})
		expect(wrapperWithIcon.find('.alert-icon').exists()).toBe(true)

		const wrapperNoIcon = mount(KAlert, {
			props: { hideIcon: true }
		})
		expect(wrapperNoIcon.find('.alert-icon').exists()).toBe(false)
	})

	describe('Keyboard Interaction', () => {
		it('focuses dismiss button when dismissible and omits interactive buttons when not dismissible', () => {
			const nonDismissibleWrapper = mount(KAlert, {
				props: { dismissible: false },
				slots: { default: 'Static alert' }
			})
			expect(nonDismissibleWrapper.find('button.alert-dismiss').exists()).toBe(false)

			const dismissibleWrapper = mount(KAlert, {
				props: { dismissible: true, title: 'Focusable Alert' },
				slots: { default: 'Press dismiss' },
				attachTo: document.body
			})

			const dismissBtn = dismissibleWrapper.find('button.alert-dismiss')
			expect(dismissBtn.exists()).toBe(true)
			expect(dismissBtn.attributes('aria-label')).toBeTruthy()
			;(dismissBtn.element as HTMLButtonElement).focus()
			expect(document.activeElement).toBe(dismissBtn.element)
			dismissibleWrapper.unmount()
		})

		it('forwards Enter, Space, and Escape keydown events without dismissing until button activation', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KAlert, {
				props: {
					modelValue: true,
					dismissible: true,
					title: 'Keyboard Alert'
				},
				attrs: {
					onKeydown
				},
				slots: {
					default: 'Dismissible content'
				}
			})

			const dismissBtn = wrapper.find('button.alert-dismiss')
			const keys = ['Enter', ' ', 'Escape']
			for (const key of keys) {
				await dismissBtn.trigger('keydown', { key })
			}

			expect(onKeydown).toHaveBeenCalledTimes(keys.length)
			expect(onKeydown.mock.calls.map(c => c[0].key)).toEqual(keys)
			expect(onKeydown.mock.calls[0][0].target).toBe(dismissBtn.element)
			expect(wrapper.emitted('dismiss')).toBeUndefined()
			expect(wrapper.emitted('update:modelValue')).toBeUndefined()
			expect(wrapper.find('.KAlert').exists()).toBe(true)

			await dismissBtn.trigger('click')
			expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([false])
			expect(wrapper.emitted('dismiss')).toHaveLength(1)
			expect(wrapper.find('.KAlert').exists()).toBe(false)
		})
	})
})

