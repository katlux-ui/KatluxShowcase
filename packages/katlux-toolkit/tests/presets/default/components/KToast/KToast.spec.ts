import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KToast from '#toolkit/presets/default/components/KToast/KToast.vue'

describe('KToast.vue', () => {
	const global = {
		stubs: {
			KIcon: true,
			Teleport: true
		}
	}

	it('renders alert role for error/danger and status for info', () => {
		const w1 = mount(KToast, {
			props: { modelValue: true, type: 'error', title: 'Err', text: 'Failed', teleport: true },
			global
		})
		expect(w1.find('[role="alert"]').exists()).toBe(true)
		expect(w1.find('.KToast--title').text()).toBe('Err')

		const w2 = mount(KToast, {
			props: { modelValue: true, type: 'info', text: 'Ok', teleport: false },
			global
		})
		expect(w2.find('[role="status"]').exists()).toBe(true)
		expect(w2.find('.KToast--title').exists()).toBe(false)
	})

	it('does not render when modelValue is false and emits close/mouse events', async () => {
		const wHidden = mount(KToast, { props: { modelValue: false }, global })
		expect(wHidden.find('.KToast').exists()).toBe(false)

		const w = mount(KToast, { props: { modelValue: true, type: 'danger' }, global })
		await w.find('.close-btn').trigger('click')
		await w.find('.KToast').trigger('mouseenter')
		await w.find('.KToast').trigger('mouseleave')
		expect(w.emitted('close')).toBeTruthy()
		expect(w.emitted('mouseenter')).toBeTruthy()
		expect(w.emitted('mouseleave')).toBeTruthy()
	})
})

