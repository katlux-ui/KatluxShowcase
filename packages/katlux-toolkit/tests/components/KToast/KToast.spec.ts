import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KToast from '../../../src/runtime/presets/default/components/KToast/KToast.vue'

describe('KToast.vue — branch coverage', () => {
	it('renders when modelValue is true, supports title, text, type, teleport, and events', async () => {
		const wrapper = mount(KToast, {
			props: {
				modelValue: true,
				text: 'Saved!',
				title: 'Success',
				type: 'error',
				teleport: false,
			},
			global: {
				stubs: { KIcon: true },
			},
		})

		const toast = wrapper.find('.KToast')
		expect(toast.exists()).toBe(true)
		expect(toast.attributes('role')).toBe('alert')
		expect(wrapper.find('.KToast--title').text()).toBe('Success')
		expect(wrapper.find('.KToast--text').text()).toBe('Saved!')

		await toast.trigger('mouseenter')
		await toast.trigger('mouseleave')
		await wrapper.find('.close-btn').trigger('click')
		expect(wrapper.emitted('mouseenter')).toBeTruthy()
		expect(wrapper.emitted('mouseleave')).toBeTruthy()
		expect(wrapper.emitted('close')).toBeTruthy()
	})

	it('handles modelValue=false, danger/info types, and missing title', () => {
		const hidden = mount(KToast, {
			props: { modelValue: false, text: 'Hidden' },
			global: { stubs: { KIcon: true } },
		})
		expect(hidden.find('.KToast').exists()).toBe(false)

		const info = mount(KToast, {
			props: { modelValue: true, text: 'Info', type: 'info', teleport: false },
			global: { stubs: { KIcon: true } },
		})
		expect(info.find('.KToast').attributes('role')).toBe('status')
		expect(info.find('.KToast--title').exists()).toBe(false)

		const danger = mount(KToast, {
			props: { modelValue: true, text: 'Danger', type: 'danger', teleport: false },
			global: { stubs: { KIcon: true } },
		})
		expect(danger.find('.KToast').attributes('role')).toBe('alert')
	})
})

