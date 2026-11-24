import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CAPIFlatClientDataProvider } from '../../services/DataProvider/CAPIFlatClientDataProvider'
import { CAPITreeClientDataProvider } from '../../services/DataProvider/CAPITreeClientDataProvider'

describe('BUG-102: Optimistic mutations on sparse onDemand buffers', () => {
	beforeEach(() => {
		vi.restoreAllMocks()
	})

	it('CAPIFlatClientDataProvider: create() with direct item response preserves sparse onDemand buffer, hasMore, and does not double-count rowCount on loadBatch()', async () => {
		const provider = new CAPIFlatClientDataProvider<any>()
		provider.batchSize = 2
		provider.batchLoad = 'onDemand'
		provider.pageSize = 2

		const registerRequest = vi.fn(async (_url: string, opts: any) => {
			if (opts?.method === 'POST') {
				return { id: 99, name: 'Created Item' }
			}
			const page = opts?.query?.pageNumber ?? 1
			if (page === 1) {
				return { rows: [{ id: 1, name: 'Row 1' }, { id: 2, name: 'Row 2' }], rowCount: 4 }
			}
			if (page === 2) {
				return { rows: [{ id: 3, name: 'Row 3' }, { id: 4, name: 'Row 4' }], rowCount: 5 }
			}
			return { rows: [], rowCount: 5 }
		})
		provider.requestProvider = { registerRequest } as any

		await provider.setAPIUrl('/api/items')
		expect(provider.rowCount).toBe(4)
		expect(provider.hasMore).toBe(true)

		await provider.create({ name: 'Created Item' })
		expect(provider.rowCount).toBe(5)
		expect((provider as any)._expectedRowCount).toBe(5)
		expect(provider.hasMore).toBe(true)
		expect(provider.allData.some(r => r?.id === 99)).toBe(true)

		await provider.loadBatch(2)
		expect(provider.rowCount).toBe(5)
		expect((provider as any)._expectedRowCount).toBe(5)
		expect(provider.allData.some(r => r?.id === 99)).toBe(true)
		expect(provider.allData.some(r => r?.id === 3)).toBe(true)
	})

	it('CAPIFlatClientDataProvider: delete() of unloaded-batch ID decrements rowCount and filters it out if batch is later loaded', async () => {
		const provider = new CAPIFlatClientDataProvider<any>()
		provider.batchSize = 2
		provider.batchLoad = 'onDemand'
		provider.pageSize = 2

		const registerRequest = vi.fn(async (_url: string, opts: any) => {
			if (opts?.method === 'DELETE') {
				return { success: true }
			}
			const page = opts?.query?.pageNumber ?? 1
			if (page === 1) {
				return { rows: [{ id: 1, name: 'Row 1' }, { id: 2, name: 'Row 2' }], rowCount: 4 }
			}
			if (page === 2) {
				return { rows: [{ id: 3, name: 'Row 3' }, { id: 4, name: 'Row 4' }], rowCount: 3 }
			}
			return { rows: [], rowCount: 3 }
		})
		provider.requestProvider = { registerRequest } as any

		await provider.setAPIUrl('/api/items')
		expect(provider.rowCount).toBe(4)

		await provider.delete([{ id: 3 }])
		expect(provider.rowCount).toBe(3)
		expect((provider as any)._expectedRowCount).toBe(3)

		await provider.loadBatch(2)
		expect(provider.rowCount).toBe(3)
		expect(provider.allData.some(r => r?.id === 3)).toBe(false)
		expect(provider.allData.some(r => r?.id === 4)).toBe(true)
	})

	it('CAPITreeClientDataProvider: create() and delete() maintain _expectedRowCount and rowCount in onDemand mode', async () => {
		const provider = new CAPITreeClientDataProvider<any>()
		provider.batchSize = 2
		provider.batchLoad = 'onDemand'
		provider.pageSize = 2

		const registerRequest = vi.fn(async (_url: string, opts: any) => {
			if (opts?.method === 'POST') {
				return { id: 99, name: 'New Node', parentId: null }
			}
			if (opts?.method === 'DELETE') {
				return { success: true }
			}
			const page = opts?.query?.pageNumber ?? 1
			if (page === 1) {
				return { rows: [{ id: 1, name: 'Node 1', parentId: null }, { id: 2, name: 'Node 2', parentId: null }], rowCount: 4 }
			}
			return { rows: [], rowCount: 4 }
		})
		provider.requestProvider = { registerRequest } as any

		await provider.setAPIUrl('/api/tree')
		expect((provider as any)._expectedRowCount).toBe(4)

		await provider.create({ name: 'New Node', parentId: null })
		expect((provider as any)._expectedRowCount).toBe(5)

		await provider.delete([{ id: 3 }])
		expect((provider as any)._expectedRowCount).toBe(4)
	})
})
