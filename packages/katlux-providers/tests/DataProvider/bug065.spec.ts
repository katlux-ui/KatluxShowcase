import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { EDataFilterOperator, type IDataResult } from '../../services/types'

describe('BUG-065: Decrypted Row Cache Invalidation on Mutation, Refresh, Key Rotation & allData Replacement', () => {
	const KEY_A = 'bug065-primary-secret-key-32byte!'
	const KEY_B = 'bug065-rotated-secret-key-32byte!'

	beforeEach(() => {
		vi.restoreAllMocks()
	})

	afterEach(() => {
		vi.useRealTimers()
		vi.unstubAllGlobals()
	})

	describe('1. AEncryptedClientProvider & CFlatClientDataProvider cache lifecycle', () => {
		it('evictDecryptedRow removes both object reference and ID entries (including string/numeric ID variants)', async () => {
			const provider = new CFlatClientDataProvider<{ id: number; secret: string }>({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: KEY_A,
					fields: ['secret'],
					decryptedCache: true
				}
			})

			await provider.setData([
				{ id: 1, secret: 'alpha' },
				{ id: 2, secret: 'beta' }
			])

			const row1 = provider.allData[0]
			const row2 = provider.allData[1]
			expect((provider.getDecryptedRow(row1) as any)?.secret).toBe('alpha')
			expect((provider.getDecryptedRow(1) as any)?.secret).toBe('alpha')
			expect((provider.getDecryptedRow(row2) as any)?.secret).toBe('beta')

			// Evict by object reference
			provider.evictDecryptedRow(row1)
			expect((provider as any)._decryptedRefCache.has(row1)).toBe(false)
			expect(provider.getDecryptedRow(row1)).toBeUndefined()
			expect(provider.getDecryptedRow(1)).toBeUndefined()

			// Positive companion: unrelated row2 remains cached; evicting by string ID clears numeric ID key too
			expect((provider.getDecryptedRow(2) as any)?.secret).toBe('beta')
			provider.evictDecryptedRow('2')
			expect(provider.getDecryptedRow(2)).toBeUndefined()
		})

		it('clears _decryptedCache when allData is reassigned, refresh() is called, or setEncryption() rotates keys', async () => {
			const provider = new CFlatClientDataProvider<{ id: number; secret: string }>({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: KEY_A,
					fields: ['secret'],
					decryptedCache: true
				}
			})

			await provider.setData([
				{ id: 1, secret: 'initial-a' },
				{ id: 2, secret: 'initial-b' }
			])
			const firstRef = provider.allData[0]
			expect((provider.getDecryptedRow(1) as any)?.secret).toBe('initial-a')

			// Reassigning allData directly must clear stale decrypted entries
			const cryptoA = new CWebCryptoEncryptionProvider(KEY_A)
			const replacedEncrypted = await cryptoA.encrypt(
				[{ id: 1, secret: 'replaced-a' }],
				{ fields: ['secret'] }
			)
			provider.allData = replacedEncrypted as any
			expect((provider as any)._decryptedRefCache.has(firstRef)).toBe(false)
			expect(provider.getDecryptedRow(1)).toBeUndefined()

			await provider.loadPageData()
			expect((provider.pageData[0] as any).secret).toBe('replaced-a')
			expect((provider.getDecryptedRow(1) as any)?.secret).toBe('replaced-a')

			// refresh() clears _decryptedCache and re-decrypts cleanly
			const clearSpy = vi.spyOn(provider, 'clearDecryptedCache')
			await provider.refresh()
			expect(clearSpy).toHaveBeenCalled()
			expect((provider.pageData[0] as any).secret).toBe('replaced-a')

			// setEncryption() clears _decryptedCache immediately on key rotation
			provider.setEncryption({
				enabled: true,
				key: KEY_B,
				fields: ['secret'],
				decryptedCache: true
			})
			expect(provider.getDecryptedRow(1)).toBeUndefined()
			expect((provider as any)._decryptedCache.size).toBe(0)
		})
	})

	describe('2. CAPIFlatClientDataProvider update/delete/refresh/sorting/filtering with decryptedCache', () => {
		it('updates pageData, getDecryptedRow, filtering, and sorting immediately after update() and evicts on delete()', async () => {
			const provider = new CAPIFlatClientDataProvider<{ id: number; secret: string }>({
				apiUrl: '/api/flat-enc',
				idKey: 'id',
				pageSize: 10,
				refreshOnMutation: false,
				encryption: {
					enabled: true,
					key: KEY_A,
					fields: ['secret'],
					decryptedCache: true
				}
			})

			let serverRows = [
				{ id: 1, secret: 'Bravo' },
				{ id: 2, secret: 'Charlie' }
			]

			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
				const method = options?.method || 'GET'
				if (method === 'PUT') return { item: options?.body }
				if (method === 'DELETE') return { success: true }
				const payload: IDataResult = { rowCount: serverRows.length, rows: serverRows }
				;(provider.requestProvider as any).invokeDataReceivedCallback(payload, options?._generation, url)
				return payload
			})

			await provider.setSortList([{ field: 'secret', direction: 'asc' }], true)
			await provider.refreshData()

			expect(provider.pageData.map(r => r.secret)).toEqual(['Bravo', 'Charlie'])

			// Update id=2 from 'Charlie' -> 'Alpha' so sort order flips to ['Alpha', 'Bravo']
			const oldRow2Ref = provider.allData[1]
			await provider.update({ id: 2, secret: 'Alpha' })

			expect((provider as any)._decryptedRefCache.has(oldRow2Ref)).toBe(false)
			expect((provider.getDecryptedRow(2) as any)?.secret).toBe('Alpha')
			expect(provider.pageData.map(r => r.secret)).toEqual(['Alpha', 'Bravo'])

			// Negative filter check: old value must NOT match
			await provider.setFilter({
				active: true,
				field: { secret: 'Charlie' },
				operator: EDataFilterOperator.Equal
			}, true)
			expect(provider.filteredData).toEqual([])
			expect(provider.pageData).toEqual([])

			// Positive filter check: new value MUST match
			await provider.setFilter({
				active: true,
				field: { secret: 'Alpha' },
				operator: EDataFilterOperator.Equal
			}, true)
			expect(provider.pageData.length).toBe(1)
			expect(provider.pageData[0].id).toBe(2)

			// Delete id=2 -> evicted from _decryptedCache while id=1 stays cached
			await provider.setFilter(null, true)
			await provider.delete([{ id: 2, secret: 'Alpha' }])
			expect(provider.getDecryptedRow(2)).toBeUndefined()
			expect((provider.getDecryptedRow(1) as any)?.secret).toBe('Bravo')

			// Refresh with new server state clears stale entries
			serverRows = [{ id: 1, secret: 'ServerUpdatedBravo' }]
			await provider.refresh(true)
			expect(provider.pageData.map(r => r.secret)).toEqual(['ServerUpdatedBravo'])
			expect((provider.getDecryptedRow(1) as any)?.secret).toBe('ServerUpdatedBravo')
		})
	})

	describe('3. CTreeClientDataProvider & CAPITreeClientDataProvider cache invalidation', () => {
		it('clears _decryptedCache and _decryptedNodeMap on allData replacement, refresh(), and setEncryption() in CTreeClientDataProvider', async () => {
			const tree = new CTreeClientDataProvider<{ id: number; parentId: number | null; secret: string }>({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 10,
				expandedByDefault: true,
				encryption: {
					enabled: true,
					key: KEY_A,
					fields: ['secret'],
					decryptedCache: true
				}
			})

			await tree.setData([
				{ id: 1, parentId: null, secret: 'RootOld' },
				{ id: 2, parentId: 1, secret: 'ChildOld' }
			])

			expect((tree.getDecryptedRow(1) as any)?.secret).toBe('RootOld')
			expect((tree as any)._decryptedNodeMap.get(1)?.secret).toBe('RootOld')

			// Direct allData replacement must clear both _decryptedCache and _decryptedNodeMap
			const cryptoA = new CWebCryptoEncryptionProvider(KEY_A)
			const newEncRows = await cryptoA.encrypt(
				[
					{ id: 1, parentId: null, secret: 'RootReplaced' },
					{ id: 2, parentId: 1, secret: 'ChildReplaced' }
				],
				{ fields: ['secret'] }
			)
			tree.allData = newEncRows as any
			expect(tree.getDecryptedRow(1)).toBeUndefined()
			expect((tree as any)._decryptedNodeMap.size).toBe(0)

			await tree.loadPageData()
			expect(tree.pageData.map(r => r.secret)).toEqual(['RootReplaced', 'ChildReplaced'])

			// refresh() clears both caches and reloads cleanly
			const clearSpy = vi.spyOn(tree, 'clearDecryptedCache')
			await tree.refresh()
			expect(clearSpy).toHaveBeenCalled()
			expect(tree.pageData.map(r => r.secret)).toEqual(['RootReplaced', 'ChildReplaced'])

			// setEncryption() clears both _decryptedCache and _decryptedNodeMap
			tree.setEncryption({
				enabled: true,
				key: KEY_B,
				fields: ['secret'],
				decryptedCache: true
			})
			expect(tree.getDecryptedRow(1)).toBeUndefined()
			expect((tree as any)._decryptedNodeMap.size).toBe(0)
		})

		it('invalidates stale decrypted cache on update(), delete(), refresh(), and setAPIUrl() in CAPITreeClientDataProvider', async () => {
			const apiTree = new CAPITreeClientDataProvider<{ id: number; parentId: number | null; secret: string }>({
				apiUrl: '/api/tree-a',
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 10,
				expandedByDefault: true,
				refreshOnMutation: false,
				encryption: {
					enabled: true,
					key: KEY_A,
					fields: ['secret'],
					decryptedCache: true
				}
			})

			let serverTreeA = [
				{ id: 1, parentId: null, secret: 'ParentBravo' },
				{ id: 2, parentId: 1, secret: 'ChildZulu' },
				{ id: 3, parentId: 1, secret: 'ChildBravo' }
			]

			vi.spyOn(apiTree.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
				const method = options?.method || 'GET'
				if (method === 'PUT') return { item: options?.body }
				if (method === 'DELETE') return { success: true }
				const rows = url === '/api/tree-b'
					? [{ id: 10, parentId: null, secret: 'EndpointBRoot' }]
					: serverTreeA
				const payload: IDataResult = { rowCount: rows.length, rows }
				;(apiTree.requestProvider as any).invokeDataReceivedCallback(payload, options?._generation, url)
				return payload
			})

			await apiTree.setSortList([{ field: 'secret', direction: 'asc' }], true)
			await apiTree.refreshData()

			expect(apiTree.pageData.map(r => r.secret)).toEqual(['ParentBravo', 'ChildBravo', 'ChildZulu'])
			expect((apiTree.getDecryptedRow(2) as any)?.secret).toBe('ChildZulu')

			// 1. update() invalidates old entry and reflects updated value in pageData, getDecryptedRow, sorting, and filtering
			const oldChild2Ref = apiTree.allData[1]
			await apiTree.update({ id: 2, parentId: 1, secret: 'ChildAlpha' })

			expect((apiTree as any)._decryptedRefCache.has(oldChild2Ref)).toBe(false)
			expect((apiTree.getDecryptedRow(2) as any)?.secret).toBe('ChildAlpha')
			expect((apiTree as any)._decryptedNodeMap.get(2)?.secret).toBe('ChildAlpha')
			// Sorted ascending: ChildAlpha now precedes ChildBravo
			expect(apiTree.pageData.map(r => r.secret)).toEqual(['ParentBravo', 'ChildAlpha', 'ChildBravo'])

			// Negative filter check: old value must NOT match
			await apiTree.setFilter({
				active: true,
				field: { secret: 'ChildZulu' },
				operator: EDataFilterOperator.Equal
			}, true)
			expect(apiTree.filteredData).toEqual([])

			// Positive filter check: updated value MUST match (plus its parent in tree hierarchy)
			await apiTree.setFilter({
				active: true,
				field: { secret: 'ChildAlpha' },
				operator: EDataFilterOperator.Equal
			}, true)
			expect(apiTree.pageData.some(r => r.id === 2 && r.secret === 'ChildAlpha')).toBe(true)

			// 2. delete() removes plaintext from both _decryptedCache and _decryptedNodeMap
			await apiTree.setFilter(null, true)
			await apiTree.delete([{ id: 3, parentId: 1, secret: 'ChildBravo' }])
			expect(apiTree.getDecryptedRow(3)).toBeUndefined()
			expect((apiTree as any)._decryptedNodeMap.get(3)).toBeUndefined()
			// Non-deleted node remains intact
			expect((apiTree.getDecryptedRow(2) as any)?.secret).toBe('ChildAlpha')

			// 3. refresh() clears stale cache and reflects updated server data
			serverTreeA = [{ id: 1, parentId: null, secret: 'ParentRefreshed' }]
			await apiTree.refresh(true)
			expect(apiTree.getDecryptedRow(2)).toBeUndefined()
			expect((apiTree as any)._decryptedNodeMap.get(2)).toBeUndefined()
			expect(apiTree.pageData.map(r => r.secret)).toEqual(['ParentRefreshed'])

			// 4. setAPIUrl() clears previous endpoint cache
			await apiTree.setAPIUrl('/api/tree-b')
			expect(apiTree.getDecryptedRow(1)).toBeUndefined()
			expect((apiTree as any)._decryptedNodeMap.get(1)).toBeUndefined()
			expect(apiTree.pageData.map(r => r.secret)).toEqual(['EndpointBRoot'])
		})

		it('handles preEncrypted updates and deletes cleanly in CAPITreeClientDataProvider', async () => {
			const cryptoA = new CWebCryptoEncryptionProvider(KEY_A)
			const initialEnc = await cryptoA.encrypt(
				[
					{ id: 1, parentId: null, secret: 'PreEncOld' },
					{ id: 2, parentId: 1, secret: 'PreEncChild' }
				],
				{ fields: ['secret'] }
			)
			const updatedEnc = await cryptoA.encrypt(
				[{ id: 1, parentId: null, secret: 'PreEncNew' }],
				{ fields: ['secret'] }
			)

			const apiTree = new CAPITreeClientDataProvider<any>({
				apiUrl: '/api/tree-pre',
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 10,
				expandedByDefault: true,
				refreshOnMutation: false,
				encryption: {
					enabled: true,
					preEncrypted: true,
					key: KEY_A,
					fields: ['secret'],
					decryptedCache: true
				}
			})

			vi.spyOn(apiTree.requestProvider, 'registerRequest').mockImplementation(async (url, options) => {
				const method = options?.method || 'GET'
				if (method === 'PUT') return { item: options?.body }
				if (method === 'DELETE') return { success: true }
				const payload: IDataResult = { rowCount: initialEnc.length, rows: initialEnc }
				;(apiTree.requestProvider as any).invokeDataReceivedCallback(payload, options?._generation, url)
				return payload
			})

			await apiTree.refreshData()
			expect((apiTree.getDecryptedRow(1) as any)?.secret).toBe('PreEncOld')

			await apiTree.update(updatedEnc[0])
			expect((apiTree.getDecryptedRow(1) as any)?.secret).toBe('PreEncNew')
			expect(apiTree.pageData.find(r => r.id === 1)?.secret).toBe('PreEncNew')

			await apiTree.delete([initialEnc[1]])
			expect(apiTree.getDecryptedRow(2)).toBeUndefined()
			expect((apiTree as any)._decryptedNodeMap.get(2)).toBeUndefined()
		})
	})
})

