import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { IDataResult } from '@katlux/providers'
import { globalStorage } from '../../server/utils/memoryStorage'
import exampleGet from '../../server/api/exampleDataList.get'
import examplePost from '../../server/api/exampleDataList.post'
import examplePut from '../../server/api/exampleDataList.put'
import exampleDelete from '../../server/api/exampleDataList.delete'
import treeGet from '../../server/api/treeDataList.get'
import treePost from '../../server/api/treeDataList.post'
import treePut from '../../server/api/treeDataList.put'
import treeDelete from '../../server/api/treeDataList.delete'

interface MockEvent {
	method: string
	query: Record<string, unknown>
	body?: unknown
	headers: Record<string, string>
	responseHeaders: Record<string, string>
	statusCode: number
}

const createMockEvent = (options: Partial<MockEvent> = {}): MockEvent => ({
	method: options.method ?? 'GET',
	query: options.query ?? {},
	body: options.body,
	headers: options.headers ?? {},
	responseHeaders: {},
	statusCode: 200,
})

// Stub Nitro / H3 auto-imported globals before importing server handlers
vi.stubGlobal('defineEventHandler', <T extends (...args: never[]) => unknown>(handler: T) => handler)
vi.stubGlobal('getQuery', (event: MockEvent) => event.query)
vi.stubGlobal('readBody', async (event: MockEvent) => event.body)
vi.stubGlobal('getRequestHeader', (event: MockEvent, name: string) => event.headers[name.toLowerCase()])
vi.stubGlobal('setResponseHeader', (event: MockEvent, name: string, value: string) => {
	event.responseHeaders[name] = value
})
vi.stubGlobal('setResponseStatus', (event: MockEvent, code: number) => {
	event.statusCode = code
})
vi.stubGlobal('createError', (input: { statusCode: number; statusMessage: string }) => {
	const err = new Error(input.statusMessage) as Error & { statusCode: number; statusMessage: string }
	err.statusCode = input.statusCode
	err.statusMessage = input.statusMessage
	return err
})

const mockSessionStore = new Map<string, unknown>()
const mockSessionCache = {
	get: vi.fn(async (key: string) => mockSessionStore.get(key) ?? null),
	set: vi.fn(async (key: string, value: unknown) => {
		mockSessionStore.set(key, value)
	}),
	removeByPrefix: vi.fn(async (prefix: string) => {
		for (const key of Array.from(mockSessionStore.keys())) {
			if (key.startsWith(prefix)) {
				mockSessionStore.delete(key)
			}
		}
	}),
}
const mockAppCache = {
	removeByPrefix: vi.fn(async () => {}),
}

vi.mock('@katlux/providers', async (importOriginal) => {
	const actual = await importOriginal<typeof import('@katlux/providers')>()
	return {
		...actual,
		CServerSessionCache: {
			getInstance: () => mockSessionCache,
		},
		CApplicationCache: {
			getInstance: () => mockAppCache,
		},
	}
})

type TH3Event = Parameters<typeof exampleGet>[0]
const asH3Event = (event: MockEvent): TH3Event => event as unknown as TH3Event

describe('Showcase CRUD API endpoints and GET-only caching', () => {
	beforeEach(() => {
		mockSessionStore.clear()
		vi.clearAllMocks()
	})

	describe('routeRules configuration', () => {
		it('does not apply route-level cache rules to write-capable CRUD endpoints', () => {
			const configSource = readFileSync(
				resolve(__dirname, '../../nuxt.config.ts'),
				'utf-8'
			)
			expect(configSource).not.toMatch(/['"]\/api\/exampleDataList['"]\s*:\s*\{\s*cache/)
			expect(configSource).not.toMatch(/['"]\/api\/treeDataList['"]\s*:\s*\{\s*cache/)
		})
	})

	describe('/api/exampleDataList CRUD and GET caching', () => {
		beforeEach(() => {
			globalStorage.datatable = [
				{ id: 1, name: 'Alice Smith', email: 'alice@example.com' },
				{ id: 2, name: 'Bob Jones', email: 'bob@example.com' },
			]
		})

		it('caches GET responses and sets ETag and Cache-Control headers', async () => {
			const event1 = createMockEvent({ method: 'GET', query: { pageNumber: '1', pageSize: '10' } })
			const res1 = await exampleGet(asH3Event(event1))

			expect(res1.rowCount).toBe(2)
			expect(res1.rows).toHaveLength(2)
			expect(event1.responseHeaders['ETag']).toBeTruthy()
			expect(event1.responseHeaders['Cache-Control']).toContain('public')
			expect(mockSessionCache.set).toHaveBeenCalledTimes(1)

			// Subsequent GET should hit cache
			const event2 = createMockEvent({ method: 'GET', query: { pageNumber: '1', pageSize: '10' } })
			const res2 = await exampleGet(asH3Event(event2))
			expect(res2.rowCount).toBe(2)
			expect(mockSessionCache.set).toHaveBeenCalledTimes(1)
		})

		it('sets Cache-Control: no-store when bust query param is present', async () => {
			const event = createMockEvent({ method: 'GET', query: { bust: '1' } })
			await exampleGet(asH3Event(event))
			expect(event.responseHeaders['Cache-Control']).toBe('no-store')
		})

		it('executes POST, PUT, and DELETE without caching and invalidates GET cache immediately', async () => {
			// Prime GET cache
			const initialGet = createMockEvent({ method: 'GET' })
			const initialRes = await exampleGet(asH3Event(initialGet))
			expect(initialRes.rowCount).toBe(2)

			// POST creates a new record and invalidates GET cache
			const postEvent = createMockEvent({
				method: 'POST',
				body: { name: 'Charlie Day', email: 'charlie@example.com' },
			})
			const postRes = await examplePost(asH3Event(postEvent))
			expect(postRes.success).toBe(true)
			expect(mockSessionCache.removeByPrefix).toHaveBeenCalledWith('/api/exampleDataList', postEvent)
			expect(mockAppCache.removeByPrefix).toHaveBeenCalledWith('/api/exampleDataList', postEvent)

			const createdId = postRes.user.id
			const afterPostRes = await exampleGet(asH3Event(createMockEvent({ method: 'GET' })))
			expect(afterPostRes.rowCount).toBe(3)
			expect(afterPostRes.rows.some((r) => r.id === createdId && r.name === 'Charlie Day')).toBe(true)

			// PUT updates the record and invalidates GET cache
			const putEvent = createMockEvent({
				method: 'PUT',
				body: { id: createdId, name: 'Charlie Updated', email: 'charlie.updated@example.com' },
			})
			const putRes = await examplePut(asH3Event(putEvent))
			expect(putRes.success).toBe(true)
			expect(mockSessionCache.removeByPrefix).toHaveBeenCalledWith('/api/exampleDataList', putEvent)

			const afterPutRes = await exampleGet(asH3Event(createMockEvent({ method: 'GET' })))
			expect(afterPutRes.rows.find((r) => r.id === createdId)).toEqual({
				id: createdId,
				name: 'Charlie Updated',
				email: 'charlie.updated@example.com',
			})

			// DELETE removes the record and invalidates GET cache
			const deleteEvent = createMockEvent({
				method: 'DELETE',
				body: { id: createdId },
			})
			const deleteRes = await exampleDelete(asH3Event(deleteEvent))
			expect(deleteRes.success).toBe(true)
			expect(mockSessionCache.removeByPrefix).toHaveBeenCalledWith('/api/exampleDataList', deleteEvent)

			const afterDeleteRes = await exampleGet(asH3Event(createMockEvent({ method: 'GET' })))
			expect(afterDeleteRes.rowCount).toBe(2)
			expect(afterDeleteRes.rows.some((r) => r.id === createdId)).toBe(false)
		})

		it('returns 400/404 validation errors on invalid write payloads', async () => {
			await expect(
				examplePost(asH3Event(createMockEvent({ method: 'POST', body: { name: 'No Email' } })))
			).rejects.toMatchObject({ statusCode: 400 })

			await expect(
				examplePut(asH3Event(createMockEvent({ method: 'PUT', body: { id: 99999, name: 'X', email: 'x@e.com' } })))
			).rejects.toMatchObject({ statusCode: 404 })

			await expect(
				exampleDelete(asH3Event(createMockEvent({ method: 'DELETE', body: {} })))
			).rejects.toMatchObject({ statusCode: 400 })

			await expect(
				exampleDelete(asH3Event(createMockEvent({ method: 'DELETE', body: { id: 99999 } })))
			).rejects.toMatchObject({ statusCode: 404 })
		})
	})

	describe('/api/treeDataList CRUD and GET caching', () => {
		beforeEach(() => {
			globalStorage.treeData = [
				{ id: 1, parentId: null, name: 'Documents', size: '-', type: 'folder', modified: '2026-01-15' },
				{ id: 2, parentId: 1, name: 'Resume.pdf', size: '125 KB', type: 'file', modified: '2026-01-10' },
			]
		})

		it('caches GET responses, sets ETag/Cache-Control, and returns 304 on matching If-None-Match', async () => {
			const event1 = createMockEvent({ method: 'GET' })
			const res1 = await treeGet(asH3Event(event1)) as IDataResult

			expect(res1.rowCount).toBe(2)
			expect(event1.responseHeaders['ETag']).toBeTruthy()
			expect(event1.responseHeaders['Cache-Control']).toContain('public')
			expect(mockSessionCache.set).toHaveBeenCalledTimes(1)

			const event2 = createMockEvent({
				method: 'GET',
				headers: { 'if-none-match': event1.responseHeaders['ETag'] },
			})
			const res2 = await treeGet(asH3Event(event2))
			expect(event2.statusCode).toBe(304)
			expect(res2).toBe('')
		})

		it('executes POST, PUT, and DELETE without caching and invalidates GET cache immediately', async () => {
			// Prime GET cache
			const initialRes = await treeGet(asH3Event(createMockEvent({ method: 'GET' }))) as IDataResult
			expect(initialRes.rowCount).toBe(2)

			// POST creates a new tree item and invalidates GET cache
			const postEvent = createMockEvent({
				method: 'POST',
				body: { parentId: 1, name: 'Notes.txt', type: 'file', size: '4 KB' },
			})
			const postRes = await treePost(asH3Event(postEvent))
			expect(postRes.success).toBe(true)
			expect(postRes.item.id).toBe(3)
			expect(mockSessionCache.removeByPrefix).toHaveBeenCalledWith('/api/treeDataList', postEvent)
			expect(mockAppCache.removeByPrefix).toHaveBeenCalledWith('/api/treeDataList', postEvent)

			const afterPostRes = await treeGet(asH3Event(createMockEvent({ method: 'GET' }))) as IDataResult
			expect(afterPostRes.rowCount).toBe(3)
			expect(afterPostRes.rows.some((r) => r.id === 3 && r.name === 'Notes.txt')).toBe(true)

			// PUT updates the tree item and invalidates GET cache
			const putEvent = createMockEvent({
				method: 'PUT',
				body: { id: 3, name: 'Notes-v2.txt', size: '8 KB' },
			})
			const putRes = await treePut(asH3Event(putEvent))
			expect(putRes.success).toBe(true)
			expect(putRes.item.name).toBe('Notes-v2.txt')
			expect(mockSessionCache.removeByPrefix).toHaveBeenCalledWith('/api/treeDataList', putEvent)

			const afterPutRes = await treeGet(asH3Event(createMockEvent({ method: 'GET' }))) as IDataResult
			expect(afterPutRes.rows.find((r) => r.id === 3)?.name).toBe('Notes-v2.txt')

			// DELETE removes multiple tree items and invalidates GET cache
			const deleteEvent = createMockEvent({
				method: 'DELETE',
				body: { id: [2, 3] },
			})
			const deleteRes = await treeDelete(asH3Event(deleteEvent))
			expect(deleteRes.success).toBe(true)
			expect(deleteRes.message).toContain('2 record(s) deleted')
			expect(mockSessionCache.removeByPrefix).toHaveBeenCalledWith('/api/treeDataList', deleteEvent)

			const afterDeleteRes = await treeGet(asH3Event(createMockEvent({ method: 'GET' }))) as IDataResult
			expect(afterDeleteRes.rowCount).toBe(1)
			expect(afterDeleteRes.rows.map((r) => r.id)).toEqual([1])
		})

		it('returns 400/404 validation errors on invalid tree write payloads', async () => {
			await expect(
				treePost(asH3Event(createMockEvent({ method: 'POST', body: { name: 'Missing Type' } })))
			).rejects.toMatchObject({ statusCode: 400 })

			await expect(
				treePut(asH3Event(createMockEvent({ method: 'PUT', body: { id: 99999, name: 'Ghost' } })))
			).rejects.toMatchObject({ statusCode: 404 })

			await expect(
				treeDelete(asH3Event(createMockEvent({ method: 'DELETE', body: {} })))
			).rejects.toMatchObject({ statusCode: 400 })

			await expect(
				treeDelete(asH3Event(createMockEvent({ method: 'DELETE', body: { id: 99999 } })))
			).rejects.toMatchObject({ statusCode: 404 })
		})
	})
})
