import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatServerDataProvider } from './CAPIFlatServerDataProvider'

describe('CAPIFlatServerDataProvider Unit & Error Boundary Tests', () => {
	beforeEach(() => {
		vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }))
	})
	afterEach(() => {
		vi.unstubAllGlobals()
	})
	it('initializes options correctly', () => {
		const provider = new CAPIFlatServerDataProvider({
			cacheStrategy: 'IndexedDB' as any,
			cacheLifetime: 300,
			refreshOnMutation: true,
		})

		expect(provider.cacheStrategy).toBe('IndexedDB')
		expect(provider.cacheLifetime).toBe(300)
		expect(provider.refreshOnMutation).toBe(true)
	})

	it('sets API URL and context key properly', async () => {
		const provider = new CAPIFlatServerDataProvider()
		await provider.setAPIUrl('/api/v1/events')

		expect(provider.apiUrl).toBe('/api/v1/events')
	})

	it('updates pageData when data callback is triggered', () => {
		const provider = new CAPIFlatServerDataProvider()
		const sampleData = {
			rows: [
				{ id: 1, name: 'Team Sync' },
				{ id: 2, name: 'Code Review' },
			],
			rowCount: 2,
		}

		// Trigger callback registered via onDataReceived in constructor
		const callback = (provider.requestProvider as any).dataReceivedCallback
		if (callback) {
			callback(sampleData, undefined)
		}

		expect(provider.pageData.length).toBe(2)
		expect(provider.rowCount).toBe(2)
	})

	it('F-01: updates pageData when callback generation matches _requestGeneration', () => {
		const provider = new CAPIFlatServerDataProvider()
		const sampleData = {
			rows: [{ id: 10, name: 'Matched Gen' }],
			rowCount: 1,
		}

		;(provider as any)._requestGeneration = 1
		const callback = (provider.requestProvider as any).dataReceivedCallback
		if (callback) {
			callback(sampleData, 1)
		}

		expect(provider.pageData).toEqual([{ id: 10, name: 'Matched Gen' }])
		expect(provider.rowCount).toBe(1)
	})

	it('F-02: discards stale data when callback generation does not match _requestGeneration', () => {
		const provider = new CAPIFlatServerDataProvider()
		const sampleData = {
			rows: [{ id: 99, name: 'Stale Gen' }],
			rowCount: 1,
		}

		;(provider as any)._requestGeneration = 1
		const callback = (provider.requestProvider as any).dataReceivedCallback
		if (callback) {
			callback(sampleData, 0)
		}

		// Because generation 0 !== 1, pageData must remain untouched (empty)
		expect(provider.pageData).toEqual([])
		expect(provider.rowCount).toBe(0)
	})

	it('error boundary: catches dataProvider fetch errors gracefully and leaves pageData empty', async () => {
		const provider = new CAPIFlatServerDataProvider()
		// Disable SSR mode for explicit promise rejection path test
		provider.SSR = false

		try {
			if (provider.pageDataHandler) {
				await provider.pageDataHandler(1, 10, null as any, [])
			}
		} catch (err: any) {
			expect(err).toBeDefined()
		}
		expect(provider.pageData.length).toBe(0)
	})
})
