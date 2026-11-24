import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'
import { getHydrationAdapter, setHydrationAdapter } from '../../services/hydration'
import { encryptRows } from '../../services/DataProvider/encryptionHelpers'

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

	it('CAPIFlatClientDataProvider populates decrypted cache on SSR hydration for pre-encrypted off-page rows', async () => {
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

	it('CAPITreeClientDataProvider populates decrypted cache and _decryptedNodeMap for pre-encrypted SSR tree rows including unexpanded children', async () => {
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
		expect(provider.getDecryptedRow(2)).toMatchObject({ id: 2, parentId: 1, name: 'Child' })
		expect((provider as any)._decryptedNodeMap.get(1)).toMatchObject({ id: 1, parentId: null, name: 'Root' })
		expect((provider as any)._decryptedNodeMap.get(2)).toMatchObject({ id: 2, parentId: 1, name: 'Child' })
	})
})
