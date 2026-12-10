import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { RequestQueue } from '#providers/RequestProvider/RequestQueue'
import { EQueueStorage } from '#providers/types'

describe('RequestQueue Binary & Multipart Serialization (BUG-014 Resolution)', () => {
	beforeEach(() => {
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('serializes and reconstitutes FormData with string fields across queue persistence', async () => {
		let flushedCall: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			flushedCall = opts
			return Promise.resolve({ ok: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const fd = new FormData()
		fd.append('title', 'Annual Report')
		fd.append('department', 'Engineering')

		const id = await RequestQueue.enqueue({
			url: '/api/reports',
			method: 'POST',
			tags: ['reports'],
			label: 'Upload Report',
			options: {
				body: fd,
				headers: {
					'Content-Type': 'multipart/form-data',
					'X-Custom-Header': 'CustomValue'
				}
			}
		})

		const queue = RequestQueue.getQueue()
		expect(queue).toHaveLength(1)
		expect(queue[0].id).toBe(id)

		// Assert structured serialization without silent data loss
		const serialized = queue[0].options.body as { __katlux_type: string; entries: Array<[string, string]> }
		expect(serialized.__katlux_type).toBe('FormData')
		expect(serialized.entries).toEqual([
			['title', 'Annual Report'],
			['department', 'Engineering']
		])

		// Assert reconstitution
		const reconstituted = RequestQueue.reconstituteBody(serialized) as unknown as FormData
		expect(reconstituted).toBeInstanceOf(FormData)
		expect(reconstituted.get('title')).toBe('Annual Report')
		expect(reconstituted.get('department')).toBe('Engineering')

		// Flush and verify fetch options: Content-Type removed to let runtime set boundary
		await RequestQueue.flushAll()
		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(flushedCall.body).toBeInstanceOf(FormData)
		expect(flushedCall.body.get('title')).toBe('Annual Report')
		expect(flushedCall.body.get('department')).toBe('Engineering')
		expect(flushedCall.headers['Content-Type']).toBeUndefined()
		expect(flushedCall.headers['content-type']).toBeUndefined()
		expect(flushedCall.headers['X-Custom-Header']).toBe('CustomValue')
	})

	it('serializes and reconstitutes FormData containing Blob and File attachments', async () => {
		let flushedCall: any = null
		const mockFetch = vi.fn().mockImplementation((url, opts) => {
			flushedCall = opts
			return Promise.resolve({ ok: true })
		})
		;(globalThis as any).$fetch = mockFetch

		const fd = new FormData()
		fd.append('author', 'Alice')

		const textContent = 'Hello, offline attachment!'
		const blob = new Blob([textContent], { type: 'text/plain' })
		fd.append('notes', blob)

		if (typeof File !== 'undefined') {
			const file = new File(['Binary File Data'], 'document.txt', {
				type: 'text/plain',
				lastModified: 1700000000000
			})
			fd.append('attachment', file)
		}

		await RequestQueue.enqueue({
			url: '/api/documents',
			method: 'POST',
			tags: ['documents'],
			options: { body: fd }
		})

		const queue = RequestQueue.getQueue()
		expect(queue).toHaveLength(1)

		const serialized = queue[0].options.body as {
			__katlux_type: string
			entries: Array<[string, { __katlux_type?: string; type?: string; data?: string }]>
		}
		expect(serialized.__katlux_type).toBe('FormData')
		const notesEntry = serialized.entries.find((e) => e[0] === 'notes')!
		expect(['Blob', 'File']).toContain(notesEntry[1].__katlux_type)
		expect(notesEntry[1].type).toBe('text/plain')
		expect(typeof notesEntry[1].data).toBe('string')

		// Reconstitute directly
		const reconstituted = RequestQueue.reconstituteBody(serialized) as unknown as FormData
		expect(reconstituted).toBeInstanceOf(FormData)
		expect(reconstituted.get('author')).toBe('Alice')

		const reconstitutedBlob = reconstituted.get('notes') as Blob
		expect(reconstitutedBlob).toBeDefined()
		const buffer = await reconstitutedBlob.arrayBuffer()
		const decodedText = new TextDecoder().decode(buffer)
		expect(decodedText).toBe(textContent)

		if (typeof File !== 'undefined') {
			const reconstitutedFile = reconstituted.get('attachment') as File
			expect(reconstitutedFile).toBeDefined()
			expect(reconstitutedFile.name).toBe('document.txt')
			const fileBuf = await reconstitutedFile.arrayBuffer()
			expect(new TextDecoder().decode(fileBuf)).toBe('Binary File Data')
		}

		// Flush and verify
		await RequestQueue.flushAll()
		expect(mockFetch).toHaveBeenCalledTimes(1)
		expect(flushedCall.body).toBeInstanceOf(FormData)
		expect(flushedCall.body.get('author')).toBe('Alice')
	})

	it('serializes and reconstitutes direct Blob and File bodies', async () => {
		const rawBytes = new Uint8Array([10, 20, 30, 40, 50])
		const blob = new Blob([rawBytes], { type: 'application/octet-stream' })

		await RequestQueue.enqueue({
			url: '/api/blob-upload',
			method: 'PUT',
			tags: ['blob'],
			options: { body: blob }
		})

		const queue = RequestQueue.getQueue()
		expect(queue).toHaveLength(1)
		const serialized = queue[0].options.body as { __katlux_type: string; type: string }
		expect(serialized.__katlux_type).toBe('Blob')
		expect(serialized.type).toBe('application/octet-stream')

		const reconstituted = RequestQueue.reconstituteBody(serialized) as unknown as Blob
		expect(reconstituted).toBeInstanceOf(Blob)
		expect(reconstituted.type).toBe('application/octet-stream')
		const buf = await (reconstituted as Blob).arrayBuffer()
		expect(Array.from(new Uint8Array(buf))).toEqual([10, 20, 30, 40, 50])
	})

	it('serializes and reconstitutes ArrayBuffer and Uint8Array binary payloads', async () => {
		const originalArray = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])

		// Test Uint8Array
		await RequestQueue.enqueue({
			url: '/api/raw-bytes',
			method: 'POST',
			tags: ['bytes'],
			options: { body: originalArray }
		})

		// Test ArrayBuffer
		await RequestQueue.enqueue({
			url: '/api/raw-buffer',
			method: 'POST',
			tags: ['buffer'],
			options: { body: originalArray.buffer }
		})

		const queue = RequestQueue.getQueue()
		expect(queue).toHaveLength(2)

		// Uint8Array assertion
		const u8Serialized = queue[0].options.body as { __katlux_type: string }
		expect(u8Serialized.__katlux_type).toBe('Uint8Array')
		const reconstitutedU8 = RequestQueue.reconstituteBody(u8Serialized) as unknown as Uint8Array
		expect(reconstitutedU8).toBeInstanceOf(Uint8Array)
		expect(Array.from(reconstitutedU8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])

		// ArrayBuffer assertion
		const abSerialized = queue[1].options.body as { __katlux_type: string }
		expect(abSerialized.__katlux_type).toBe('ArrayBuffer')
		const reconstitutedAB = RequestQueue.reconstituteBody(abSerialized) as unknown as ArrayBuffer
		expect(reconstitutedAB).toBeInstanceOf(ArrayBuffer)
		expect(Array.from(new Uint8Array(reconstitutedAB))).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
	})

	it('serializes and reconstitutes URLSearchParams payloads', async () => {
		const params = new URLSearchParams()
		params.append('filter', 'active')
		params.append('page', '2')

		await RequestQueue.enqueue({
			url: '/api/search',
			method: 'POST',
			tags: ['search'],
			options: { body: params }
		})

		const queue = RequestQueue.getQueue()
		expect(queue).toHaveLength(1)
		const serialized = queue[0].options.body as { __katlux_type: string; data: string }
		expect(serialized.__katlux_type).toBe('URLSearchParams')
		expect(serialized.data).toBe('filter=active&page=2')

		const reconstituted = RequestQueue.reconstituteBody(serialized) as unknown as URLSearchParams
		expect(reconstituted).toBeInstanceOf(URLSearchParams)
		expect(reconstituted.get('filter')).toBe('active')
		expect(reconstituted.get('page')).toBe('2')
	})

	it('preserves serialized FormData across persistent storage backends (LocalStorage)', async () => {
		RequestQueue.setStorageBackend(EQueueStorage.LocalStorage)

		const fd = new FormData()
		fd.append('key1', 'value1')
		fd.append('key2', 'value2')

		await RequestQueue.enqueue({
			url: '/api/persistent-form',
			method: 'POST',
			tags: ['storage'],
			options: { body: fd }
		})

		// Reset in-memory queue to simulate app restart
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.LocalStorage)

		// Reload from storage
		await RequestQueue.init()
		const queue = RequestQueue.getQueue()
		expect(queue).toHaveLength(1)

		const reconstituted = RequestQueue.reconstituteBody(queue[0].options.body) as FormData
		expect(reconstituted).toBeInstanceOf(FormData)
		expect(reconstituted.get('key1')).toBe('value1')
		expect(reconstituted.get('key2')).toBe('value2')
	})

	it('enforces MAX_PAYLOAD_SIZE_BYTES limits on serialized binary/multipart payloads', async () => {
		RequestQueue.setMaxPayloadSize(100) // 100 bytes limit

		const largeBytes = new Uint8Array(1000) // 1000 bytes exceeds 100 bytes limit
		largeBytes.fill(42)

		await expect(
			RequestQueue.enqueue({
				url: '/api/oversized',
				method: 'POST',
				tags: ['oversized'],
				options: { body: largeBytes }
			})
		).rejects.toThrow(/exceeds maximum allowed size/)

		expect(RequestQueue.getQueue()).toHaveLength(0)
	})
})
