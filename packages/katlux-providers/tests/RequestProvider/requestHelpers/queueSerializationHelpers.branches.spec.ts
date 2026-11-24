import { describe, it, expect, vi, afterEach } from 'vitest'
import {
	generateQueueId,
	resolveFullRequestUrl,
	serializeQueueBody,
	reconstituteQueueBody,
	normalizeHeadersRecord,
	sanitizeQueuedOptions
} from '../../../services/RequestProvider/requestHelpers/queueSerializationHelpers'

describe('queueSerializationHelpers branch coverage', () => {
	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	describe('generateQueueId', () => {
		it('uses crypto.randomUUID when available', () => {
			const id = generateQueueId()
			expect(typeof id).toBe('string')
			expect(id.length).toBeGreaterThan(0)
		})

		it('falls back to crypto.getRandomValues when randomUUID is unavailable', () => {
			vi.stubGlobal('crypto', {
				getRandomValues: (arr: Uint8Array) => {
					for (let i = 0; i < arr.length; i++) arr[i] = i + 1
					return arr
				}
			})
			const id = generateQueueId()
			expect(id).toMatch(/0102030405060708$/)
		})

		it('falls back to Math.random when crypto is unavailable', () => {
			vi.stubGlobal('crypto', undefined)
			const id = generateQueueId()
			expect(typeof id).toBe('string')
			expect(id.length).toBeGreaterThan(0)
		})
	})

	describe('resolveFullRequestUrl', () => {
		it('returns url unchanged when query is falsy or empty object', () => {
			expect(resolveFullRequestUrl('/api/test')).toBe('/api/test')
			expect(resolveFullRequestUrl('/api/test', {})).toBe('/api/test')
			expect(resolveFullRequestUrl('/api/test', 123 as any)).toBe('/api/test')
		})

		it('appends string query with ? or &', () => {
			expect(resolveFullRequestUrl('/api/test', 'a=1')).toBe('/api/test?a=1')
			expect(resolveFullRequestUrl('/api/test?x=0', 'a=1')).toBe('/api/test?x=0&a=1')
		})

		it('appends object query including arrays and skips null/undefined', () => {
			expect(resolveFullRequestUrl('/api/test', { a: 1, b: [2, 3], c: null, d: undefined })).toBe(
				'/api/test?a=1&b=2&b=3'
			)
			expect(resolveFullRequestUrl('/api/test?x=0', { a: 'hi' })).toBe('/api/test?x=0&a=hi')
		})
	})

	describe('serializeQueueBody & reconstituteQueueBody', () => {
		it('handles null, undefined, and plain primitives/objects', async () => {
			expect(await serializeQueueBody(undefined)).toBeUndefined()
			expect(await serializeQueueBody(null)).toBeNull()
			expect(await serializeQueueBody({ a: 1 })).toEqual({ a: 1 })
			expect(reconstituteQueueBody(null)).toBeNull()
			expect(reconstituteQueueBody('str')).toBe('str')
			expect(reconstituteQueueBody({ a: 1 })).toEqual({ a: 1 })
		})

		it('serializes and reconstitutes ArrayBuffer, Uint8Array, and URLSearchParams', async () => {
			const ab = new Uint8Array([1, 2, 3]).buffer
			const serAb = await serializeQueueBody(ab)
			expect(serAb.__katlux_type).toBe('ArrayBuffer')
			const recAb = reconstituteQueueBody(serAb)
			expect(recAb).toBeInstanceOf(ArrayBuffer)
			expect(Array.from(new Uint8Array(recAb))).toEqual([1, 2, 3])

			const u8 = new Uint8Array([4, 5, 6])
			const serU8 = await serializeQueueBody(u8)
			expect(serU8.__katlux_type).toBe('Uint8Array')
			expect(Array.from(reconstituteQueueBody(serU8))).toEqual([4, 5, 6])

			const usp = new URLSearchParams('k=v&x=1')
			const serUsp = await serializeQueueBody(usp)
			expect(serUsp.__katlux_type).toBe('URLSearchParams')
			const recUsp = reconstituteQueueBody(serUsp)
			expect(recUsp).toBeInstanceOf(URLSearchParams)
			expect(recUsp.get('k')).toBe('v')
		})

		it('serializes and reconstitutes Blob and File', async () => {
			const blob = new Blob(['hello'], { type: 'text/plain' })
			const serBlob = await serializeQueueBody(blob)
			expect(serBlob.__katlux_type).toBe('Blob')
			const recBlob = reconstituteQueueBody(serBlob)
			expect(recBlob).toBeInstanceOf(Blob)

			const file = new File(['world'], 'test.txt', { type: 'text/plain', lastModified: 12345 })
			const serFile = await serializeQueueBody(file)
			expect(serFile.__katlux_type).toBe('File')
			const recFile = reconstituteQueueBody(serFile)
			expect(recFile).toBeInstanceOf(File)
			expect(recFile.name).toBe('test.txt')
		})

		it('serializes FormData via entries() and forEach() fallback and reconstitutes it', async () => {
			const fd = new FormData()
			fd.append('text', 'abc')
			fd.append('blob', new Blob(['b'], { type: 'text/plain' }))
			fd.append('file', new File(['f'], 'f.txt', { type: 'text/plain' }))

			const serFd = await serializeQueueBody(fd)
			expect(serFd.__katlux_type).toBe('FormData')
			const recFd = reconstituteQueueBody(serFd)
			expect(recFd).toBeInstanceOf(FormData)
			expect(recFd.get('text')).toBe('abc')

			// forEach fallback when entries() is missing
			const fakeFd = {
				[Symbol.toStringTag]: 'FormData',
				forEach: (cb: (v: any, k: string) => void) => {
					cb(123, 'num')
				}
			}
			const serFake = await serializeQueueBody(fakeFd)
			expect(serFake).toEqual({ __katlux_type: 'FormData', entries: [['num', '123']] })
		})
	})

	describe('normalizeHeadersRecord', () => {
		it('handles null, forEach, array tuples, and plain objects with/without stripping', () => {
			expect(normalizeHeadersRecord(null)).toEqual({})
			const h = new Headers({ Authorization: 'Bearer x', 'X-Custom': '1' })
			expect(normalizeHeadersRecord(h, true)).toEqual({ 'X-Custom': '1' })
			expect(normalizeHeadersRecord(h, false)).toEqual({ Authorization: 'Bearer x', 'X-Custom': '1' })

			expect(
				normalizeHeadersRecord(
					[
						['Cookie', 'a=1'],
						['Accept', 'application/json']
					],
					true
				)
			).toEqual({ '0': 'Cookie,a=1', '1': 'Accept,application/json' })

			expect(normalizeHeadersRecord({ 'X-CSRF-Token': 'tok', 'Content-Type': 'text/plain' }, true)).toEqual({
				'Content-Type': 'text/plain'
			})
		})
	})

	describe('sanitizeQueuedOptions', () => {
		it('returns {} for falsy options', async () => {
			expect(await sanitizeQueuedOptions(null, 1024)).toEqual({})
		})

		it('sanitizes credentials, headers, query, and encrypted binary payload', async () => {
			const res = await sanitizeQueuedOptions(
				{
					method: 'POST',
					credentials: 'include',
					headers: { Authorization: 'secret', 'X-Ok': 'yes' },
					query: { page: 1 },
					body: {
						__katlux_encrypted_binary_payload: true,
						key: 'secret-key',
						encryption: {
							kid: 'k1',
							bindRequestContextAad: true,
							aad: 'ctx',
							algorithm: 'AES-GCM'
						}
					}
				},
				1024 * 1024
			)
			expect(res.method).toBe('POST')
			expect(res.credentials).toBe('include')
			expect(res.headers).toEqual({ 'X-Ok': 'yes' })
			expect(res.query).toEqual({ page: 1 })
			expect(res.body).toEqual({
				__katlux_encrypted_binary_payload: true,
				kid: 'k1',
				bindRequestContextAad: true,
				aad: 'ctx',
				algorithm: 'AES-GCM'
			})
		})

		it('throws on circular query, circular body, or oversized payload', async () => {
			const circ: any = {}
			circ.self = circ
			await expect(sanitizeQueuedOptions({ query: circ }, 1024)).rejects.toThrow(
				'Failed to serialize request query parameters'
			)
			await expect(sanitizeQueuedOptions({ body: circ }, 1024)).rejects.toThrow(
				'Failed to serialize request body'
			)
			await expect(sanitizeQueuedOptions({ body: 'x'.repeat(200) }, 50)).rejects.toThrow(
				'exceeds maximum allowed size'
			)
		})
	})
})
