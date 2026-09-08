import { describe, it, expect, vi } from 'vitest'
import { CFlatServerDataProvider } from './CFlatServerDataProvider'
import { CTreeServerDataProvider } from './CTreeServerDataProvider'
import type { IDataResult } from '../types'

describe('Server Data Providers — Stale Response & Error Handling (Issues 1 & 2)', () => {
	describe('CFlatServerDataProvider', () => {
		it('prevents stale out-of-order responses from overwriting newer data', async () => {
			const provider = new CFlatServerDataProvider()

			let resolvePage2: (val: IDataResult) => void
			let resolvePage3: (val: IDataResult) => void

			const page2Promise = new Promise<IDataResult>((res) => {
				resolvePage2 = res
			})
			const page3Promise = new Promise<IDataResult>((res) => {
				resolvePage3 = res
			})

			// Set handler that returns delayed promises based on currentPage
			await provider.setPageDataHandler(async (currentPage: number) => {
				if (currentPage === 2) {
					return page2Promise
				}
				if (currentPage === 3) {
					return page3Promise
				}
				return { rows: [{ id: 1, name: 'Page 1' }], rowCount: 1 }
			})

			// Initial load completed (page 1)
			expect(provider.pageData.value).toEqual([{ id: 1, name: 'Page 1' }])

			// 1. Trigger Page 2 request (in-flight, not resolved yet)
			provider.currentPage.value = 2
			const req2 = provider.loadPageData()

			// 2. Quickly switch to Page 3 before Page 2 resolves
			provider.currentPage.value = 3
			const req3 = provider.loadPageData()

			// 3. Page 3 resolves FIRST (fast server response)
			resolvePage3!({ rows: [{ id: 3, name: 'Page 3 item' }], rowCount: 30 })
			await req3

			expect(provider.pageData.value).toEqual([{ id: 3, name: 'Page 3 item' }])
			expect(provider.rowCount.value).toBe(30)

			// 4. Page 2 resolves LATER (delayed / slow response)
			resolvePage2!({ rows: [{ id: 2, name: 'Page 2 item' }], rowCount: 20 })
			await req2

			// 5. Stale page 2 response must NOT overwrite page 3!
			expect(provider.pageData.value).toEqual([{ id: 3, name: 'Page 3 item' }])
			expect(provider.rowCount.value).toBe(30)
		})

		it('recovers loading state to false and handles errors without unhandled rejection', async () => {
			const provider = new CFlatServerDataProvider()

			let shouldFail = false
			await provider.setPageDataHandler(async () => {
				if (shouldFail) {
					throw new Error('500 Internal Server Error')
				}
				return { rows: [{ id: 1 }], rowCount: 1 }
			})

			expect(provider.loading.value).toBe(false)
			expect(provider.pageData.value).toEqual([{ id: 1 }])

			// Trigger failing request
			shouldFail = true
			await expect(provider.loadPageData()).resolves.not.toThrow()

			// Loading indicator must reset to false, not spin forever
			expect(provider.loading.value).toBe(false)
			// Prior data preserved on failure
			expect(provider.pageData.value).toEqual([{ id: 1 }])
		})

		it('passes AbortSignal to pageDataHandler and aborts on newer request', async () => {
			const provider = new CFlatServerDataProvider()
			const capturedSignals: AbortSignal[] = []

			await provider.setPageDataHandler(async (_page, _size, _filter, _sort, options?: any) => {
				if (options?.signal) {
					capturedSignals.push(options.signal)
				}
				return { rows: [], rowCount: 0 }
			})

			// Trigger first request
			provider.currentPage.value = 2
			const req1 = provider.loadPageData()

			// Immediately trigger second request
			provider.currentPage.value = 3
			const req2 = provider.loadPageData()

			await Promise.all([req1, req2])

			expect(capturedSignals.length).toBeGreaterThanOrEqual(2)
			// First request signal must have been aborted
			expect(capturedSignals[0].aborted).toBe(true)
			// Latest request signal should not be aborted
			expect(capturedSignals[capturedSignals.length - 1].aborted).toBe(false)
		})
	})

	describe('CTreeServerDataProvider', () => {
		it('prevents stale out-of-order responses from overwriting newer tree data', async () => {
			const provider = new CTreeServerDataProvider()

			let resolveReq1: (val: IDataResult) => void
			let resolveReq2: (val: IDataResult) => void

			const p1 = new Promise<IDataResult>((res) => { resolveReq1 = res })
			const p2 = new Promise<IDataResult>((res) => { resolveReq2 = res })

			await provider.setPageDataHandler(async (currentPage: number) => {
				if (currentPage === 2) return p1
				if (currentPage === 3) return p2
				return { rows: [{ id: 1, name: 'Root' }], rowCount: 1 }
			})

			// Initial load done
			expect(provider.pageData.value).toEqual([{ id: 1, name: 'Root' }])

			// Trigger call 2
			provider.currentPage.value = 2
			const req1 = provider.loadPageData()

			// Trigger call 3
			provider.currentPage.value = 3
			const req2 = provider.loadPageData()

			// Call 3 resolves first
			resolveReq2!({ rows: [{ id: 3, name: 'New Tree' }], rowCount: 5 })
			await req2
			expect(provider.pageData.value).toEqual([{ id: 3, name: 'New Tree' }])

			// Call 2 resolves second
			resolveReq1!({ rows: [{ id: 2, name: 'Old Tree' }], rowCount: 2 })
			await req1

			// Stale data must NOT overwrite
			expect(provider.pageData.value).toEqual([{ id: 3, name: 'New Tree' }])
		})

		it('recovers loading state on error in tree server provider', async () => {
			const provider = new CTreeServerDataProvider()

			let fail = false
			await provider.setPageDataHandler(async () => {
				if (fail) throw new Error('API down')
				return { rows: [], rowCount: 0 }
			})

			fail = true
			await expect(provider.loadPageData()).resolves.not.toThrow()
			expect(provider.loading.value).toBe(false)
		})
	})
})
