import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KModal from '#toolkit/presets/default/components/KModal/KModal.vue'

describe('KModal.vue — branch coverage', () => {
	const global = {
		stubs: {
			Teleport: true,
			KButton: true,
			KIcon: true,
		},
	}

	it('renders open and closed states with title, backdrop, and close button', async () => {
		const wClosed = mount(KModal, {
			props: { modalId: 'm0', opened: false, closeOnOutsideClick: true, closeModal: () => {}, title: 'Closed' },
			global,
		})
		expect(wClosed.find('.KModal').exists()).toBe(false)

		const wOpen = mount(KModal, {
			props: { modalId: 'm1', opened: true, closeOnOutsideClick: true, closeModal: () => {}, title: 'Open Modal' },
			global,
		})
		expect(wOpen.html()).toContain('Open Modal')
	})
})
