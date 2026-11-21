import { describe, it, expect, vi, afterEach } from 'vitest'
import {
	generateQueueId,
	resolveFullRequestUrl,
	serializeQueueBody,
	reconstituteQueueBody,
	normalizeHeadersRecord,
	sanitizeQueuedOptions
} from './queueSerializationHelpers'

describe('queueSerializationHelpers branch coverage', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('generateQueueId covers randomUUID, getRandomValues, and Math.random fallbacks', () => {
		expect(typeof generateQueueId()).toBe('string')
		const origCrypto = globalThis.crypto
		vi.stubGlobal('crypto', {
			getRandomValues: (arr: Uint8Array) => { arr.fill(10); return arr }
		})
		expect(generateQueueId()).toMatch(/^[0-9a-z]+(0a){8}$/i)

		vi.stubGlobal('crypto', undefined)
		expect(typeof generateQueueId()).toBe('string')
		vi.stubGlobal('crypto', origCrypto)
	})

	it('resolveFullRequestUrl handles empty, string, object, array, and existing query params', () => {
		expect(resolveFullRequestUrl('/api/test')).toBe('/api/test')
		expect(resolveFullRequestUrl('/api/test', 'a=1')).toBe('/api/test?a=1')
		expect(resolveFullRequestUrl('/api/test?x=0', 'a=1')).toBe('/api/test?x=0&a=1')
		expect(resolveFullRequestUrl('/api/test', { a: 1, b: [2, 3], c: undefined, d: null })).toBe('/api/test?a=1&b=2&b=3')
		expect(resolveFullRequestUrl('/api/test?x=0', { a: 1 })).toBe('/api/test?x=0&a=1')
		expect(resolveFullRequestUrl('/api/test', { a: undefined })).toBe('/api/test')
		expect(resolveFullRequestUrl('/api/test', 123)).toBe('/api/test')
	})

	it('serializeQueueBody and reconstituteQueueBody round-trip FormData, File, Blob, ArrayBuffer, Uint8Array, URLSearchParams, and primitives', async () => {
		expect(await serializeQueueBody(null)).toBeNull()
		expect(await serializeQueueBody(undefined)).toBeUndefined()
		expect(reconstituteQueueBody(null)).toBeNull()
		expect(reconstituteQueueBody('str')).toBe('str')
		expect(reconstituteQueueBody({ plain: 1 })).toEqual({ plain: 1 })

		// File
		const file = new File(['hello'], 'hello.txt', { type: 'text/plain', lastModified: 12345 })
		const serFile = await serializeQueueBody(file)
		expect(serFile.__katlux_type).toBe('File')
		const recFile = reconstituteQueueBody(serFile)
		expect(recFile).toBeInstanceOf(File)
		expect(recFile.name).toBe('hello.txt')

		// Blob
		const blob = new Blob(['world'], { type: 'text/plain' })
		const serBlob = await serializeQueueBody(blob)
		expect(serBlob.__katlux_type).toBe('Blob')
		const recBlob = reconstituteQueueBody(serBlob)
		expect(recBlob).toBeInstanceOf(Blob)

		// ArrayBuffer
		const ab = new Uint8Array([1, 2, 3]).buffer
		const serAb = await serializeQueueBody(ab)
		expect(serAb.__katlux_type).toBe('ArrayBuffer')
		const recAb = reconstituteQueueBody(serAb)
		expect(recAb).toBeInstanceOf(ArrayBuffer)

		// Uint8Array
		const u8 = new Uint8Array([4, 5, 6])
		const serU8 = await serializeQueueBody(u8)
		expect(serU8.__katlux_type).toBe('Uint8Array')
		expect(reconstituteQueueBody(serU8)).toEqual(u8)

		// URLSearchParams
		const usp = new URLSearchParams('a=1&b=2')
		const serUsp = await serializeQueueBody(usp)
		expect(serUsp.__katlux_type).toBe('URLSearchParams')
		expect(reconstituteQueueBody(serUsp).toString()).toBe('a=1&b=2')

		// FormData
		const fd = new FormData()
		fd.append('text', 'val')
		fd.append('file', file)
		fd.append('blob', blob)
		const serFd = await serializeQueueBody(fd)
		expect(serFd.__katlux_type).toBe('FormData')
		const recFd = reconstituteQueueBody(serFd)
		expect(recFd).toBeInstanceOf(FormData)
	})

	it('normalizeHeadersRecord handles null, forEach, array, and plain object with stripSensitive', () => {
		expect(normalizeHeadersRecord(null)).toEqual({})
		const h = new Headers({ Authorization: 'Bearer x', 'X-Custom': '1' })
		expect(normalizeHeadersRecord(h, true)).toEqual({ 'X-Custom': '1' })
		expect(normalizeHeadersRecord([['Cookie', 'a=1'], ['Accept', 'json']], true)).toEqual({ '0': 'Cookie,a=1', '1': 'Accept,json' })
		expect(normalizeHeadersRecord({ 'Set-Cookie': 's', 'X-Ok': 'yes' }, true)).toEqual({ 'X-Ok': 'yes' })
		expect(normalizeHeadersRecord({ Authorization: 'keep' }, false)).toEqual({ Authorization: 'keep' })
	})

	it('sanitizeQueuedOptions handles empty, encrypted binary payload metadata stripping, circular query/body, and maxPayloadSizeBytes', async () => {
		expect(await sanitizeQueuedOptions(null, 1024)).toEqual({})

		const res = await sanitizeQueuedOptions({
			method: 'POST',
			credentials: 'include',
			headers: { Authorization: 'secret', 'X-Test': 'ok' },
			query: { page: 1 },
			body: {
				__katlux_encrypted_binary_payload: true,
				encryption: { kid: 'k1', bindRequestContextAad: true, aad: 'aad', algorithm: 'AES-GCM' },
				key: 'secret-key'
			}
		}, 10_000)

		expect(res.headers).toEqual({ 'X-Test': 'ok' })
		expect(res.body.kid).toBe('k1')
		expect(res.body.encryption).toBeUndefined()
		expect(res.body.key).toBeUndefined()

		const circular: any = {}
		circular.self = circular
		await expect(sanitizeQueuedOptions({ query: circular }, 1024)).rejects.toThrow('Failed to serialize request query parameters')
		await expect(sanitizeQueuedOptions({ body: circular }, 1024)).rejects.toThrow('Failed to serialize request body')
		await expect(sanitizeQueuedOptions({ body: { big: 'x'.repeat(200) } }, 50)).rejects.toThrow('exceeds maximum allowed size')
	})
})
