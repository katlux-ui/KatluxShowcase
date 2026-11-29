import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KToast from '../../../src/runtime/presets/default/components/KToast/KToast.vue'

describe('KToast.vue branch coverage', () => {
	it('renders with modelValue=true, title, text, and emits close/mouseenter/mouseleave', async () => {
		const wrapper = mount(KToast, {
			props: {
				modelValue: true,
				title: 'Alert',
				text: 'Something happened',
				type: 'error',
				teleport: false
			},
			global: {
				stubs: {
					KIcon: true
				}
			}
		})

		const toast = wrapper.find('.KToast')
		expect(toast.attributes('role')).toBe('alert')
		expect(toast.classes()).toContain('type-error')
		expect(toast.classes()).not.toContain('is-fixed')
		expect(wrapper.find('.KToast--title').text()).toBe('Alert')
		expect(wrapper.find('.KToast--text').text()).toBe('Something happened')

		await toast.trigger('mouseenter')
		await toast.trigger('mouseleave')
		await wrapper.find('.close-btn').trigger('click')

		expect(wrapper.emitted('mouseenter')).toHaveLength(1)
		expect(wrapper.emitted('mouseenter')?.[0]?.[0]).toBeInstanceOf(Event)
		expect(wrapper.emitted('mouseleave')).toHaveLength(1)
		expect(wrapper.emitted('mouseleave')?.[0]?.[0]).toBeInstanceOf(Event)
		expect(wrapper.emitted('close')).toHaveLength(1)
	})

	it('does not render when modelValue=false, renders status role for info, and alert role for danger', async () => {
		const wrapper = mount(KToast, {
			props: {
				modelValue: false,
				type: 'info',
				teleport: false
			},
			slots: {
				default: 'Custom slot message'
			},
			global: {
				stubs: { KIcon: true }
			}
		})
		expect(wrapper.find('.KToast').exists()).toBe(false)

		await wrapper.setProps({ modelValue: true })
		const infoToast = wrapper.find('.KToast')
		expect(infoToast.exists()).toBe(true)
		expect(infoToast.attributes('role')).toBe('status')
		expect(infoToast.classes()).toContain('type-info')
		expect(wrapper.find('.KToast--title').exists()).toBe(false)
		expect(wrapper.find('.KToast--text').text()).toBe('Custom slot message')

		await wrapper.setProps({ type: 'danger' })
		expect(wrapper.find('.KToast').attributes('role')).toBe('alert')
		expect(wrapper.find('.KToast').classes()).toContain('type-danger')
	})
})

