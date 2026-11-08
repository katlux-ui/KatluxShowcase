import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import KDropdown from '#toolkit/components/KDropdown/KDropdown.global.vue'

describe('KDropdown Component (Toolkit Unit Tests)', () => {
	it('mounts and renders slot content when isOpen is true', async () => {
		const anchor = document.createElement('div')
		document.body.appendChild(anchor)

		const wrapper = mount(KDropdown, {
			props: {
				isOpen: true,
				anchorEl: anchor
			},
			slots: {
				default: '<ul class="dropdown-menu"><li>Item 1</li><li>Item 2</li></ul>'
			},
			attachTo: document.body
		})

		await nextTick()
		await nextTick()

		const menu = document.body.querySelector('.dropdown-menu')
		expect(menu).not.toBeNull()
		expect(menu?.textContent).toContain('Item 1')

		wrapper.unmount()
		anchor.remove()
	})

	it('does not render teleported dropdown when isOpen is false', async () => {
		const wrapper = mount(KDropdown, {
			props: {
				isOpen: false
			},
			slots: {
				default: '<div class="closed-menu">Closed</div>'
			}
		})

		await nextTick()
		expect(document.body.querySelector('.closed-menu')).toBeNull()
		wrapper.unmount()
	})

	it('closes on Escape key press and emits update:isOpen', async () => {
		const anchor = document.createElement('div')
		document.body.appendChild(anchor)

		const wrapper = mount(KDropdown, {
			props: {
				isOpen: true,
				anchorEl: anchor
			},
			slots: {
				default: '<div>Menu</div>'
			},
			attachTo: document.body
		})

		await nextTick()
		await nextTick()

		// Trigger Escape on window
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

		expect(wrapper.emitted('update:isOpen')).toBeDefined()
		expect(wrapper.emitted('update:isOpen')![0]).toEqual([false])

		wrapper.unmount()
		anchor.remove()
	})
})
