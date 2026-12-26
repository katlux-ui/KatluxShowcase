import { describe, it, expect } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { CFlatClientDataProvider, CTreeClientDataProvider } from '@katlux/providers'
import { useVirtualDataset } from '#toolkit/composables/useVirtualDataset'
import {
	DEFAULT_PARENT_KEY,
	createTreeNodeSkeleton,
	resolveTreeParentKey
} from '#toolkit/composables/virtualDataset/treeSelectionHelpers'

interface IEncryptedTestRow {
	id: number
	name: string
	secret: string
}

const TEST_KEY = 'test-virtual-cache-policy-key-32ch!'

const createRows = (count: number): IEncryptedTestRow[] =>
	Array.from({ length: count }, (_, i) => ({
		id: i + 1,
		name: `User ${i + 1}`,
		secret: `Secret ${i + 1}`
	}))

const waitForAsyncWindow = async (ms: number = 40) => {
	await nextTick()
	await new Promise(resolve => setTimeout(resolve, ms))
	await nextTick()
}

describe('useVirtualDataset', () => {
	describe('encryption decryptedCache eviction and LRU bounds', () => {
		it('evicts previous-page decrypted rows on pagination switches when decryptedCache is false or unset', async () => {
			for (const decryptedCache of [undefined, false] as const) {
				const dp = new CFlatClientDataProvider<IEncryptedTestRow>({
					pageSize: 10,
					encryption: {
						enabled: true,
						...(decryptedCache !== undefined ? { decryptedCache } : {}),
						key: TEST_KEY,
						fields: ['secret']
					}
				})
				await dp.setData(createRows(30))

				const { deliveredRowsCache, displayRows, setCurrentPage } = useVirtualDataset<IEncryptedTestRow>({
					dataProvider: dp,
					virtualScroll: false,
					pageSize: 10
				})

				await nextTick()
				expect(deliveredRowsCache.value.size).toBe(10)
				expect(deliveredRowsCache.value.get(1)?.secret).toBe('Secret 1')
				expect(displayRows.value[0].secret).toBe('Secret 1')

				await setCurrentPage(2)
				await waitForAsyncWindow()

				expect(deliveredRowsCache.value.size).toBe(10)
				expect(deliveredRowsCache.value.has(1)).toBe(false)
				expect(deliveredRowsCache.value.has(10)).toBe(false)
				expect(deliveredRowsCache.value.get(11)?.secret).toBe('Secret 11')
				expect(displayRows.value[0].secret).toBe('Secret 11')

				await setCurrentPage(3)
				await waitForAsyncWindow()

				expect(deliveredRowsCache.value.size).toBe(10)
				expect(deliveredRowsCache.value.has(11)).toBe(false)
				expect(deliveredRowsCache.value.get(21)?.secret).toBe('Secret 21')

				await setCurrentPage(1)
				await waitForAsyncWindow()

				expect(deliveredRowsCache.value.size).toBe(10)
				expect(deliveredRowsCache.value.has(21)).toBe(false)
				expect(deliveredRowsCache.value.get(1)?.secret).toBe('Secret 1')
			}
		})

		it('evicts off-screen decrypted rows on virtual scroll window shifts and re-decrypts when scrolling back when decryptedCache is false', async () => {
			const dp = new CFlatClientDataProvider<IEncryptedTestRow>({
				pageSize: 10,
				encryption: {
					enabled: true,
					decryptedCache: false,
					key: TEST_KEY,
					fields: ['secret']
				}
			})
			await dp.setData(createRows(80))

			const { displayRows, deliveredRowsCache, onScroll } = useVirtualDataset<IEncryptedTestRow>({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 0,
				pageSize: 10
			})

			await waitForAsyncWindow()
			expect(displayRows.value[0].secret).toBe('Secret 1')
			expect(deliveredRowsCache.value.has(1)).toBe(true)

			// Scroll to index 40 (Page 5)
			onScroll({
				target: {
					scrollTop: 40 * 40,
					clientHeight: 400,
					scrollHeight: 80 * 40
				}
			} as unknown as Event)
			await waitForAsyncWindow(60)

			// Page 1 rows must be evicted from deliveredRowsCache
			expect(deliveredRowsCache.value.has(1)).toBe(false)
			expect(deliveredRowsCache.value.has(10)).toBe(false)
			// Active window rows must be decrypted and present
			expect(displayRows.value[0].id).toBe(41)
			expect(displayRows.value[0].secret).toBe('Secret 41')
			expect(deliveredRowsCache.value.has(41)).toBe(true)

			// Scroll back to index 0 (Page 1): evicted page must be re-fetched & re-decrypted cleanly
			onScroll({
				target: {
					scrollTop: 0,
					clientHeight: 400,
					scrollHeight: 80 * 40
				}
			} as unknown as Event)
			await waitForAsyncWindow(60)

			expect(deliveredRowsCache.value.has(41)).toBe(false)
			expect(displayRows.value[0].id).toBe(1)
			expect(displayRows.value[0].secret).toBe('Secret 1')
			expect(deliveredRowsCache.value.has(1)).toBe(true)
		})

		it('preserves multi-page selection without retaining unselected off-screen decrypted rows when decryptedCache is false', async () => {
			const dp = new CFlatClientDataProvider<IEncryptedTestRow>({
				pageSize: 10,
				encryption: {
					enabled: true,
					decryptedCache: false,
					key: TEST_KEY,
					fields: ['secret']
				}
			})
			await dp.setData(createRows(30))

			const selectedRows = ref<IEncryptedTestRow[]>([])
			const selectAll = ref(false)
			const unselectedRows = ref<IEncryptedTestRow[]>([])

			const {
				displayRows,
				deliveredRowsCache,
				setCurrentPage,
				toggleRow,
				isRowSelected
			} = useVirtualDataset<IEncryptedTestRow>({
				dataProvider: dp,
				virtualScroll: false,
				pageSize: 10,
				selectedRows,
				selectAll,
				unselectedRows
			})

			await nextTick()
			// Select row 1 on page 1
			toggleRow(displayRows.value[0])
			expect(isRowSelected(displayRows.value[0])).toBe(true)
			expect(isRowSelected(displayRows.value[1])).toBe(false)

			// Switch to page 2
			await setCurrentPage(2)
			await waitForAsyncWindow()

			// Unselected off-screen page 1 rows are evicted from cache
			expect(deliveredRowsCache.value.has(2)).toBe(false)
			expect(deliveredRowsCache.value.has(1)).toBe(false)
			expect(deliveredRowsCache.value.size).toBe(10)

			// Select row 11 on page 2 while keeping row 1 selected
			toggleRow(displayRows.value[0])
			expect(selectedRows.value.map(r => r.id)).toEqual([1, 11])
			expect(isRowSelected({ id: 1, name: '', secret: '' })).toBe(true)
			expect(isRowSelected({ id: 2, name: '', secret: '' })).toBe(false)
			expect(isRowSelected(displayRows.value[0])).toBe(true)

			// Switch back to page 1 and confirm row 1 is still selected
			await setCurrentPage(1)
			await waitForAsyncWindow()
			expect(isRowSelected(displayRows.value[0])).toBe(true)
			expect(isRowSelected(displayRows.value[1])).toBe(false)
			expect(deliveredRowsCache.value.has(11)).toBe(false)
		})

		it('preserves virtual dataset selectAll and unselectedRows exclusions while evicting off-screen rows when decryptedCache is false', async () => {
			const dp = new CFlatClientDataProvider<IEncryptedTestRow>({
				pageSize: 10,
				encryption: {
					enabled: true,
					decryptedCache: false,
					key: TEST_KEY,
					fields: ['secret']
				}
			})
			await dp.setData(createRows(60))

			const selectedRows = ref<IEncryptedTestRow[]>([])
			const selectAll = ref(false)
			const unselectedRows = ref<IEncryptedTestRow[]>([])

			const {
				displayRows,
				deliveredRowsCache,
				onScroll,
				handleSelectAll,
				toggleRow,
				isRowSelected,
				isAllSelected,
				isIndeterminate
			} = useVirtualDataset<IEncryptedTestRow>({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 0,
				pageSize: 10,
				selectedRows,
				selectAll,
				unselectedRows
			})

			await waitForAsyncWindow()
			handleSelectAll()
			expect(selectAll.value).toBe(true)
			expect(isAllSelected.value).toBe(true)

			// Exclude row 1 on page 1
			toggleRow(displayRows.value[0])
			expect(isRowSelected(displayRows.value[0])).toBe(false)
			expect(isRowSelected(displayRows.value[1])).toBe(true)
			expect(isIndeterminate.value).toBe(true)

			// Scroll to index 40 (page 5)
			onScroll({
				target: {
					scrollTop: 40 * 40,
					clientHeight: 400,
					scrollHeight: 60 * 40
				}
			} as unknown as Event)
			await waitForAsyncWindow(60)

			// Off-screen page 1 rows are evicted from deliveredRowsCache
			expect(deliveredRowsCache.value.has(1)).toBe(false)
			expect(deliveredRowsCache.value.has(2)).toBe(false)

			// Selection state remains accurate across off-screen and on-screen rows
			expect(isRowSelected({ id: 1, name: '', secret: '' })).toBe(false)
			expect(isRowSelected({ id: 2, name: '', secret: '' })).toBe(true)
			expect(isRowSelected(displayRows.value[0])).toBe(true)

			// Exclude row 41 on page 5
			toggleRow(displayRows.value[0])
			expect(unselectedRows.value.map(r => r.id)).toEqual([1, 41])
			expect(isRowSelected(displayRows.value[0])).toBe(false)
			expect(isRowSelected(displayRows.value[1])).toBe(true)
		})

		it('enforces bounded LRU capacity aligned with maxDecryptedCacheSize on pagination switches when decryptedCache is true', async () => {
			const dp = new CFlatClientDataProvider<IEncryptedTestRow>({
				pageSize: 10,
				encryption: {
					enabled: true,
					decryptedCache: true,
					maxDecryptedCacheSize: 20,
					key: TEST_KEY,
					fields: ['secret']
				}
			})
			await dp.setData(createRows(40))

			const { deliveredRowsCache, setCurrentPage } = useVirtualDataset<IEncryptedTestRow>({
				dataProvider: dp,
				virtualScroll: false,
				pageSize: 10
			})

			await nextTick()
			expect(deliveredRowsCache.value.size).toBe(10)

			await setCurrentPage(2)
			await waitForAsyncWindow()
			expect(deliveredRowsCache.value.size).toBe(20)
			expect(deliveredRowsCache.value.has(1)).toBe(true)
			expect(deliveredRowsCache.value.has(11)).toBe(true)

			// Page 3 exceeds cap of 20 -> oldest page (Page 1) evicted, Page 2 and Page 3 retained
			await setCurrentPage(3)
			await waitForAsyncWindow()
			expect(deliveredRowsCache.value.size).toBe(20)
			expect(deliveredRowsCache.value.has(1)).toBe(false)
			expect(deliveredRowsCache.value.has(11)).toBe(true)
			expect(deliveredRowsCache.value.has(21)).toBe(true)
		})

		it('enforces bounded LRU capacity in virtual scroll without dropping currently visible rows when decryptedCache is true', async () => {
			const dp = new CFlatClientDataProvider<IEncryptedTestRow>({
				pageSize: 10,
				encryption: {
					enabled: true,
					decryptedCache: true,
					maxDecryptedCacheSize: 20,
					key: TEST_KEY,
					fields: ['secret']
				}
			})
			await dp.setData(createRows(60))

			const { displayRows, deliveredRowsCache, onScroll } = useVirtualDataset<IEncryptedTestRow>({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 0,
				pageSize: 10
			})

			await waitForAsyncWindow()
			expect(deliveredRowsCache.value.size).toBeGreaterThanOrEqual(10)
			expect(deliveredRowsCache.value.size).toBeLessThanOrEqual(20)

			// Scroll across pages 2, 3, 4
			for (const pageIdx of [1, 2, 3]) {
				onScroll({
					target: {
						scrollTop: pageIdx * 10 * 40,
						clientHeight: 400,
						scrollHeight: 60 * 40
					}
				} as unknown as Event)
				await waitForAsyncWindow(50)
			}

			expect(deliveredRowsCache.value.size).toBeLessThanOrEqual(20)
			// Oldest pages (Page 1 & 2) were evicted by LRU
			expect(deliveredRowsCache.value.has(1)).toBe(false)
			expect(deliveredRowsCache.value.has(11)).toBe(false)
			// Currently visible Page 4 rows are all retained and decrypted
			expect(displayRows.value.length).toBeGreaterThanOrEqual(10)
			for (let i = 0; i < 10; i++) {
				expect(displayRows.value[i].id).toBe(31 + i)
				expect(displayRows.value[i].secret).toBe(`Secret ${31 + i}`)
				expect(deliveredRowsCache.value.has(31 + i)).toBe(true)
			}

			// Scroll back to LRU-evicted Page 1: must re-fetch and re-decrypt instead of showing stale/skeleton rows
			onScroll({
				target: {
					scrollTop: 0,
					clientHeight: 400,
					scrollHeight: 60 * 40
				}
			} as unknown as Event)
			await waitForAsyncWindow(60)

			expect(displayRows.value[0].id).toBe(1)
			expect(displayRows.value[0].secret).toBe('Secret 1')
			expect(deliveredRowsCache.value.size).toBeLessThanOrEqual(20)
		})

		it('never drops currently visible rows even when maxDecryptedCacheSize is smaller than the active viewport', async () => {
			const dp = new CFlatClientDataProvider<IEncryptedTestRow>({
				pageSize: 10,
				encryption: {
					enabled: true,
					decryptedCache: true,
					maxDecryptedCacheSize: 5,
					key: TEST_KEY,
					fields: ['secret']
				}
			})
			await dp.setData(createRows(30))

			const { displayRows, deliveredRowsCache, setCurrentPage } = useVirtualDataset<IEncryptedTestRow>({
				dataProvider: dp,
				virtualScroll: false,
				pageSize: 10
			})

			await nextTick()
			// All 10 visible rows on page 1 must be preserved despite cap of 5
			expect(deliveredRowsCache.value.size).toBe(10)
			expect(displayRows.value.every((r, i) => r.secret === `Secret ${i + 1}`)).toBe(true)

			// Switching to page 2 evicts all page 1 rows while preserving all 10 page 2 rows
			await setCurrentPage(2)
			await waitForAsyncWindow()
			expect(deliveredRowsCache.value.size).toBeGreaterThanOrEqual(10)
			expect(deliveredRowsCache.value.size).toBeLessThanOrEqual(20)
			expect(deliveredRowsCache.value.has(1)).toBe(false)
			expect(deliveredRowsCache.value.has(11)).toBe(true)
			expect(deliveredRowsCache.value.has(20)).toBe(true)
		})

		it('clears deliveredRowsCache on scope dispose for encrypted providers', async () => {
			const dp = new CFlatClientDataProvider<IEncryptedTestRow>({
				pageSize: 10,
				encryption: {
					enabled: true,
					decryptedCache: true,
					key: TEST_KEY,
					fields: ['secret']
				}
			})
			await dp.setData(createRows(20))

			const scope = effectScope()
			let cacheRef!: ReturnType<typeof useVirtualDataset<IEncryptedTestRow>>['deliveredRowsCache']
			scope.run(() => {
				const ds = useVirtualDataset<IEncryptedTestRow>({
					dataProvider: dp,
					virtualScroll: false,
					pageSize: 10
				})
				cacheRef = ds.deliveredRowsCache
			})

			await nextTick()
			expect(cacheRef.value.size).toBe(10)

			scope.stop()
			expect(cacheRef.value.size).toBe(0)
		})

		it('retains visited pages across page switches for non-encrypted providers', async () => {
			const dp = new CFlatClientDataProvider<IEncryptedTestRow>({ pageSize: 10 })
			await dp.setData(createRows(30))

			const { deliveredRowsCache, setCurrentPage } = useVirtualDataset<IEncryptedTestRow>({
				dataProvider: dp,
				virtualScroll: false,
				pageSize: 10
			})

			await nextTick()
			expect(deliveredRowsCache.value.has(1)).toBe(true)

			await setCurrentPage(2)
			await waitForAsyncWindow()
			expect(deliveredRowsCache.value.has(1)).toBe(true)
			expect(deliveredRowsCache.value.has(11)).toBe(true)
		})

		it('strips decrypted payload fields from tree node skeletons while preserving structural metadata', () => {
			const source = {
				id: 10,
				parentId: 1,
				secret: 'Confidential Salary',
				email: 'alice@example.com',
				hasChildren: true,
				childCount: 2,
				depth: 1,
				__treeNode: {
					id: 10,
					parentId: 1,
					childIds: [11, 12],
					childCount: 2,
					hasChildren: true,
					isExpanded: false,
					depth: 1,
					unexpectedSecret: 'must-not-leak'
				}
			}

			const skeleton = createTreeNodeSkeleton(source, 'id', 'parentId') as Record<string, unknown>
			expect(skeleton).toEqual({
				id: 10,
				parentId: 1,
				hasChildren: true,
				childCount: 2,
				depth: 1,
				__treeNode: {
					id: 10,
					parentId: 1,
					childIds: [11, 12],
					childCount: 2,
					hasChildren: true,
					isExpanded: false,
					depth: 1
				}
			})
			expect('secret' in skeleton).toBe(false)
			expect('email' in skeleton).toBe(false)
			expect('unexpectedSecret' in (skeleton.__treeNode as Record<string, unknown>)).toBe(false)

			const strictSkeleton = createTreeNodeSkeleton(source, 'id') as Record<string, unknown>
			expect('parentId' in strictSkeleton).toBe(false)
			expect((strictSkeleton.__treeNode as Record<string, unknown>).parentId).toBe(1)

			expect(resolveTreeParentKey(undefined)).toBe(DEFAULT_PARENT_KEY)
			expect(resolveTreeParentKey({ parentKey: 'parent_uid' })).toBe('parent_uid')
		})

		it('preserves tree selection on encrypted tree providers without caching off-screen decrypted secrets', async () => {
			const dp = new CTreeClientDataProvider<{ id: number; parentId: number | null; name: string; secret: string }>({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 2,
				expandedByDefault: true,
				encryption: {
					enabled: true,
					decryptedCache: false,
					key: TEST_KEY,
					fields: ['secret']
				}
			})
			await dp.setData([
				{ id: 1, parentId: null, name: 'Root', secret: 'Root Secret' },
				{ id: 2, parentId: 1, name: 'Child A', secret: 'Child A Secret' },
				{ id: 3, parentId: null, name: 'Other Root', secret: 'Other Secret' },
				{ id: 4, parentId: 3, name: 'Child B', secret: 'Child B Secret' }
			])

			const scope = effectScope()
			let ds!: ReturnType<typeof useVirtualDataset<{ id: number; parentId: number | null; name: string; secret: string }>>
			scope.run(() => {
				ds = useVirtualDataset({
					dataProvider: dp,
					virtualScroll: false,
					pageSize: 2,
					idKey: 'id'
				})
			})

			await waitForAsyncWindow()
			expect(ds.deliveredRowsCache.value.size).toBe(2)

			// Switch to page 2 (rows 3 & 4): page 1 decrypted rows must be evicted from deliveredRowsCache
			await ds.setCurrentPage(2)
			await waitForAsyncWindow()
			expect(ds.deliveredRowsCache.value.has(1)).toBe(false)
			expect(ds.deliveredRowsCache.value.has(2)).toBe(false)
			expect(ds.deliveredRowsCache.value.get(3)?.secret).toBe('Other Secret')

			// Selecting node 4 while node 3 is visible still updates selection cleanly
			const childB = ds.displayRows.value.find(r => r.id === 4)!
			ds.toggleRow(childB)
			expect(ds.isRowSelected(childB)).toBe(true)

			scope.stop()
			expect(ds.deliveredRowsCache.value.size).toBe(0)
		})
	})
})
