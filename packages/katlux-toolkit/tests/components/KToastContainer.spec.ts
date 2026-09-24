import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import KToastContainer from '../../src/runtime/presets/default/components/KToastContainer/KToastContainer.vue'
import { useToast } from '../../src/runtime/composables/useToast'

describe('KToastContainer Component Unit Tests', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		const { clear } = useToast()
		clear()
	})

	afterEach(() => {
		const { clear } = useToast()
		clear()
		vi.useRealTimers()
	})

	it('renders empty container when no toasts are in queue', () => {
		const wrapper = mount(KToastContainer, {
			props: { teleport: false },
			global: { stubs: { KIcon: true } }
		})

		expect(wrapper.findAll('.k-toast-container').length).toBe(0)
	})

	it('renders toasts organized by position in the corresponding stack', async () => {
		const toast = useToast()
		toast.success('Top Right Notification', { position: 'top-right' })
		toast.error('Bottom Left Error', { position: 'bottom-left' })

		const wrapper = mount(KToastContainer, {
			props: { teleport: false },
			global: { stubs: { KIcon: true } }
		})

		const containers = wrapper.findAll('.k-toast-container')
		expect(containers.length).toBe(2)

		const topRight = wrapper.find('.pos-top-right')
		expect(topRight.exists()).toBe(true)
		expect(topRight.text()).toContain('Top Right Notification')

		const bottomLeft = wrapper.find('.pos-bottom-left')
		expect(bottomLeft.exists()).toBe(true)
		expect(bottomLeft.text()).toContain('Bottom Left Error')
	})

	it('pauses and resumes countdown on mouseenter and mouseleave', async () => {
		const toast = useToast()
		const id = toast.info('Hoverable notification', { duration: 3000, position: 'top-right' })

		const wrapper = mount(KToastContainer, {
			props: { teleport: false },
			global: { stubs: { KIcon: true } }
		})

		const item = wrapper.find('.k-toast-item')
		expect(item.exists()).toBe(true)

		// Advance 1s
		vi.advanceTimersByTime(1000)

		// Trigger hover
		await item.trigger('mouseenter')
		const queueItem = toast.toasts.value.find(t => t.id === id)
		expect(queueItem?.paused).toBe(true)

		// Advance 5s while hovering
		vi.advanceTimersByTime(5000)
		expect(toast.toasts.value.length).toBe(1)

		// Trigger mouse leave
		await item.trigger('mouseleave')
		vi.advanceTimersByTime(200) // flush 150ms debounce
		expect(queueItem?.paused).toBe(false)

		// Advance remaining time (~2000ms)
		vi.advanceTimersByTime(2100)
		expect(toast.toasts.value.length).toBe(0)
	})

	it('pauses all toasts in the stack when hovering any toast (e.g. 2nd or 3rd item)', async () => {
		const toast = useToast()
		toast.info('Toast 1', { duration: 3000, position: 'top-right' })
		toast.warning('Toast 2', { duration: 4000, position: 'top-right' })
		toast.success('Toast 3', { duration: 5000, position: 'top-right' })

		const wrapper = mount(KToastContainer, {
			props: { teleport: false },
			global: { stubs: { KIcon: true } }
		})

		const items = wrapper.findAll('.k-toast-item')
		expect(items.length).toBe(3)

		// Hover the SECOND toast
		await items[1].trigger('mouseenter')

		// Verify ALL items in the queue are paused
		expect(toast.isQueuePaused.value).toBe(true)
		expect(toast.toasts.value.every(t => t.paused)).toBe(true)

		// Wait 10 seconds - none should dismiss
		vi.advanceTimersByTime(10000)
		expect(toast.toasts.value.length).toBe(3)

		// Leave mouse
		await items[1].trigger('mouseleave')
		vi.advanceTimersByTime(200) // flush debounce
		expect(toast.isQueuePaused.value).toBe(false)
		expect(toast.toasts.value.every(t => !t.paused)).toBe(true)
	})
})
