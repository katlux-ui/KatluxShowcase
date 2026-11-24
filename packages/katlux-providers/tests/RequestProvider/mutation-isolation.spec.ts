import { describe, it, expect, vi, beforeEach } from 'vitest'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'

describe('Mutation Isolation & Create Fallback (Issues 7 & 8)', () => {
	beforeEach(() => {
		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
	})

	it('RequestProvider does not trigger dataReceivedCallback on POST, PUT, or DELETE mutations', async () => {
		const provider = new RequestProvider()
		;(provider as any)._useRealRequest = true
		const receivedData: any[] = []

		provider.onDataReceived((data) => {
			receivedData.push(data)
		})

		const fetchMock = vi.fn()
		;(globalThis as any).$fetch = fetchMock

		// 1. GET request -> should trigger callback
		fetchMock.mockResolvedValueOnce([{ id: 1, name: 'Item 1' }])
		const res = await provider.registerRequest('/api/items', { method: 'GET' })
		expect(receivedData).toEqual([[{ id: 1, name: 'Item 1' }]])

		// 2. POST request -> should NOT trigger callback
		fetchMock.mockResolvedValueOnce({ id: 2, status: 'created' })
		const postRes = await provider.registerRequest('/api/items', { method: 'POST', body: { name: 'Item 2' } })
		expect(postRes).toEqual({ id: 2, status: 'created' })
		// Callback still only has the GET result
		expect(receivedData.length).toBe(1)

		// 3. DELETE request -> should NOT trigger callback
		fetchMock.mockResolvedValueOnce({ success: true })
		const delRes = await provider.registerRequest('/api/items', { method: 'DELETE', body: { id: [1] } })
		expect(delRes).toEqual({ success: true })
		expect(receivedData.length).toBe(1)
	})

	it('CAPIFlatClientDataProvider.create performs optimistic local insert when refreshOnMutation is false and API returns id without item', async () => {
		const dataProvider = new CAPIFlatClientDataProvider()
		dataProvider.setData([{ id: 1, name: 'Initial' }])
		dataProvider.refreshOnMutation = false // Testing local optimistic create path

		let refreshCalled = false
		vi.spyOn(dataProvider, 'refresh').mockImplementation(async () => {
			refreshCalled = true
		})

		// Mock registerRequest returning payload without .item (e.g. standard REST 201 response)
		vi.spyOn(dataProvider.requestProvider, 'registerRequest').mockResolvedValue({
			success: true,
			id: 2
		})

		dataProvider.setAPIUrl('https://api.example.com/items')
		await dataProvider.create({ name: 'New Record' })

		// With refreshOnMutation: false, create() appends optimistically without full refresh(true)
		expect(refreshCalled).toBe(false)
		expect(dataProvider.allData.length).toBe(2)
		expect(dataProvider.allData[1]).toMatchObject({ id: 2 })
	})

	it('CAPIFlatClientDataProvider does not overwrite allData with mutation response', async () => {
		const dataProvider = new CAPIFlatClientDataProvider()
		dataProvider.setData([{ id: 1, name: 'Item 1' }, { id: 2, name: 'Item 2' }])

		// Mock mutation returning { success: true }
		vi.spyOn(dataProvider.requestProvider, 'registerRequest').mockResolvedValue({ success: true })

		dataProvider.setAPIUrl('https://api.example.com/items')
		dataProvider.refreshOnMutation = false

		await dataProvider.delete([{ id: 1 }])

		// allData must still contain Item 2, not get overwritten or corrupted with { success: true }
		expect(dataProvider.allData).toEqual([{ id: 2, name: 'Item 2' }])
	})
})
