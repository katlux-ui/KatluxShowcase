import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import KToastContainer from '#toolkit/components/KToastContainer/KToastContainer.global.vue'
import { useToast } from '#toolkit/composables/useToast'

describe('KToastContainer Component (Toolkit Unit Tests)', () => {
	const { show, clear } = useToast()

	beforeEach(() => {
		clear()
	})

	it('renders portal host and active toast region with role="region"', async () => {
		const wrapper = mount(KToastContainer, {
			props: {
				teleport: false,
				position: 'top-right'
			}
		})

		// Add a toast so activePositions has an entry
		show({
			text: 'System notification',
			type: 'info',
			position: 'top-right'
		})
		await nextTick()

		const container = wrapper.find('.k-toast-container')
		expect(container.exists()).toBe(true)
		expect(container.attributes('role')).toBe('region')
		expect(container.attributes('aria-label')).toBe('Notifications')
		expect(wrapper.text()).toContain('System notification')

		clear()
	})

	it('renders multiple toast items with proper positioning', async () => {
		const wrapper = mount(KToastContainer, {
			props: {
				teleport: false
			}
		})

		show({
			text: 'Item 1 uploaded',
			type: 'success',
			position: 'top-right'
		})
		show({
			text: 'Item 2 uploaded',
			type: 'success',
			position: 'top-right'
		})
		await nextTick()

		expect(wrapper.text()).toContain('Item 1 uploaded')
		expect(wrapper.text()).toContain('Item 2 uploaded')

		clear()
	})
})
