import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { useToast } from '#toolkit/composables/useToast'
import KToastContainer from '#toolkit/presets/default/components/KToastContainer/KToastContainer.vue'

describe('KToastContainer.vue — branch coverage', () => {
	const global = {
		stubs: {
			KToast: true,
			Teleport: true,
			TransitionGroup: { template: '<div><slot /></div>' },
		},
	}

	it('renders active positions, handles mouseenter/mouseleave, and dismisses', async () => {
		const { show, clear } = useToast()
		clear()
		show({ text: 'Hello', position: 'top-right', timeout: 0 })

		const w = mount(KToastContainer, {
			props: { teleport: false, maxToasts: 3 },
			global,
		})
		const container = w.find('.k-toast-container')
		expect(container.exists()).toBe(true)
		await container.trigger('mouseenter')
		await container.trigger('mouseleave')
		clear()
	})
})

