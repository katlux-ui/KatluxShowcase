import type { IQueuedOperation, IDeadLetterItem, IFlushOptions, EQueueStorage } from '../types'
import { QueueStorageFactory, type IQueueStorageAdapter } from './QueueStorageFactory'
import { RequestProviderRegistry } from './RequestProviderRegistry'
import type { IEncryptionProvider, IEncryptionContext } from '../EncryptionProvider/types'
import { $fetch } from 'ofetch'
import {
	SENSITIVE_HEADER_KEYS,
	generateQueueId,
	normalizeHeadersRecord,
	reconstituteQueueBody,
	resolveFullRequestUrl,
	sanitizeLegacyQueueRecord,
	sanitizeQueuedOptions,
	serializeQueueBody
} from './requestHelpers/queueSerializationHelpers'
import { isEncryptedBinaryEnvelope } from './requestHelpers/requestExecutionHelpers'

export { SENSITIVE_HEADER_KEYS }

const QUEUE_LOCAL_FAILURE = Symbol('katlux.queue.localFailure')

function tagLocalQueueError(err: unknown): Error {
	const error = err instanceof Error ? err : new Error(String(err))
	if (!(error as any)[QUEUE_LOCAL_FAILURE]) {
		Object.defineProperty(error, QUEUE_LOCAL_FAILURE, {
			value: true,
			enumerable: false,
			configurable: true
		})
	}
	return error
}

function isLocalQueueError(err: any): boolean {
	return Boolean(err && typeof err === 'object' && err[QUEUE_LOCAL_FAILURE] === true)
}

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
 */
export class RequestQueue {
	static queue: IQueuedOperation[] = []
	static deadLetterQueue: IDeadLetterItem[] = []
	static isFlushing: boolean = false

	private static MAX_PAYLOAD_SIZE_BYTES = 5 * 1024 * 1024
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
		return resolveFullRequestUrl(url, query)
	}

	/**
	 * Adapts binary, multipart, and specialized payload types into JSON-serializable structures.
	 */
	static serializeBody(body: any): Promise<any> {
		return serializeQueueBody(body)
	}

	/**
	 * Reconstitutes serialized offline request bodies back into live runtime instances.
	 */
	static reconstituteBody(body: any): any {
		return reconstituteQueueBody(body)
	}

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

	private static adapter: IQueueStorageAdapter = QueueStorageFactory.getAdapter('IndexedDB' as EQueueStorage)
	private static initialized = false
	private static initPromise: Promise<void> | null = null

	private static _onDeadLetter: ((item: IDeadLetterItem, error: Error) => void) | null = null
	private static _onFlushComplete: ((succeededTags: string[]) => void) | null = null
	private static _onNetworkError: ((item: IQueuedOperation) => void) | null = null
	private static _onError: ((error: Error) => void) | null = null
	private static _headerProvider: ((() => Record<string, string> | Promise<Record<string, string>>) | null) = null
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

	/**
	 * Load persisted queue from storage into state.
	 */
	static async init(): Promise<void> {
		if (this.initialized) return
		if (this.initPromise) return this.initPromise

		this.initPromise = (async () => {
			try {
				const loadedQueue = await this.adapter.loadQueue()
				const loadedDeadLetter = await this.adapter.loadDeadLetter()

				const existingIds = new Set(this.queue.map(i => i.id))
				const mergedQueue = [...loadedQueue.filter(i => !existingIds.has(i.id)), ...this.queue]

				const existingDlIds = new Set(this.deadLetterQueue.map(i => i.id))
				const mergedDl = [...loadedDeadLetter.filter(i => !existingDlIds.has(i.id)), ...this.deadLetterQueue]

				let queueScrubbed = false
				const cleanedQueue = mergedQueue.map(item => {
					const { record, modified } = sanitizeLegacyQueueRecord(item)
					if (modified) queueScrubbed = true
					return record
				})

				let deadLetterScrubbed = false
				const cleanedDl = mergedDl.map(item => {
					const { record, modified } = sanitizeLegacyQueueRecord(item)
					if (modified) deadLetterScrubbed = true
					return record
				})

				this.queue = cleanedQueue
				this.deadLetterQueue = cleanedDl

				if (queueScrubbed) {
					await this.persistQueue()
				}
				if (deadLetterScrubbed) {
					await this.persistDeadLetter()
				}
				if (queueScrubbed || deadLetterScrubbed) {
					console.warn('[RequestQueue] Removed legacy encryption key material from persisted queue record(s) on startup.')
				}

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
	 */
	static setStorageBackend(backend: EQueueStorage): void {
		this.adapter = QueueStorageFactory.getAdapter(backend)
		this.initialized = false
		this.initPromise = null
	}

	static onDeadLetter(cb: (item: IDeadLetterItem, error: Error) => void): void { this._onDeadLetter = cb }
	static onFlushComplete(cb: (succeededTags: string[]) => void): void { this._onFlushComplete = cb }
	static onNetworkError(cb: (item: IQueuedOperation) => void): void { this._onNetworkError = cb }
	static onError(cb: (error: Error) => void): void { this._onError = cb }
	static onQueueFatalError(cb: (error: Error) => void): void { this._onError = cb }

	/**
	 * Add an operation to the pending queue and persist it.
	 */
	static async enqueue(
		operation: Omit<IQueuedOperation, 'id' | 'createdAt' | 'flushAttempts' | 'status'>
	): Promise<string> {
		await this.init()
		const sanitizedOptions = await sanitizeQueuedOptions(operation.options, this.MAX_PAYLOAD_SIZE_BYTES)

		if (this.queue.length >= this.MAX_QUEUE_SIZE) {
			const evicted = this.queue[0]
			await this.moveToDeadLetter(evicted, new Error('Queue capacity exceeded'))
		}

		const item: IQueuedOperation = {
			...operation,
			options: sanitizedOptions,
			id: generateQueueId(),
			createdAt: Date.now(),
			flushAttempts: 0,
			status: 'pending'
		}
		this.queue = [...this.queue, item]
		await this.persistQueue()
		this.notify()
		return item.id
	}

	static getQueue(tag?: string): IQueuedOperation[] {
		if (!tag) return [...this.queue]
		return this.queue.filter(i => i.tags.includes(tag))
	}

	static getDeadLetterQueue(tag?: string): IDeadLetterItem[] {
		if (!tag) return [...this.deadLetterQueue]
		return this.deadLetterQueue.filter(i => i.tags.includes(tag))
	}

	private static async handleFlushFailure(
		item: IQueuedOperation,
		error: any
	): Promise<'network_error' | 'dead_lettered' | 'fatal_error'> {
		const isLocalFailure = isLocalQueueError(error)
		const isNetworkError = !isLocalFailure && !error?.response && !error?.status
		const httpStatus = error?.response?.status || error?.status
		const updatedItem: IQueuedOperation = {
			...item,
			status: 'pending' as const,
			flushAttempts: item.flushAttempts + 1
		}

		this.queue = this.queue.map(i => (i.id === item.id ? updatedItem : i))

		if (isNetworkError) {
			await this.persistQueue()
			this.notify()
			this._onNetworkError?.(updatedItem)
			return 'network_error'
		}

		try {
			await this.moveToDeadLetter(updatedItem, error, httpStatus)
			return 'dead_lettered'
		} catch (dlErr: any) {
			await this.persistQueue().catch(() => {})
			this.notify()
			const fatalError = dlErr instanceof Error ? dlErr : new Error(String(dlErr))
			console.error('[RequestQueue] Fatal capacity error moving to dead-letter:', fatalError)
			this._onError?.(fatalError)
			return 'fatal_error'
		}
	}

	/**
	 * Flush queued items in FIFO order. Stops on first network/server failure;
	 * undecryptable or corrupt local records are quarantined to dead-letter so subsequent records can still flush.
	 */
	static async flushAll(options?: IFlushOptions): Promise<void> {
		await this.init()
		if (this.isFlushing) return

		const items = options?.tag
			? this.queue.filter(i => i.tags.includes(options.tag!))
			: [...this.queue]

		if (!items.length) return

		this.isFlushing = true
		this.notify()
		const succeededTags: string[] = []

		try {
			for (const item of items) {
				this.queue = this.queue.map(i => (i.id === item.id ? { ...i, status: 'flushing' as const } : i))
				this.notify()

				try {
					await this.executeRequest(item)
					this.queue = this.queue.filter(i => i.id !== item.id)
					await this.persistQueue()
					this.notify()
					succeededTags.push(...item.tags)
				} catch (error: any) {
					const outcome = await this.handleFlushFailure(item, error)
					if (isLocalQueueError(error) && outcome === 'dead_lettered') {
						continue
					}
					break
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

		if (succeededTags.length > 0) {
			const uniqueTags = [...new Set(succeededTags)]
			await RequestProviderRegistry.notifyMutation(uniqueTags)
			this._onFlushComplete?.(uniqueTags)
		}
	}

	/**
	 * Flush a specific pending item by ID, independent of queue position.
	 */
	static async flushOne(id: string): Promise<void> {
		await this.init()
		const item = this.queue.find(i => i.id === id)
		if (!item) return

		this.queue = this.queue.map(i => (i.id === id ? { ...i, status: 'flushing' as const } : i))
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
			await this.handleFlushFailure(item, error)
		}
	}

	/**
	 * Move a dead-letter item back to the FRONT of the pending queue for retry.
	 */
	static async retryOne(id: string): Promise<void> {
		await this.init()
		const item = this.deadLetterQueue.find(i => i.id === id)
		if (!item) return

		const { failedAt, lastError, httpStatus, ...operation } = item as IDeadLetterItem
		const retried: IQueuedOperation = { ...operation, status: 'pending', flushAttempts: item.flushAttempts }

		this.deadLetterQueue = this.deadLetterQueue.filter(i => i.id !== id)
		this.queue = [retried, ...this.queue]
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
		} else {
			this.deadLetterQueue = this.deadLetterQueue.filter(i => i.id !== id)
			await this.persistDeadLetter()
		}
		this.notify()
	}

	/**
	 * Reorder the pending queue by providing an ordered array of IDs.
	 */
	static reorder(ids: string[]): void {
		const map = new Map(this.queue.map(i => [i.id, i]))
		const reordered = ids.map(id => map.get(id)).filter(Boolean) as IQueuedOperation[]
		const remaining = this.queue.filter(i => !ids.includes(i.id))
		this.queue = [...reordered, ...remaining]
		this.persistQueue()
		this.notify()
	}

	private static async regenerateHeaders(existingHeaders?: any): Promise<Record<string, string>> {
		const headers = normalizeHeadersRecord(existingHeaders, false)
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
		let fetchOptions: any
		try {
			const headers = await this.regenerateHeaders(options?.headers)
			let rawBody = options?.body
			if (rawBody && typeof rawBody === 'object' && rawBody.__katlux_encrypted_binary_payload) {
				const kid = rawBody.kid || rawBody.payload?.kid
				const cipher = await this.resolveCipher(kid)
				if (!cipher) {
					throw new Error(
						`[RequestQueue] Cannot flush encrypted binary payload: no cipher provider registered for kid '${kid || 'default'}'. ` +
						`Register a cipher resolver via RequestQueue.setCipherResolver() or RequestQueue.setCipherProvider().`
					)
				}
				if (!isEncryptedBinaryEnvelope(cipher, rawBody.payload)) {
					throw new Error(
						'[RequestQueue] ERR_BINARY_ENCRYPTION_FAILED: Refusing to flush queued binary wrapper containing an unencrypted or invalid payload.'
					)
				}
				const effectiveUrl = this.resolveFullRequestUrl(url, options?.query)
				const effectiveAad = rawBody.aad ?? rawBody.baseAad
				const decryptContext: IEncryptionContext = {
					url: effectiveUrl,
					method: item.method,
					kid,
					...(effectiveAad !== undefined ? { aad: effectiveAad } : {}),
					bindRequestContextAad: rawBody.bindRequestContextAad ?? (rawBody.payload?.aad === true && !effectiveAad),
					...(Array.isArray(rawBody.aadStripQueryParams) ? { aadStripQueryParams: rawBody.aadStripQueryParams } : {})
				}
				rawBody = await cipher.decrypt(rawBody.payload, decryptContext)
			}
			const body = this.reconstituteBody(rawBody)
			if (typeof FormData !== 'undefined' && (body instanceof FormData || Object.prototype.toString.call(body) === '[object FormData]')) {
				delete headers['content-type']
				delete headers['Content-Type']
			}
			fetchOptions = {
				method: item.method,
				body,
				headers,
				query: options?.query,
				credentials: options?.credentials || 'include'
			}
		} catch (prepErr: unknown) {
			throw tagLocalQueueError(prepErr)
		}
		const fetchFn = (globalThis as any).$fetch || $fetch
		await fetchFn(url, fetchOptions)
	}

	private static async moveToDeadLetter(item: IQueuedOperation, error: any, httpStatus?: number): Promise<void> {
		if (this.deadLetterQueue.length >= this.MAX_DEAD_LETTER_SIZE) {
			throw new Error(`[RequestQueue] Dead-letter queue reached capacity (${this.MAX_DEAD_LETTER_SIZE}). Please clear the queue manually before proceeding to prevent data loss.`)
		}
		const deadItem: IDeadLetterItem = {
			...item,
			failedAt: Date.now(),
			lastError: error?.message || String(error),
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
		this.queue = []
		this.deadLetterQueue = []
		this.isFlushing = false
		this.initialized = false
		this._onDeadLetter = null
		this._onFlushComplete = null
		this._onNetworkError = null
		this._onError = null
		this._headerProvider = null
		this._cipherResolver = null
		for (const hook of this._resetHooks) {
			try { hook() } catch { /* ignore reset hook errors during test cleanup */ }
		}
		this.MAX_PAYLOAD_SIZE_BYTES = 5 * 1024 * 1024
		this.MAX_QUEUE_SIZE = 500
		this.MAX_DEAD_LETTER_SIZE = 200
		this._subscribers.clear()
		QueueStorageFactory._reset()
	}
}
