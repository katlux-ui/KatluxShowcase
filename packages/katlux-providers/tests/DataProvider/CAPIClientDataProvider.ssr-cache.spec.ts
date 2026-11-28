import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '#providers/DataProvider/CAPIFlatClientDataProvider'
import { CAPITreeClientDataProvider } from '#providers/DataProvider/CAPITreeClientDataProvider'
import { getHydrationAdapter, setHydrationAdapter } from '#providers/hydration'
import { encryptRows } from '#providers/DataProvider/encryptionHelpers'

function setSsrPayload(targetKey: string, payload: unknown): void {
	setHydrationAdapter({
		getSSRData: <T = any>(key: string): T | null => {
			if (key === targetKey) {
				return payload as T
			}
			return null
		},
		getSSRPayload: () => null,
		clearSSRData: () => { },
		fetchWithSSR: async () => null
	})
}

describe('CAPIFlatClientDataProvider & CAPITreeClientDataProvider SSR hydration decryptedCache', () => {
	let originalAdapter: ReturnType<typeof getHydrationAdapter>
	let originalWindow: typeof globalThis.window

	beforeEach(() => {
		originalAdapter = getHydrationAdapter()
		originalWindow = globalThis.window
			; (globalThis as any).window = {}
	})

	afterEach(() => {
		setHydrationAdapter(originalAdapter)
			; (globalThis as any).window = originalWindow
	})

	it('CAPIFlatClientDataProvider preserves decrypted cache for all SSR-hydrated rows including off-page rows', async () => {
		const ssrRows = [
			{ id: 1, name: 'Alice' },
			{ id: 2, name: 'Bob' }
		]
		setSsrPayload('flat-ssr-key', { rows: ssrRows, rowCount: 2 })

		const provider = new CAPIFlatClientDataProvider<{ id: number; name: string }>({
			apiUrl: '/api/flat-ssr',
			contextKey: 'flat-ssr-key',
			SSR: true,
			pageSize: 1,
			encryption: {
				enabled: true,
				key: 'test-secret-key-for-ssr-hydration',
				fields: ['name'],
				decryptedCache: true
			}
		})

		await provider.refreshData()

		expect(provider.initialLoad).toBe(false)
		expect(provider.pageData).toHaveLength(1)
		expect(provider.getDecryptedRow(1)).toEqual({ id: 1, name: 'Alice' })
		expect(provider.getDecryptedRow(2)).toEqual({ id: 2, name: 'Bob' })
		expect(provider.getDecryptedRow(provider.allData[1]!)).toEqual({ id: 2, name: 'Bob' })
	})

	it('CAPIFlatClientDataProvider hydrates pre-encrypted SSR rows lazily and caches off-page rows on demand', async () => {
		const encryption = {
			enabled: true,
			key: 'test-secret-key-for-ssr-hydration',
			fields: ['name'],
			decryptedCache: true,
			preEncrypted: true
		}
		const encryptedRows = await encryptRows(
			[
				{ id: 1, name: 'Alice' },
				{ id: 2, name: 'Bob' }
			],
			encryption,
			'/api/flat-ssr-preenc',
			'id'
		)
		setSsrPayload('flat-ssr-preenc-key', { rows: encryptedRows, rowCount: 2 })

		const provider = new CAPIFlatClientDataProvider<{ id: number; name: string }>({
			apiUrl: '/api/flat-ssr-preenc',
			contextKey: 'flat-ssr-preenc-key',
			SSR: true,
			pageSize: 1,
			encryption
		})

		await provider.refreshData()

		expect(provider.initialLoad).toBe(false)
		expect(provider.pageData).toHaveLength(1)
		expect(provider.getDecryptedRow(1)).toEqual({ id: 1, name: 'Alice' })
		// Off-page pre-encrypted rows must not be eagerly decrypted during SSR hydration
		expect(provider.getDecryptedRow(2)).toBeUndefined()

		// Navigating to page 2 decrypts and caches the off-page row on demand
		provider.currentPage = 2
		await provider.loadPageData()
		expect(provider.pageData).toEqual([{ id: 2, name: 'Bob' }])
		expect(provider.getDecryptedRow(2)).toEqual({ id: 2, name: 'Bob' })
	})

	it('CAPITreeClientDataProvider preserves decrypted cache and _decryptedNodeMap for all nodes including unexpanded children on SSR hydration', async () => {
		const ssrTreeRows = [
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child' }
		]
		setSsrPayload('tree-ssr-key', { rows: ssrTreeRows, rowCount: 2 })

		const provider = new CAPITreeClientDataProvider<{ id: number; parentId: number | null; name: string }>({
			apiUrl: '/api/tree-ssr',
			contextKey: 'tree-ssr-key',
			SSR: true,
			encryption: {
				enabled: true,
				key: 'test-secret-key-for-ssr-hydration',
				fields: ['name'],
				decryptedCache: true
			}
		})

		await provider.refreshData()

		expect(provider.initialLoad).toBe(false)
		expect(provider.getDecryptedRow(1)).toMatchObject({ id: 1, parentId: null, name: 'Root' })
		expect(provider.getDecryptedRow(2)).toMatchObject({ id: 2, parentId: 1, name: 'Child' })
		expect((provider as any)._decryptedNodeMap.get(1)).toMatchObject({ id: 1, parentId: null, name: 'Root' })
		expect((provider as any)._decryptedNodeMap.get(2)).toMatchObject({ id: 2, parentId: 1, name: 'Child' })
	})

	it('CAPITreeClientDataProvider hydrates pre-encrypted SSR tree rows lazily and caches unexpanded children on expand', async () => {
		const encryption = {
			enabled: true,
			key: 'test-secret-key-for-ssr-hydration',
			fields: ['name'],
			decryptedCache: true,
			preEncrypted: true
		}
		const encryptedTreeRows = await encryptRows(
			[
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child' }
			],
			encryption,
			'/api/tree-ssr-preenc',
			'id'
		)
		setSsrPayload('tree-ssr-preenc-key', { rows: encryptedTreeRows, rowCount: 2 })

		const provider = new CAPITreeClientDataProvider<{ id: number; parentId: number | null; name: string }>({
			apiUrl: '/api/tree-ssr-preenc',
			contextKey: 'tree-ssr-preenc-key',
			SSR: true,
			encryption
		})

		await provider.refreshData()

		expect(provider.initialLoad).toBe(false)
		expect(provider.getDecryptedRow(1)).toMatchObject({ id: 1, parentId: null, name: 'Root' })
		expect((provider as any)._decryptedNodeMap.get(1)).toMatchObject({ id: 1, parentId: null, name: 'Root' })
		// Unexpanded pre-encrypted children must not be eagerly decrypted during SSR hydration
		expect(provider.getDecryptedRow(2)).toBeUndefined()
		expect((provider as any)._decryptedNodeMap.get(2)).toBeUndefined()

		// Expanding the parent decrypts and caches the child node on demand
		provider.expand(1)
		await provider.loadPageData()
		expect(provider.getDecryptedRow(2)).toMatchObject({ id: 2, parentId: 1, name: 'Child' })
		expect((provider as any)._decryptedNodeMap.get(2)).toMatchObject({ id: 2, parentId: 1, name: 'Child' })
	})
})
