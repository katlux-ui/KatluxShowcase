import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useToast } from '#toolkit/composables/useToast'

describe('useToast Composable Unit Tests', () => {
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

	it('adds a toast to the queue with default options', () => {
		const toast = useToast()
		const id = toast.show('Hello World')

		expect(toast.toasts.value.length).toBe(1)
		const item = toast.toasts.value[0]
		expect(item.id).toBe(id)
		expect(item.text).toBe('Hello World')
		expect(item.type).toBe('info')
		expect(item.position).toBe('top-right')
		expect(item.duration).toBe(3000)
		expect(item.pauseOnHover).toBe(true)
	})

	it('supports helper methods for each toast variant', () => {
		const toast = useToast()
		toast.success('Saved successfully!')
		toast.error('Failed to save')
		toast.warning('Warning message')
		toast.info('Info note')
		toast.primary('Primary update')
		toast.danger('Dangerous operation')

		expect(toast.toasts.value.length).toBe(6)
		expect(toast.toasts.value[0].type).toBe('success')
		expect(toast.toasts.value[1].type).toBe('error')
		expect(toast.toasts.value[2].type).toBe('warning')
		expect(toast.toasts.value[3].type).toBe('info')
		expect(toast.toasts.value[4].type).toBe('primary')
		expect(toast.toasts.value[5].type).toBe('danger')
	})

	it('auto-dismisses toast when duration passes', () => {
		const toast = useToast()
		toast.success('Disappearing soon', { duration: 2000 })

		expect(toast.toasts.value.length).toBe(1)

		vi.advanceTimersByTime(1000)
		expect(toast.toasts.value.length).toBe(1)

		vi.advanceTimersByTime(1000)
		expect(toast.toasts.value.length).toBe(0)
	})

	it('supports pause and resume for pause-on-hover behavior', () => {
		const toast = useToast()
		const id = toast.info('Hover me', { duration: 3000, pauseOnHover: true })

		// Advance 1000ms
		vi.advanceTimersByTime(1000)
		expect(toast.toasts.value.length).toBe(1)

		// Hover (pause)
		toast.pause(id)
		const item = toast.toasts.value.find(t => t.id === id)
		expect(item?.paused).toBe(true)

		// Wait 5000ms while paused - should NOT dismiss
		vi.advanceTimersByTime(5000)
		expect(toast.toasts.value.length).toBe(1)

		// Mouse leave (resume)
		toast.resume(id)
		expect(toast.toasts.value.find(t => t.id === id)?.paused).toBe(false)

		// Remaining time was ~2000ms. Advance 1000ms - still present
		vi.advanceTimersByTime(1000)
		expect(toast.toasts.value.length).toBe(1)

		// Advance remaining 1000ms - now it should dismiss
		vi.advanceTimersByTime(1100)
		expect(toast.toasts.value.length).toBe(0)
	})

	it('pauses the entire queue when any toast in the stack is hovered', () => {
		const toast = useToast()
		toast.info('Toast 1', { duration: 3000 })
		toast.warning('Toast 2', { duration: 4000 })
		toast.success('Toast 3', { duration: 5000 })

		expect(toast.toasts.value.length).toBe(3)

		// Advance 1 second
		vi.advanceTimersByTime(1000)

		// Hovering ANY toast pauses all active toasts in the queue
		toast.pause()
		expect(toast.isQueuePaused.value).toBe(true)
		expect(toast.toasts.value.every(t => t.paused)).toBe(true)

		// Wait 10 seconds while paused
		vi.advanceTimersByTime(10000)
		expect(toast.toasts.value.length).toBe(3) // None should have dismissed!

		// Add a new toast while queue is paused - it should also be paused
		toast.error('Toast 4 arrived during hover', { duration: 6000 })
		expect(toast.toasts.value.find(t => t.text.includes('Toast 4'))?.paused).toBe(true)

		// Advance 5 seconds more - all 4 still remain
		vi.advanceTimersByTime(5000)
		expect(toast.toasts.value.length).toBe(4)

		// Cursor leaves - resume all
		toast.resume()
		expect(toast.isQueuePaused.value).toBe(false)
		expect(toast.toasts.value.every(t => !t.paused)).toBe(true)

		// Toast 1 had ~2000ms left. Advance 2100ms
		vi.advanceTimersByTime(2100)
		expect(toast.toasts.value.find(t => t.text === 'Toast 1')).toBeUndefined()
		expect(toast.toasts.value.length).toBe(3)
	})

	it('dismisses a toast immediately and fires onClose', () => {
		const toast = useToast()
		const onClose = vi.fn()
		const id = toast.warning('Dismiss me', { duration: 5000, onClose })

		expect(toast.toasts.value.length).toBe(1)
		toast.dismiss(id)

		expect(toast.toasts.value.length).toBe(0)
		expect(onClose).toHaveBeenCalledTimes(1)
	})

	it('clears all toasts or filters by position', () => {
		const toast = useToast()
		toast.show('Top right 1', { position: 'top-right' })
		toast.show('Top right 2', { position: 'top-right' })
		toast.show('Bottom left 1', { position: 'bottom-left' })

		expect(toast.toasts.value.length).toBe(3)

		// Clear only top-right
		toast.clear('top-right')
		expect(toast.toasts.value.length).toBe(1)
		expect(toast.toasts.value[0].position).toBe('bottom-left')

		// Clear all
		toast.clear()
		expect(toast.toasts.value.length).toBe(0)
	})
})
