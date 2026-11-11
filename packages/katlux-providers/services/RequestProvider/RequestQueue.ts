import type { IQueuedOperation, IDeadLetterItem, IFlushOptions, EQueueStorage } from '../types'
import { QueueStorageFactory, type IQueueStorageAdapter } from './QueueStorageFactory'
import { RequestProviderRegistry } from './RequestProviderRegistry'
import { createEncryptionProvider } from '../EncryptionProvider/encryptionFactory'
import type { IEncryptionProvider, IEncryptionContext } from '../EncryptionProvider/types'
import { $fetch } from 'ofetch'

function generateId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID()
	}
	if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
		const bytes = new Uint8Array(8)
		crypto.getRandomValues(bytes)
		return Date.now().toString(36) + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
	}
	return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
	if (typeof Buffer !== 'undefined') {
		return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')
	}
	let binary = ''
	const chunkSize = 8192
	for (let i = 0; i < bytes.byteLength; i += chunkSize) {
		const chunk = bytes.subarray(i, i + chunkSize)
		binary += String.fromCharCode.apply(null, chunk as any)
	}
	return btoa(binary)
}

function base64ToUint8Array(base64: string): Uint8Array {
	if (typeof Buffer !== 'undefined') {
		const buf = Buffer.from(base64, 'base64')
		return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
	}
	const binary = atob(base64)
	const bytes = new Uint8Array(binary.length)
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i)
	}
	return bytes
}

async function readBlobAsUint8Array(blob: Blob): Promise<Uint8Array> {
	if (typeof blob.arrayBuffer === 'function') {
		const buffer = await blob.arrayBuffer()
		return new Uint8Array(buffer)
	}
	if (typeof FileReader !== 'undefined') {
		return new Promise<Uint8Array>((resolve, reject) => {
			const reader = new FileReader()
			reader.onload = () => {
				const buffer = reader.result as ArrayBuffer
				resolve(new Uint8Array(buffer))
			}
			reader.onerror = () => reject(reader.error)
			reader.readAsArrayBuffer(blob)
		})
	}
	throw new Error('[RequestQueue] Blob binary extraction is not supported in this environment')
}

export const SENSITIVE_HEADER_KEYS = ['authorization', 'cookie', 'set-cookie', 'x-csrf-token']

/**
 * RequestQueue
 *
 * Static class that manages the offline mutation queue and dead-letter store.
 * Pure framework-agnostic TypeScript with subscription notifications.
 *
 * Design rules:
 *  - Stop-on-first-failure: flush halts when any item fails
 *  - No internal retry: the queue is the retry mechanism (items persist until flushed)
 *  - Partial refresh: registry refresh fires for succeeded tags only
 *  - Dead-letter is final: Katlux never auto-retries — app decides via retryOne() or discard()
 *
 * Usage:
 *   RequestQueue.setStorageBackend(EQueueStorage.IndexedDB)
 *   await RequestQueue.init()  // call once at app startup
 *
 *   // Hooks (set in app setup, not in components)
 *   RequestQueue.onDeadLetter((item, err) => toast.error(`Failed: ${item.label}`))
 *   RequestQueue.onFlushComplete((tags) => console.log('Synced tags:', tags))
 *   RequestQueue.onNetworkError((item) => toast.warn('Offline — will retry when back online'))
 *   RequestQueue.onError((err) => toast.error(`Queue error: ${err.message}`))
 *
 *   // Flush when back online
 *   window.addEventListener('online', () => RequestQueue.flushAll())
 */
export class RequestQueue {
	// ── State ──────────────────────────────────────────────────────────────────
	static queue: IQueuedOperation[] = []
	static deadLetterQueue: IDeadLetterItem[] = []
	static isFlushing: boolean = false

	// ── Capacity & Size Limits ────────────────────────────────────────────────
	private static MAX_PAYLOAD_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB default
	private static MAX_QUEUE_SIZE = 500
	private static MAX_DEAD_LETTER_SIZE = 200

	static setMaxPayloadSize(bytes: number): void {
		this.MAX_PAYLOAD_SIZE_BYTES = bytes
	}

	static setMaxQueueSize(limit: number): void {
		this.MAX_QUEUE_SIZE = limit
	}

	static setMaxDeadLetterSize(limit: number): void {
		this.MAX_DEAD_LETTER_SIZE = limit
	}

	/**
	 * Canonical URL resolver appending query parameters consistently with RequestProvider.
	 */
	static resolveFullRequestUrl(url: string, query?: any): string {
		if (!query) return url
		if (typeof query === 'string') {
			const separator = url.includes('?') ? '&' : '?'
			return `${url}${separator}${query}`
		}
		if (typeof query === 'object') {
			const searchParams = new URLSearchParams()
			for (const [k, v] of Object.entries(query)) {
				if (v !== undefined && v !== null) {
					if (Array.isArray(v)) {
						for (const item of v) {
							searchParams.append(k, String(item))
						}
					} else {
						searchParams.append(k, String(v))
					}
				}
			}
			const qStr = searchParams.toString()
			if (qStr) {
				const separator = url.includes('?') ? '&' : '?'
				return `${url}${separator}${qStr}`
			}
		}
		return url
	}

	/**
	 * Strips sensitive headers (e.g., authorization, cookie, x-csrf-token) before persisting
	 * request options to persistent storage (IndexedDB / LocalStorage).
	 * Sensitive credentials must never be stored in plaintext in browser storage, and are
	 * instead regenerated dynamically at execution time.
	 */
	/**
	 * Adapts binary, multipart, and specialized payload types (FormData, Blob, File,
	 * ArrayBuffer, TypedArrays, URLSearchParams) into JSON-serializable structures
	 * to prevent silent payload loss (BUG-014) when persisting to offline storage.
	 */
	static async serializeBody(body: any): Promise<any> {
		if (body === undefined || body === null) {
			return body
		}

		// 1. FormData
		const isFormData = typeof FormData !== 'undefined' && (
			body instanceof FormData ||
			Object.prototype.toString.call(body) === '[object FormData]'
		)
		if (isFormData) {
			const entries: Array<[string, any]> = []
			if (typeof (body as any).entries === 'function') {
				for (const [key, val] of (body as any).entries()) {
					entries.push([key, await RequestQueue.serializeFieldValue(val)])
				}
			} else if (typeof (body as any).forEach === 'function') {
				const raw: Array<[string, any]> = []
				;(body as any).forEach((val: any, key: string) => {
					raw.push([key, val])
				})
				for (const [key, val] of raw) {
					entries.push([key, await RequestQueue.serializeFieldValue(val)])
				}
			}
			return {
				__katlux_type: 'FormData',
				entries
			}
		}

		// 2. File
		const isFile = typeof File !== 'undefined' && (
			body instanceof File ||
			Object.prototype.toString.call(body) === '[object File]'
		)
		if (isFile) {
			const bytes = await readBlobAsUint8Array(body)
			return {
				__katlux_type: 'File',
				name: body.name,
				type: body.type || 'application/octet-stream',
				lastModified: body.lastModified,
				data: uint8ArrayToBase64(bytes)
			}
		}

		// 3. Blob
		const isBlob = typeof Blob !== 'undefined' && (
			body instanceof Blob ||
			Object.prototype.toString.call(body) === '[object Blob]'
		)
		if (isBlob) {
			const bytes = await readBlobAsUint8Array(body)
			return {
				__katlux_type: 'Blob',
				type: body.type || 'application/octet-stream',
				data: uint8ArrayToBase64(bytes)
			}
		}

		// 4. ArrayBuffer
		const isArrayBuffer = typeof ArrayBuffer !== 'undefined' && (
			body instanceof ArrayBuffer ||
			Object.prototype.toString.call(body) === '[object ArrayBuffer]'
		)
		if (isArrayBuffer) {
			const bytes = new Uint8Array(body)
			return {
				__katlux_type: 'ArrayBuffer',
				data: uint8ArrayToBase64(bytes)
			}
		}

		// 5. Uint8Array or other TypedArray / ArrayBufferView
		if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(body)) {
			const view = body as ArrayBufferView
			const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength)
			return {
				__katlux_type: 'Uint8Array',
				data: uint8ArrayToBase64(bytes)
			}
		}

		// 6. URLSearchParams
		const isURLSearchParams = typeof URLSearchParams !== 'undefined' && (
			body instanceof URLSearchParams ||
			Object.prototype.toString.call(body) === '[object URLSearchParams]'
		)
		if (isURLSearchParams) {
			return {
				__katlux_type: 'URLSearchParams',
				data: body.toString()
			}
		}

		// 7. Standard JSON-serializable value
		return body
	}

	private static async serializeFieldValue(val: any): Promise<any> {
		if (typeof File !== 'undefined' && (val instanceof File || Object.prototype.toString.call(val) === '[object File]')) {
			const bytes = await readBlobAsUint8Array(val)
			return {
				__katlux_type: 'File',
				name: val.name,
				type: val.type || 'application/octet-stream',
				lastModified: val.lastModified,
				data: uint8ArrayToBase64(bytes)
			}
		}
		if (typeof Blob !== 'undefined' && (val instanceof Blob || Object.prototype.toString.call(val) === '[object Blob]')) {
			const bytes = await readBlobAsUint8Array(val)
			return {
				__katlux_type: 'Blob',
				type: val.type || 'application/octet-stream',
				data: uint8ArrayToBase64(bytes)
			}
		}
		return typeof val === 'string' ? val : String(val)
	}

	/**
	 * Reconstitutes serialized offline request bodies back into their live runtime instances
	 * (FormData, Blob, File, ArrayBuffer, Uint8Array, URLSearchParams) before network transmission.
	 */
	static reconstituteBody(body: any): any {
		if (!body || typeof body !== 'object') {
			return body
		}

		if (body.__katlux_type === 'FormData' && Array.isArray(body.entries)) {
			if (typeof FormData === 'undefined') return body
			const fd = new FormData()
			for (const [key, val] of body.entries) {
				if (val && typeof val === 'object' && val.__katlux_type === 'File') {
					const u8 = base64ToUint8Array(val.data)
					if (typeof File !== 'undefined') {
						const file = new File([u8 as any], val.name, {
							type: val.type || 'application/octet-stream',
							lastModified: val.lastModified
						})
						fd.append(key, file, val.name)
					} else if (typeof Blob !== 'undefined') {
						const blob = new Blob([u8 as any], { type: val.type || 'application/octet-stream' })
						fd.append(key, blob, val.name)
					}
				} else if (val && typeof val === 'object' && val.__katlux_type === 'Blob') {
					if (typeof Blob !== 'undefined') {
						const u8 = base64ToUint8Array(val.data)
						const blob = new Blob([u8 as any], { type: val.type || 'application/octet-stream' })
						fd.append(key, blob)
					}
				} else {
					fd.append(key, val)
				}
			}
			return fd
		}

		if (body.__katlux_type === 'File') {
			const u8 = base64ToUint8Array(body.data)
			if (typeof File !== 'undefined') {
				return new File([u8 as any], body.name, {
					type: body.type || 'application/octet-stream',
					lastModified: body.lastModified
				})
			}
			if (typeof Blob !== 'undefined') {
				return new Blob([u8 as any], { type: body.type || 'application/octet-stream' })
			}
			return u8
		}

		if (body.__katlux_type === 'Blob') {
			const u8 = base64ToUint8Array(body.data)
			if (typeof Blob !== 'undefined') {
				return new Blob([u8 as any], { type: body.type || 'application/octet-stream' })
			}
			return u8
		}

		if (body.__katlux_type === 'ArrayBuffer') {
			const u8 = base64ToUint8Array(body.data)
			return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)
		}

		if (body.__katlux_type === 'Uint8Array') {
			return base64ToUint8Array(body.data)
		}

		if (body.__katlux_type === 'URLSearchParams') {
			if (typeof URLSearchParams !== 'undefined') {
				return new URLSearchParams(body.data)
			}
			return body.data
		}

		return body
	}

	/**
	 * Strips sensitive headers (e.g., authorization, cookie, x-csrf-token) before persisting
	 * request options to persistent storage (IndexedDB / LocalStorage).
	 * Sensitive credentials must never be stored in plaintext in browser storage, and are
	 * instead regenerated dynamically at execution time.
	 */
	private static async sanitizeOptions(options: any): Promise<any> {
		if (!options) return {}

		// Retain only serializable request options needed for execution
		const sanitized: any = {
			method: options.method
		}

		if (options.credentials) {
			sanitized.credentials = options.credentials
		}

		if (options.headers) {
			const headersObj: Record<string, string> = {}
			const sensitiveSet = new Set(SENSITIVE_HEADER_KEYS.map(k => k.toLowerCase()))

			if (typeof (options.headers as any).forEach === 'function') {
				(options.headers as any).forEach((value: any, key: any) => {
					if (!sensitiveSet.has(String(key).toLowerCase())) {
						headersObj[String(key)] = String(value)
					}
				})
			} else if (Array.isArray(options.headers)) {
				for (const [key, value] of options.headers) {
					if (!sensitiveSet.has(String(key).toLowerCase())) {
						headersObj[String(key)] = String(value)
					}
				}
			} else if (typeof options.headers === 'object') {
				for (const [key, value] of Object.entries(options.headers)) {
					if (!sensitiveSet.has(key.toLowerCase())) {
						headersObj[key] = value as string
					}
				}
			}
			sanitized.headers = headersObj
		}

		if (options.query) {
			try {
				sanitized.query = JSON.parse(JSON.stringify(options.query))
			} catch (err: any) {
				throw new Error(`[RequestQueue] Failed to serialize request query parameters: ${err?.message || 'circular structure'}`)
			}
		}

		if (options.body !== undefined) {
			try {
				const serializedBody = await this.serializeBody(options.body)
				if (serializedBody && typeof serializedBody === 'object' && serializedBody.__katlux_encrypted_binary_payload) {
					// Ensure plaintext encryption configuration and key material are NEVER persisted in queue storage (BUG-063)
					if ('encryption' in serializedBody) {
						if (!serializedBody.kid && (serializedBody.encryption?.kid || serializedBody.encryption?.keyId || serializedBody.encryption?.activeKid)) {
							serializedBody.kid = serializedBody.encryption.kid || serializedBody.encryption.keyId || serializedBody.encryption.activeKid
						}
						if (serializedBody.bindRequestContextAad === undefined && serializedBody.encryption?.bindRequestContextAad !== undefined) {
							serializedBody.bindRequestContextAad = serializedBody.encryption.bindRequestContextAad
						}
						if (serializedBody.aad === undefined && typeof serializedBody.encryption?.aad === 'string') {
							serializedBody.aad = serializedBody.encryption.aad
						}
						if (serializedBody.algorithm === undefined && serializedBody.encryption?.algorithm) {
							serializedBody.algorithm = serializedBody.encryption.algorithm
						}
						delete serializedBody.encryption
					}
					if ('key' in serializedBody) {
						delete serializedBody.key
					}
				}
				const serialized = JSON.stringify(serializedBody)
				if (serialized && serialized.length > this.MAX_PAYLOAD_SIZE_BYTES) {
					throw new Error(
						`[RequestQueue] Payload size (${(serialized.length / (1024 * 1024)).toFixed(2)} MB) exceeds maximum allowed size (${(this.MAX_PAYLOAD_SIZE_BYTES / (1024 * 1024)).toFixed(2)} MB)`
					)
				}
				sanitized.body = JSON.parse(serialized)
			} catch (err: any) {
				if (err.message?.includes('exceeds maximum allowed size')) {
					throw err
				}
				throw new Error(`[RequestQueue] Failed to serialize request body: ${err?.message || 'circular structure'}`)
			}
		}

		return sanitized
	}

	// ── Subscribers ────────────────────────────────────────────────────────────
	private static _subscribers: Set<() => void> = new Set()

	static subscribe(listener: () => void): () => void {
		this._subscribers.add(listener)
		return () => {
			this._subscribers.delete(listener)
		}
	}

	static notify(): void {
		for (const listener of this._subscribers) {
			try {
				listener()
			} catch (err) {
				console.error('[RequestQueue notify error]:', err)
			}
		}
	}

	// ── Internal ──────────────────────────────────────────────────────────────
	private static adapter: IQueueStorageAdapter = QueueStorageFactory.getAdapter('IndexedDB' as EQueueStorage)
	private static initialized = false
	private static initPromise: Promise<void> | null = null

	private static _onDeadLetter:    ((item: IDeadLetterItem, error: Error) => void) | null = null
	private static _onFlushComplete: ((succeededTags: string[]) => void) | null = null
	private static _onNetworkError:  ((item: IQueuedOperation) => void) | null = null
	private static _onError:         ((error: Error) => void) | null = null
	private static _headerProvider:  ((() => Record<string, string> | Promise<Record<string, string>>) | null) = null
	private static _cipherResolver: ((kid?: string) => IEncryptionProvider | Promise<IEncryptionProvider> | null | undefined) | null = null
	private static _defaultCipherResolver: ((kid?: string) => IEncryptionProvider | Promise<IEncryptionProvider> | null | undefined) | null = null
	private static _resetHooks: Set<() => void> = new Set()

	static onReset(hook: () => void): void {
		this._resetHooks.add(hook)
	}

	static setHeaderProvider(provider: (() => Record<string, string> | Promise<Record<string, string>>) | null): void {
		this._headerProvider = provider
	}

	static setCipherResolver(resolver: ((kid?: string) => IEncryptionProvider | Promise<IEncryptionProvider> | null | undefined) | null): void {
		this._cipherResolver = resolver
	}

	static setCipherProvider(provider: IEncryptionProvider | ((kid?: string) => IEncryptionProvider | Promise<IEncryptionProvider> | null | undefined) | null): void {
		if (typeof provider === 'function') {
			this._cipherResolver = provider as any
		} else if (provider) {
			this._cipherResolver = () => provider
		} else {
			this._cipherResolver = null
		}
	}

	static setDefaultCipherResolver(resolver: ((kid?: string) => IEncryptionProvider | Promise<IEncryptionProvider> | null | undefined) | null): void {
		this._defaultCipherResolver = resolver
	}

	private static async resolveCipher(kid?: string): Promise<IEncryptionProvider | undefined> {
		if (this._cipherResolver) {
			try {
				const resolved = await this._cipherResolver(kid)
				if (resolved) return resolved
			} catch (err) {
				console.error('[RequestQueue] Cipher resolver failed:', err)
			}
		}
		if (this._defaultCipherResolver) {
			try {
				const resolved = await this._defaultCipherResolver(kid)
				if (resolved) return resolved
			} catch (err) {
				console.error('[RequestQueue] Default cipher resolver failed:', err)
			}
		}
		return undefined
	}

	// ── Initialization ────────────────────────────────────────────────────────

	/**
	 * Load persisted queue from storage into state.
	 * Call once at app startup, before any flush or enqueue operations.
	 */
	static async init(): Promise<void> {
		if (this.initialized) return
		if (this.initPromise) return this.initPromise

		this.initPromise = (async () => {
			try {
				const loadedQueue = await this.adapter.loadQueue()
				const loadedDeadLetter = await this.adapter.loadDeadLetter()

				// Merge loaded items with any items that arrived in memory during the asynchronous load
				const existingIds = new Set(this.queue.map(i => i.id))
				const mergedQueue = [...loadedQueue.filter(i => !existingIds.has(i.id)), ...this.queue]

				const existingDlIds = new Set(this.deadLetterQueue.map(i => i.id))
				const mergedDl = [...loadedDeadLetter.filter(i => !existingDlIds.has(i.id)), ...this.deadLetterQueue]

				this.queue = mergedQueue
				this.deadLetterQueue = mergedDl
				this.initialized = true
				this.notify()
			} finally {
				this.initPromise = null
			}
		})()

		return this.initPromise
	}

	/**
	 * Set the storage backend. Call before init().
	 * Defaults to IndexedDB with fallback to LocalStorage → Memory.
	 */
	static setStorageBackend(backend: EQueueStorage): void {
		this.adapter = QueueStorageFactory.getAdapter(backend)
		this.initialized = false // force re-init from new backend
		this.initPromise = null
	}

	// ── Hooks ─────────────────────────────────────────────────────────────────

	static onDeadLetter(cb: (item: IDeadLetterItem, error: Error) => void): void {
		this._onDeadLetter = cb
	}

	static onFlushComplete(cb: (succeededTags: string[]) => void): void {
		this._onFlushComplete = cb
	}

	static onNetworkError(cb: (item: IQueuedOperation) => void): void {
		this._onNetworkError = cb
	}

	static onError(cb: (error: Error) => void): void {
		this._onError = cb
	}

	static onQueueFatalError(cb: (error: Error) => void): void {
		this._onError = cb
	}

	// ── Enqueue ───────────────────────────────────────────────────────────────

	/**
	 * Add an operation to the pending queue and persist it.
	 * Called internally by RequestProvider when queue: true.
	 * Returns the stable ID of the queued item.
	 */
	static async enqueue(
		operation: Omit<IQueuedOperation, 'id' | 'createdAt' | 'flushAttempts' | 'status'>
	): Promise<string> {
		await this.init()

		const sanitizedOptions = await this.sanitizeOptions(operation.options)

		// Evict oldest pending item to dead-letter queue if queue reaches capacity
		if (this.queue.length >= this.MAX_QUEUE_SIZE) {
			const evicted = this.queue[0]
			await this.moveToDeadLetter(evicted, new Error('Queue capacity exceeded'))
		}

		const item: IQueuedOperation = {
			...operation,
			options:       sanitizedOptions,
			id:            generateId(),
			createdAt:     Date.now(),
			flushAttempts: 0,
			status:        'pending'
		}
		this.queue = [...this.queue, item]
		await this.persistQueue()
		this.notify()
		return item.id
	}

	// ── Inspect ───────────────────────────────────────────────────────────────

	static getQueue(tag?: string): IQueuedOperation[] {
		if (!tag) return [...this.queue]
		return this.queue.filter(i => i.tags.includes(tag))
	}

	static getDeadLetterQueue(tag?: string): IDeadLetterItem[] {
		if (!tag) return [...this.deadLetterQueue]
		return this.deadLetterQueue.filter(i => i.tags.includes(tag))
	}

	// ── Bulk operations ───────────────────────────────────────────────────────

	/**
	 * Flush queued items in FIFO order.
	 * Stops on first failure. Refreshes registry for succeeded tags only.
	 */
	static async flushAll(options?: IFlushOptions): Promise<void> {
		await this.init()
		if (this.isFlushing) return

		let items = options?.tag
			? this.queue.filter(i => i.tags.includes(options.tag!))
			: [...this.queue]

		if (!items.length) return

		this.isFlushing = true
		this.notify()
		const succeededTags: string[] = []

		try {
			for (const item of items) {
				// Update status in state
				this.queue = this.queue.map(i =>
					i.id === item.id ? { ...i, status: 'flushing' as const } : i
				)
				this.notify()

				try {
					await this.executeRequest(item)

					// Success — remove from queue
					this.queue = this.queue.filter(i => i.id !== item.id)
					await this.persistQueue()
					this.notify()
					succeededTags.push(...item.tags)

				} catch (error: any) {
					const isNetworkError = !error?.response && !error?.status
					const httpStatus     = error?.response?.status || error?.status

					// Reset status to pending
					this.queue = this.queue.map(i =>
						i.id === item.id ? { ...i, status: 'pending' as const, flushAttempts: i.flushAttempts + 1 } : i
					)

					if (isNetworkError) {
						// Went offline mid-flush — item stays in queue
						await this.persistQueue()
						this.notify()
						this._onNetworkError?.(item)
					} else {
						// 4xx or 5xx — move to dead-letter
						try {
							await this.moveToDeadLetter(item, error, httpStatus)
						} catch (dlErr: any) {
							await this.persistQueue().catch(() => {})
							this.notify()
							const fatalError = dlErr instanceof Error ? dlErr : new Error(String(dlErr))
							console.error('[RequestQueue] Fatal capacity error moving to dead-letter:', fatalError)
							this._onError?.(fatalError)
						}
					}

					break // Stop-on-first-failure
				}
			}
		} catch (topErr: any) {
			const fatalError = topErr instanceof Error ? topErr : new Error(String(topErr))
			console.error('[RequestQueue] flushAll fatal error:', fatalError)
			this._onError?.(fatalError)
		} finally {
			this.isFlushing = false
			this.notify()
		}

		// Trigger registry refresh for succeeded tags (even if flush stopped early)
		if (succeededTags.length > 0) {
			const uniqueTags = [...new Set(succeededTags)]
			await RequestProviderRegistry.notifyMutation(uniqueTags)
			this._onFlushComplete?.(uniqueTags)
		}
	}

	// ── Single-item operations ────────────────────────────────────────────────

	/**
	 * Flush a specific pending item by ID, independent of queue position.
	 * On success: triggers registry refresh for its own tags.
	 * On failure: moves to dead-letter independently.
	 */
	static async flushOne(id: string): Promise<void> {
		await this.init()
		const item = this.queue.find(i => i.id === id)
		if (!item) return

		this.queue = this.queue.map(i =>
			i.id === id ? { ...i, status: 'flushing' as const } : i
		)
		this.notify()

		try {
			await this.executeRequest(item)
			this.queue = this.queue.filter(i => i.id !== id)
			await this.persistQueue()
			this.notify()

			const uniqueTags = [...new Set(item.tags)]
			await RequestProviderRegistry.notifyMutation(uniqueTags)
			this._onFlushComplete?.(uniqueTags)

		} catch (error: any) {
			const isNetworkError = !error?.response && !error?.status
			const httpStatus     = error?.response?.status || error?.status

			this.queue = this.queue.map(i =>
				i.id === id ? { ...i, status: 'pending' as const, flushAttempts: i.flushAttempts + 1 } : i
			)

			if (isNetworkError) {
				await this.persistQueue()
				this.notify()
				this._onNetworkError?.(item)
			} else {
				try {
					await this.moveToDeadLetter(item, error, httpStatus)
				} catch (dlErr: any) {
					await this.persistQueue().catch(() => {})
					this.notify()
					const fatalError = dlErr instanceof Error ? dlErr : new Error(String(dlErr))
					console.error('[RequestQueue] Fatal capacity error moving to dead-letter:', fatalError)
					this._onError?.(fatalError)
				}
			}
		}
	}

	/**
	 * Move a dead-letter item back to the FRONT of the pending queue for retry.
	 * App should call flushAll() afterwards.
	 */
	static async retryOne(id: string): Promise<void> {
		await this.init()
		const item = this.deadLetterQueue.find(i => i.id === id)
		if (!item) return

		const { failedAt, lastError, httpStatus, ...operation } = item as IDeadLetterItem
		const retried: IQueuedOperation = { ...operation, status: 'pending', flushAttempts: item.flushAttempts }

		this.deadLetterQueue = this.deadLetterQueue.filter(i => i.id !== id)
		this.queue           = [retried, ...this.queue] // FRONT of queue
		await this.persistQueue()
		await this.persistDeadLetter()
		this.notify()
	}

	/**
	 * Permanently remove an item from either the pending queue or dead-letter store.
	 */
	static async discard(id: string): Promise<void> {
		await this.init()
		const inQueue = this.queue.some(i => i.id === id)
		if (inQueue) {
			this.queue = this.queue.filter(i => i.id !== id)
			await this.persistQueue()
			this.notify()
		} else {
			this.deadLetterQueue = this.deadLetterQueue.filter(i => i.id !== id)
			await this.persistDeadLetter()
			this.notify()
		}
	}

	/**
	 * Reorder the pending queue by providing an ordered array of IDs.
	 * Fully permissive — causal ordering is the app's responsibility.
	 */
	static reorder(ids: string[]): void {
		const map = new Map(this.queue.map(i => [i.id, i]))
		const reordered = ids.map(id => map.get(id)).filter(Boolean) as IQueuedOperation[]
		// Append any items not in the ids array at the end (safety)
		const remaining = this.queue.filter(i => !ids.includes(i.id))
		this.queue = [...reordered, ...remaining]
		this.persistQueue()
		this.notify()
	}

	// ── Internal helpers ──────────────────────────────────────────────────────

	private static async regenerateHeaders(existingHeaders?: any): Promise<Record<string, string>> {
		const headers: Record<string, string> = {}
		if (existingHeaders) {
			if (typeof existingHeaders.forEach === 'function') {
				existingHeaders.forEach((val: any, key: any) => {
					headers[String(key)] = String(val)
				})
			} else if (Array.isArray(existingHeaders)) {
				for (const [key, val] of existingHeaders) {
					headers[String(key)] = String(val)
				}
			} else if (typeof existingHeaders === 'object') {
				Object.assign(headers, existingHeaders)
			}
		}

		if (this._headerProvider) {
			try {
				const dynamicHeaders = await this._headerProvider()
				if (dynamicHeaders && typeof dynamicHeaders === 'object') {
					Object.assign(headers, dynamicHeaders)
				}
			} catch (err) {
				console.error('[RequestQueue] Header provider failed:', err)
			}
		}



		return headers
	}

	private static async executeRequest(item: IQueuedOperation): Promise<void> {
		const { url, options } = item
		const headers = await this.regenerateHeaders(options.headers)
		let rawBody = options.body
		if (rawBody && typeof rawBody === 'object' && rawBody.__katlux_encrypted_binary_payload) {
			const kid = rawBody.kid || rawBody.payload?.kid || rawBody.encryption?.kid || rawBody.encryption?.keyId || rawBody.encryption?.activeKid
			let cipher = await this.resolveCipher(kid)
			if (!cipher && rawBody.encryption) {
				try {
					cipher = createEncryptionProvider(rawBody.encryption)
				} catch {}
			}
			if (!cipher) {
				throw new Error(
					`[RequestQueue] Cannot flush encrypted binary payload: no cipher provider registered for kid '${kid || 'default'}'. ` +
					`Register a cipher resolver via RequestQueue.setCipherResolver() or RequestQueue.setCipherProvider().`
				)
			}
			const effectiveUrl = this.resolveFullRequestUrl(url, options.query)
			const decryptContext: IEncryptionContext = {
				url: effectiveUrl,
				method: item.method,
				kid,
				aad: rawBody.aad,
				bindRequestContextAad: rawBody.bindRequestContextAad ?? (rawBody.payload?.aad === true && !rawBody.aad)
			}
			rawBody = await cipher.decrypt(rawBody.payload, decryptContext)
		}
		const body = this.reconstituteBody(rawBody)
		if (typeof FormData !== 'undefined' && (body instanceof FormData || Object.prototype.toString.call(body) === '[object FormData]')) {
			delete headers['content-type']
			delete headers['Content-Type']
		}
		const fetchOptions: any = {
			method:  item.method,
			body,
			headers,
			query:   options.query,
			credentials: options.credentials || 'include'
		}
		const fetchFn = (globalThis as any).$fetch || $fetch
		await fetchFn(url, fetchOptions)
	}

	private static async moveToDeadLetter(
		item: IQueuedOperation,
		error: any,
		httpStatus?: number
	): Promise<void> {
		// Halt and demand action if dead letter store reaches capacity
		if (this.deadLetterQueue.length >= this.MAX_DEAD_LETTER_SIZE) {
			throw new Error(`[RequestQueue] Dead-letter queue reached capacity (${this.MAX_DEAD_LETTER_SIZE}). Please clear the queue manually before proceeding to prevent data loss.`)
		}

		const deadItem: IDeadLetterItem = {
			...item,
			failedAt:   Date.now(),
			lastError:  error?.message || String(error),
			httpStatus
		}
		this.queue = this.queue.filter(i => i.id !== item.id)

		this.deadLetterQueue = [...this.deadLetterQueue, deadItem]
		await this.persistQueue()
		await this.persistDeadLetter()
		this.notify()
		this._onDeadLetter?.(deadItem, error instanceof Error ? error : new Error(String(error)))
	}

	private static async persistQueue(): Promise<void> {
		await this.adapter.saveQueue(this.queue)
	}

	private static async persistDeadLetter(): Promise<void> {
		await this.adapter.saveDeadLetter(this.deadLetterQueue)
	}

	/** For testing only */
	static _reset(): void {
		this.queue                 = []
		this.deadLetterQueue       = []
		this.isFlushing            = false
		this.initialized           = false
		this._onDeadLetter         = null
		this._onFlushComplete      = null
		this._onNetworkError       = null
		this._onError              = null
		this._headerProvider       = null
		this._cipherResolver       = null
		for (const hook of this._resetHooks) {
			try { hook() } catch {}
		}
		this.MAX_PAYLOAD_SIZE_BYTES = 5 * 1024 * 1024
		this.MAX_QUEUE_SIZE        = 500
		this.MAX_DEAD_LETTER_SIZE  = 200
		this._subscribers.clear()
		QueueStorageFactory._reset()
	}
}
