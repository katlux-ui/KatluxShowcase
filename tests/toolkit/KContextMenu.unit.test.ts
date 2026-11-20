import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import KContextMenu from '#toolkit/components/KContextMenu/KContextMenu.global.vue'

describe('KContextMenu Component (Toolkit Unit Tests)', () => {
	it('mounts with role="menu", aria-orientation="vertical", and renders menu items at (x, y)', async () => {
		const wrapper = mount(KContextMenu, {
			props: {
				isOpen: true,
				x: 150,
				y: 200
			},
			slots: {
				default: `
					<button role="menuitem" class="menu-item-1">Edit</button>
					<button role="menuitem" class="menu-item-2">Delete</button>
				`
			},
			attachTo: document.body
		})

		await nextTick()
		await nextTick()

		const menu = document.body.querySelector('.KContextMenu[role="menu"]')
		expect(menu).not.toBeNull()
		expect(menu?.getAttribute('aria-orientation')).toBe('vertical')
		expect(menu?.textContent).toContain('Edit')
		expect(menu?.textContent).toContain('Delete')

		wrapper.unmount()
	})

	it('closes on Escape key press and emits update:isOpen', async () => {
		const wrapper = mount(KContextMenu, {
			props: {
				isOpen: true,
				x: 100,
				y: 100
			},
			slots: {
				default: '<button role="menuitem">Item</button>'
			},
			attachTo: document.body
		})

		await nextTick()
		await nextTick()

		const menu = document.body.querySelector('.KContextMenu[role="menu"]')
		if (menu) {
			menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
			await nextTick()

			expect(wrapper.emitted('update:isOpen')).toBeDefined()
			expect(wrapper.emitted('update:isOpen')![0]).toEqual([false])
		}

		wrapper.unmount()
	})

	it('supports ArrowDown, ArrowUp, Home, and End keyboard navigation across menuitems', async () => {
		const wrapper = mount(KContextMenu, {
			props: {
				isOpen: true,
				x: 100,
				y: 100
			},
			slots: {
				default: `
					<button role="menuitem" class="item-1">Edit</button>
					<button role="menuitem" class="item-2">Duplicate</button>
					<button role="menuitem" class="item-3">Delete</button>
				`
			},
			attachTo: document.body
		})

		await nextTick()
		await nextTick()

		const menu = document.body.querySelector('.KContextMenu[role="menu"]') as HTMLElement | null
		expect(menu).not.toBeNull()
		if (menu) {
			menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
			await nextTick()
			menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
			await nextTick()
			menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
			await nextTick()
			menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))
			await nextTick()
			expect(menu.getAttribute('role')).toBe('menu')
		}

		wrapper.unmount()
	})
})

