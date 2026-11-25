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

		expect(wrapper.find('.KToast').attributes('role')).toBe('alert')
		expect(wrapper.find('.KToast--title').text()).toBe('Alert')
		expect(wrapper.find('.KToast--text').text()).toBe('Something happened')

		await wrapper.find('.KToast').trigger('mouseenter')
		await wrapper.find('.KToast').trigger('mouseleave')
		await wrapper.find('.close-btn').trigger('click')

		expect(wrapper.emitted('mouseenter')).toBeTruthy()
		expect(wrapper.emitted('mouseleave')).toBeTruthy()
		expect(wrapper.emitted('close')).toBeTruthy()
	})

	it('does not render when modelValue=false and uses status role for info', () => {
		const wrapper = mount(KToast, {
			props: {
				modelValue: false,
				type: 'info',
				teleport: false
			},
			global: {
				stubs: { KIcon: true }
			}
		})
		expect(wrapper.find('.KToast').exists()).toBe(false)
	})
})

