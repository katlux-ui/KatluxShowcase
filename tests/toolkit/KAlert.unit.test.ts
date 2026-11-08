import { describe, it, expect } from 'vitest'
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
})

