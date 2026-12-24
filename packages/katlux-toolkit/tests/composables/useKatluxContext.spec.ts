import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useKatluxContext } from '#toolkit/composables/useKatluxContext'

describe('useKatluxContext Composable', () => {
	const originalWindow = globalThis.window
	const originalKatluxApp = (globalThis as any).__KATLUX_APP__
	const originalUseRequestEvent = (globalThis as any).useRequestEvent

	beforeEach(() => {
		vi.restoreAllMocks()
		delete (globalThis as any).__KATLUX_APP__
		delete (globalThis as any).useRequestEvent
	})

	afterEach(() => {
		if (originalKatluxApp !== undefined) {
			;(globalThis as any).__KATLUX_APP__ = originalKatluxApp
		} else {
			delete (globalThis as any).__KATLUX_APP__
		}
		if (originalUseRequestEvent !== undefined) {
			;(globalThis as any).useRequestEvent = originalUseRequestEvent
		} else {
			delete (globalThis as any).useRequestEvent
		}
		if (originalWindow !== undefined) {
			;(globalThis as any).window = originalWindow
		}
	})

	it('returns null on client environment', () => {
		// In happy-dom test environment, window exists by default and import.meta.server is falsy/undefined
		const clientContext = useKatluxContext()
		expect(clientContext).toBeNull()
	})

	it('returns { event } on server via useRequestEvent', () => {
		// Simulate server environment
		const mockEvent = { req: { url: '/test' }, context: {} }
		;(globalThis as any).useRequestEvent = () => mockEvent

		// Temporarily simulate server environment by saving window and deleting it
		const win = (globalThis as any).window
		delete (globalThis as any).window
		try {
			const ctx = useKatluxContext()
			expect(ctx).toEqual({ event: mockEvent })
		} finally {
			;(globalThis as any).window = win
		}
	})

	it('returns { event } on server via useNuxtApp.ssrContext.event', () => {
		delete (globalThis as any).useRequestEvent
		const mockSsrEvent = { id: 'ssr-event-999' }
		;(globalThis as any).useNuxtApp = () => ({
			ssrContext: { event: mockSsrEvent },
		})

		const win = (globalThis as any).window
		delete (globalThis as any).window
		try {
			const ctx = useKatluxContext()
			expect(ctx).toEqual({ event: mockSsrEvent })
		} finally {
			;(globalThis as any).window = win
			delete (globalThis as any).useNuxtApp
		}
	})

	it('falls back to useNuxtApp and AsyncLocalStorage when useRequestEvent throws', () => {
		const alsEvent = { id: 'als-event-123' }
		;(globalThis as any).useRequestEvent = () => {
			throw new Error('Nuxt instance unavailable')
		}
		;(globalThis as any).useNuxtApp = () => {
			throw new Error('Nuxt instance unavailable')
		}
		;(globalThis as any).__katlux_get_event = () => alsEvent

		const win = (globalThis as any).window
		delete (globalThis as any).window
		try {
			const ctx = useKatluxContext()
			expect(ctx).toEqual({ event: alsEvent })
		} finally {
			;(globalThis as any).window = win
			delete (globalThis as any).useNuxtApp
			delete (globalThis as any).__katlux_get_event
		}
	})
})
