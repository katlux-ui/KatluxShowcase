import { describe, it, expect } from 'vitest'
import {
	generateQueueId,
	resolveFullRequestUrl,
	serializeQueueBody,
} from './queueSerializationHelpers'

describe('queueSerializationHelpers — branch coverage', () => {
	it('generateQueueId returns non-empty string', () => {
		expect(typeof generateQueueId()).toBe('string')
		expect(generateQueueId().length).toBeGreaterThan(0)
	})

	it('resolveFullRequestUrl handles missing, string, and object queries', () => {
		expect(resolveFullRequestUrl('/api/items')).toBe('/api/items')
		expect(resolveFullRequestUrl('/api/items', 'a=1')).toBe('/api/items?a=1')
		expect(resolveFullRequestUrl('/api/items?x=0', 'a=1')).toBe('/api/items?x=0&a=1')
		expect(resolveFullRequestUrl('/api/items', { tag: ['a', 'b'], skip: null, undef: undefined, page: 2 })).toBe(
			'/api/items?tag=a&tag=b&page=2'
		)
		expect(resolveFullRequestUrl('/api/items', { empty: null })).toBe('/api/items')
	})

	it('serializeQueueBody handles null, FormData, Blob, File, and plain objects', async () => {
		expect(await serializeQueueBody(undefined)).toBeUndefined()
		expect(await serializeQueueBody(null)).toBeNull()
		expect(await serializeQueueBody({ ok: true })).toEqual({ ok: true })

		const blob = new Blob(['hello'], { type: 'text/plain' })
		const serBlob = await serializeQueueBody(blob)
		expect(serBlob.__katlux_type).toBe('Blob')

		const file = new File(['abc'], 'test.txt', { type: 'text/plain' })
		const serFile = await serializeQueueBody(file)
		expect(serFile.__katlux_type).toBe('File')
		expect(serFile.name).toBe('test.txt')

		const fd = new FormData()
		fd.append('field', 'val')
		fd.append('file', file)
		const serFd = await serializeQueueBody(fd)
		expect(serFd.__katlux_type).toBe('FormData')
		expect(serFd.entries).toHaveLength(2)
	})
})
