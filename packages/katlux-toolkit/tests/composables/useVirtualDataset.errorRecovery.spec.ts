import { describe, it, expect, vi, afterEach } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { CFlatServerDataProvider } from '@katlux/providers'
import { useVirtualDataset, formatVirtualErrorMessage } from '#toolkit/composables/useVirtualDataset'

describe('useVirtualDataset', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	describe('formatVirtualErrorMessage', () => {
		it('formats Error instances, strings, and message-bearing objects with fallback', () => {
			expect(formatVirtualErrorMessage(new Error('Window timeout'), 'Fallback')).toBe('Window timeout')
			expect(formatVirtualErrorMessage('Direct failure', 'Fallback')).toBe('Direct failure')
			expect(formatVirtualErrorMessage({ message: 'Object failure' }, 'Fallback')).toBe('Object failure')
			expect(formatVirtualErrorMessage(new Error('   '), 'Fallback')).toBe('Fallback')
			expect(formatVirtualErrorMessage(null, 'Fallback')).toBe('Fallback')
			expect(formatVirtualErrorMessage(42, 'Fallback')).toBe('Fallback')
		})
	})

	describe('retry and error recovery', () => {
		it('retries failed virtual page in place when retry() is called and clears error state', async () => {
			let shouldFailPage3 = true
			const requestedPages: number[] = []
			const dp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })

			await dp.setPageDataHandler(async (page, size) => {
				requestedPages.push(page)
				if (page === 3 && shouldFailPage3) {
					throw new Error('Page 3 network failure')
				}
				const start = (page - 1) * size
				return {
					rowCount: 60,
					rows: Array.from({ length: size }, (_, i) => ({
						id: start + i + 1,
						name: `Row ${start + i + 1}`
					}))
				}
			})

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const scope = effectScope()

			let dataset!: ReturnType<typeof useVirtualDataset<{ id: number; name: string }>>
			scope.run(() => {
				dataset = useVirtualDataset<{ id: number; name: string }>({
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: 40,
					viewportHeight: 400,
					buffer: 0,
					pageSize: 10
				})
			})

			await nextTick()
			await new Promise(r => setTimeout(r, 30))

			dataset.onScroll({ target: { scrollTop: 800, clientHeight: 400, scrollHeight: 2400 } } as unknown as Event)
			await nextTick()
			await new Promise(r => setTimeout(r, 40))

			expect(dataset.error.value).toBeInstanceOf(Error)
			expect((dataset.displayRows.value[0] as { __error?: boolean }).__error).toBe(true)

			shouldFailPage3 = false
			await dataset.retry()
			await nextTick()
			await new Promise(r => setTimeout(r, 40))
			await nextTick()

			expect(dataset.error.value).toBeNull()
			expect((dataset.displayRows.value[0] as { __error?: boolean }).__error).toBeUndefined()
			expect(dataset.displayRows.value[0].id).toBe(21)
			expect(dataset.displayRows.value[0].name).toBe('Row 21')
			expect(requestedPages.filter(p => p === 3).length).toBe(2)

			scope.stop()
			warnSpy.mockRestore()
		})

		it('retries initial/paged provider failure via loadPageData() in both virtual and non-virtual modes', async () => {
			let shouldFail = true
			const dp = new CFlatServerDataProvider({ idKey: 'id', pageSize: 10 })

			await dp.setPageDataHandler(async (page, size) => {
				if (shouldFail) {
					throw new Error('Initial fetch failed')
				}
				const start = (page - 1) * size
				return {
					rowCount: 10,
					rows: Array.from({ length: size }, (_, i) => ({
						id: start + i + 1,
						name: `Row ${start + i + 1}`
					}))
				}
			})

			const scope = effectScope()
			let dataset!: ReturnType<typeof useVirtualDataset<{ id: number; name: string }>>
			scope.run(() => {
				dataset = useVirtualDataset<{ id: number; name: string }>({
					dataProvider: dp,
					virtualScroll: false,
					pageSize: 10
				})
			})

			await nextTick()
			expect(dataset.error.value).toBeInstanceOf(Error)
			expect(dataset.displayRows.value).toEqual([])

			shouldFail = false
			await dataset.retry()
			await nextTick()

			expect(dataset.error.value).toBeNull()
			expect(dataset.displayRows.value.length).toBe(10)
			expect(dataset.displayRows.value[0].name).toBe('Row 1')

			scope.stop()
		})
	})
})
