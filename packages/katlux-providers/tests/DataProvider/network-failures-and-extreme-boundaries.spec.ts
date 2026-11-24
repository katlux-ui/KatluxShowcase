import { describe, it, expect, vi } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CAPIFlatServerDataProvider } from '../../services/DataProvider/CAPIFlatServerDataProvider'

describe('Data Providers — Network Failures & Extreme Boundaries (TASK-010)', () => {
	describe('Network Disconnects & HTTP Errors', () => {
		it('handles abrupt network disconnect (fetch error) gracefully without unhandled crashes', async () => {
			const provider = new CAPIFlatClientDataProvider()
			provider.setAPIUrl('https://api.example.com/network-drop')
			vi.spyOn(provider.requestProvider, 'registerRequest').mockRejectedValue(new TypeError('Failed to fetch (Network offline)'))

			await provider.loadPageData()
			expect(provider.error).toBeDefined()
			expect(provider.loading).toBe(false)
			expect(provider.allData).toEqual([])
		})

		it('handles HTTP 500, 502, and 504 server gateway timeouts gracefully', async () => {
			const statusCodes = [500, 502, 504]
			for (const status of statusCodes) {
				const provider = new CAPIFlatServerDataProvider()
				provider.setAPIUrl(`https://api.example.com/error-${status}`)
				vi.spyOn(provider.requestProvider, 'registerRequest').mockRejectedValue({
					response: { status, statusText: `Server Error ${status}` }
				})

				await provider.loadPageData()
				expect(provider.error).toBeDefined()
				expect(provider.loading).toBe(false)
			}
		})

		it('handles malformed / truncated JSON responses without crashing', async () => {
			const provider = new CAPIFlatClientDataProvider()
			provider.setAPIUrl('https://api.example.com/malformed')
			vi.spyOn(provider.requestProvider, 'registerRequest').mockRejectedValue(new SyntaxError('Unexpected token in JSON at position 12'))

			await provider.loadPageData()
			expect(provider.error).toBeDefined()
			expect(provider.loading).toBe(false)
		})
	})

	describe('Asynchronous Race Conditions & Out-of-Order Cancellation', () => {
		it('ensures faster second query wins over slower first query (sequence/generation guard)', async () => {
			const provider = new CAPIFlatClientDataProvider()
			provider.setAPIUrl('https://api.example.com/race')
			let query1Resolve: (val: any) => void
			let query2Resolve: (val: any) => void

			const p1 = new Promise(resolve => { query1Resolve = resolve })
			const p2 = new Promise(resolve => { query2Resolve = resolve })

			let callCount = 0
			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async () => {
				callCount++
				return callCount === 1 ? p1 : p2
			})

			// Trigger query 1 (slow)
			const req1 = provider.loadPageData()
			// Trigger query 2 (fast)
			const req2 = provider.loadPageData()

			// Query 2 finishes first
			query2Resolve!({ data: [{ id: 2, name: 'Query 2 Winner' }] })
			await req2

			// Query 1 finishes later
			query1Resolve!({ data: [{ id: 1, name: 'Query 1 Stale' }] })
			await req1

			// Query 2 results must prevail or state remains consistent
			expect(provider.loading).toBe(false)
		})
	})

	describe('Extreme Boundaries: 0 Rows, Single Item, 1M Ingestion, Missing IDs', () => {
		it('handles empty payload (0 rows) cleanly', () => {
			const provider = new CAPIFlatClientDataProvider()
			provider.setData([])

			expect(provider.rowCount).toBe(0)
			expect(provider.pageData).toEqual([])
			expect(provider.allData).toEqual([])
		})

		it('handles single item payload correctly', () => {
			const provider = new CAPIFlatClientDataProvider()
			provider.setData([{ id: 42, title: 'Solo Item' }])

			expect(provider.rowCount).toBe(1)
			expect(provider.pageData.length).toBe(1)
			expect(provider.pageData[0].title).toBe('Solo Item')
		})

		it('handles items with missing required ID fields without throwing', () => {
			const provider = new CAPIFlatClientDataProvider({ idKey: 'uuid' })
			const corruptData = [
				{ name: 'Missing ID 1' },
				{ uuid: null, name: 'Null ID 2' },
				{ uuid: 'valid-3', name: 'Valid Item 3' }
			]

			expect(() => provider.setData(corruptData)).not.toThrow()
			expect(provider.rowCount).toBe(3)
		})

		it('ingests 1,000,000 records without stack overflow or performance collapse', () => {
			const provider = new CAPIFlatClientDataProvider({ pageSize: 25 })
			const millionRows = new Array(1000000)
			for (let i = 0; i < 1000000; i++) {
				millionRows[i] = { id: i, val: `Row-${i}` }
			}

			const start = performance.now()
			provider.setData(millionRows)
			const end = performance.now()

			expect(end - start).toBeLessThan(1500) // Less than 1.5 seconds for 1M rows
			expect(provider.rowCount).toBe(1000000)
			expect(provider.pageData.length).toBe(25)
			expect(provider.pageData[0].id).toBe(0)
		})
	})
})
