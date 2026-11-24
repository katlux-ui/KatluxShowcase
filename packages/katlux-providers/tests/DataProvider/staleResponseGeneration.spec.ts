import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'

describe('TASK-090: Stale responses & generation guards in CAPIFlatClientDataProvider and CAPITreeClientDataProvider', () => {
	beforeEach(() => {
		vi.stubGlobal('window', {})
	})

	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it('CAPIFlatClientDataProvider.setData() bumps _requestGeneration, aborts _abortController, stops _isStreamingBatches, and discards stale responses', async () => {
		const provider = new CAPIFlatClientDataProvider<any>({ apiUrl: '/api/flat-a', pageSize: 10 })

		let resolveFirst!: (val: any) => void
		const firstPromise = new Promise(res => { resolveFirst = res })
		let capturedSignal: AbortSignal | undefined

		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation((_url: string, opts?: any) => {
			capturedSignal = opts?.signal
			return firstPromise.then((data) => {
				;(provider.requestProvider as any)._notifyDataReceived?.(data, opts?.generation, _url)
				return data
			})
		})

		const fetchPromise = provider.refreshData()
		await Promise.resolve()
		expect(capturedSignal).toBeDefined()
		expect(capturedSignal?.aborted).toBe(false)

		;(provider as any)._isStreamingBatches = true
		const genBefore = (provider as any)._requestGeneration

		await provider.setData([{ id: 99, name: 'manual' }])

		expect((provider as any)._requestGeneration).toBe(genBefore + 1)
		expect(capturedSignal?.aborted).toBe(true)
		expect((provider as any)._isStreamingBatches).toBe(false)

		resolveFirst({ rows: [{ id: 1, name: 'stale' }], rowCount: 1 })
		await fetchPromise

		expect(provider.allData).toEqual([{ id: 99, name: 'manual' }])
	})

	it('CAPITreeClientDataProvider.setData() bumps _requestGeneration, aborts _abortController, and discards stale responses', async () => {
		const provider = new CAPITreeClientDataProvider<any>({ apiUrl: '/api/tree-a', pageSize: 10 })

		let resolveFirst!: (val: any) => void
		const firstPromise = new Promise(res => { resolveFirst = res })
		let capturedSignal: AbortSignal | undefined

		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation((_url: string, opts?: any) => {
			capturedSignal = opts?.signal
			return firstPromise.then((data) => {
				;(provider.requestProvider as any)._notifyDataReceived?.(data, opts?.generation, _url)
				return data
			})
		})

		const fetchPromise = provider.refreshData()
		await Promise.resolve()
		expect(capturedSignal).toBeDefined()
		expect(capturedSignal?.aborted).toBe(false)

		const genBefore = (provider as any)._requestGeneration

		await provider.setData([{ id: 99, name: 'manual-tree', children: [] }])

		expect((provider as any)._requestGeneration).toBe(genBefore + 1)
		expect(capturedSignal?.aborted).toBe(true)

		resolveFirst({ rows: [{ id: 1, name: 'stale-tree', children: [] }], rowCount: 1 })
		await fetchPromise

		expect(provider.allData.map(r => r.id)).toEqual([99])
	})

	it('CAPITreeClientDataProvider.setAPIUrl() aborts previous request and discards stale responses from old URL', async () => {
		const provider = new CAPITreeClientDataProvider<any>({ apiUrl: '/api/tree-1', pageSize: 10 })

		let resolveUrl1!: (val: any) => void
		const url1Promise = new Promise(res => { resolveUrl1 = res })
		let signal1: AbortSignal | undefined

		vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation((url: string, opts?: any) => {
			if (url === '/api/tree-1') {
				signal1 = opts?.signal
				return url1Promise.then((data) => {
					;(provider.requestProvider as any)._notifyDataReceived?.(data, opts?.generation, url)
					return data
				})
			}
			const freshData = { rows: [{ id: 2, name: 'fresh-tree', children: [] }], rowCount: 1 }
			return Promise.resolve(freshData).then((data) => {
				;(provider.requestProvider as any)._notifyDataReceived?.(data, opts?.generation, url)
				return data
			})
		})

		const p1 = provider.refreshData()
		await Promise.resolve()
		expect(signal1?.aborted).toBe(false)

		await provider.setAPIUrl('/api/tree-2')
		expect(signal1?.aborted).toBe(true)
		expect((provider as any)._activeUrl).toBe('/api/tree-2')

		resolveUrl1({ rows: [{ id: 1, name: 'stale-tree', children: [] }], rowCount: 1 })
		await p1

		expect(provider.allData).toEqual([])
	})
})
