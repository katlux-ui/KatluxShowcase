import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ref } from 'vue'
import { NuxtHydrationAdapter } from '#toolkit/hydration/NuxtHydrationAdapter'

const mockUseNuxtApp = vi.fn()
const mockUseNuxtData = vi.fn()
const mockUseAsyncData = vi.fn()
const mockClearNuxtData = vi.fn()

vi.mock('#app', () => ({
	useNuxtApp: () => mockUseNuxtApp(),
	useNuxtData: (k: string) => mockUseNuxtData(k),
	useAsyncData: (k: string, fn: any, opts: any) => mockUseAsyncData(k, fn, opts),
	clearNuxtData: (k: string) => mockClearNuxtData(k),
}))

describe('NuxtHydrationAdapter — branch coverage', () => {
	let adapter: NuxtHydrationAdapter

	beforeEach(() => {
		vi.clearAllMocks()
		adapter = new NuxtHydrationAdapter()
	})

	it('getSSRData handles runWithContext, direct useNuxtData, ref/object extraction, and fallback', () => {
		mockUseNuxtData.mockReturnValue({ data: ref('from-ctx') })
		const ctx = { runWithContext: (fn: any) => fn() }
		expect(adapter.getSSRData('k1', ctx)).toBe('from-ctx')

		mockUseNuxtApp.mockReturnValue({})
		mockUseNuxtData.mockReturnValue(ref('direct-ref'))
		expect(adapter.getSSRData('k2')).toBe('direct-ref')

		mockUseNuxtData.mockReturnValue({ data: null })
		expect(adapter.getSSRData('k3')).toBeNull()

		mockUseNuxtData.mockImplementation(() => { throw new Error('boom') })
		expect(adapter.getSSRData('k4', { ssrContext: { payload: { data: { k4: 'fb' } } } })).toBe('fb')
	})

	it('fetchWithSSR handles cached hit, runWithContext, direct useAsyncData, and fallback', async () => {
		mockUseNuxtData.mockReturnValue({ data: ref('cached') })
		expect(await adapter.fetchWithSSR('k1', async () => 'fresh')).toBe('cached')

		mockUseNuxtData.mockReturnValue(null)
		mockUseAsyncData.mockResolvedValue({ data: ref('async-ctx') })
		const ctx = { runWithContext: (fn: any) => fn() }
		expect(await adapter.fetchWithSSR('k2', async () => 'fresh', ctx)).toBe('async-ctx')

		mockUseAsyncData.mockResolvedValue('async-direct')
		expect(await adapter.fetchWithSSR('k3', async () => 'fresh')).toBe('async-direct')

		mockUseAsyncData.mockRejectedValue(new Error('fail'))
		expect(await adapter.fetchWithSSR('k4', async () => 'fallback-val')).toBe('fallback-val')
	})

	it('clearSSRData and getSSRPayload cover runWithContext, ssrContext, and fallback', () => {
		const ctx = { runWithContext: (fn: any) => fn(), payload: { data: { a: 1 } } }
		adapter.clearSSRData('k1', ctx)
		expect(mockClearNuxtData).toHaveBeenCalledWith('k1')
		expect(adapter.getSSRPayload(ctx)).toEqual({ a: 1 })

		mockClearNuxtData.mockImplementation(() => { throw new Error('err') })
		adapter.clearSSRData('k2')

		expect(adapter.getSSRPayload({ ssrContext: { payload: { data: { b: 2 } } } })).toEqual({ b: 2 })
		mockUseNuxtApp.mockImplementation(() => { throw new Error('no app') })
		expect(adapter.getSSRPayload()).toBeNull()
	})
})

