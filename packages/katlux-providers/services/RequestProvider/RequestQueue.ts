import type { IQueuedOperation, IDeadLetterItem, IFlushOptions, EQueueStorage } from '../types'
import { QueueStorageFactory, type IQueueStorageAdapter } from './QueueStorageFactory'
import { RequestProviderRegistry } from './RequestProviderRegistry'
import { $fetch } from 'ofetch'
import { CompatRef, CompatArray } from '../utils/compatRef'

function generateId(): string {
	return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

/**
 * RequestQueue
 *
 * Static class that manages the offline mutation queue and dead-letter store.
 * All state is reactive (CompatRef / CompatArray) so UI components and standalone code can bind directly.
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
 *
 *   // Flush when back online
 *   window.addEventListener('online', () => RequestQueue.flushAll())
 */
export class RequestQueue {
	// ── Standalone reactive state ──────────────────────────────────────────────
	static queue: CompatArray<IQueuedOperation>      = new CompatArray([])
	static deadLetterQueue: CompatArray<IDeadLetterItem> = new CompatArray([])
	static isFlushing: CompatRef<boolean>            = new CompatRef(false)

	// ── Internal ──────────────────────────────────────────────────────────────
	private static adapter: IQueueStorageAdapter = QueueStorageFactory.getAdapter('IndexedDB' as EQueueStorage)
	private static initialized = false

	private static _onDeadLetter:    ((item: IDeadLetterItem, error: Error) => void) | null = null
	private static _onFlushComplete: ((succeededTags: string[]) => void) | null = null
	private static _onNetworkError:  ((item: IQueuedOperation) => void) | null = null

	// ── Initialization ────────────────────────────────────────────────────────

	/**
	 * Load persisted queue from storage into reactive state.
	 * Call once at app startup, before any flush or enqueue operations.
	 */
	static async init(): Promise<void> {
		if (this.initialized) return
		this.initialized = true
		this.queue.value      = await this.adapter.loadQueue()
		this.deadLetterQueue.value = await this.adapter.loadDeadLetter()
	}

	/**
	 * Set the storage backend. Call before init().
	 * Defaults to IndexedDB with fallback to LocalStorage → Memory.
	 */
	static setStorageBackend(backend: EQueueStorage): void {
		this.adapter = QueueStorageFactory.getAdapter(backend)
		this.initialized = false // force re-init from new backend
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
		const item: IQueuedOperation = {
			...operation,
			id:            generateId(),
			createdAt:     Date.now(),
			flushAttempts: 0,
			status:        'pending'
		}
		this.queue.value = [...this.queue.value, item]
		await this.persistQueue()
		return item.id
	}

	// ── Inspect ───────────────────────────────────────────────────────────────

	static getQueue(tag?: string): IQueuedOperation[] {
		if (!tag) return [...this.queue.value]
		return this.queue.value.filter(i => i.tags.includes(tag))
	}

	static getDeadLetterQueue(tag?: string): IDeadLetterItem[] {
		if (!tag) return [...this.deadLetterQueue.value]
		return this.deadLetterQueue.value.filter(i => i.tags.includes(tag))
	}

	// ── Bulk operations ───────────────────────────────────────────────────────

	/**
	 * Flush queued items in FIFO order.
	 * Stops on first failure. Refreshes registry for succeeded tags only.
	 */
	static async flushAll(options?: IFlushOptions): Promise<void> {
		await this.init()
		if (this.isFlushing.value) return

		let items = options?.tag
			? this.queue.value.filter(i => i.tags.includes(options.tag!))
			: [...this.queue.value]

		if (!items.length) return

		this.isFlushing.value = true
		const succeededTags: string[] = []

		try {
			for (const item of items) {
				// Update status in reactive state
				this.queue.value = this.queue.value.map(i =>
					i.id === item.id ? { ...i, status: 'flushing' as const } : i
				)

				try {
					await this.executeRequest(item)

					// Success — remove from queue
					this.queue.value = this.queue.value.filter(i => i.id !== item.id)
					await this.persistQueue()
					succeededTags.push(...item.tags)

				} catch (error: any) {
					const isNetworkError = !error?.response && !error?.status
					const httpStatus     = error?.response?.status || error?.status

					// Reset status to pending
					this.queue.value = this.queue.value.map(i =>
						i.id === item.id ? { ...i, status: 'pending' as const, flushAttempts: i.flushAttempts + 1 } : i
					)

					if (isNetworkError) {
						// Went offline mid-flush — item stays in queue
						await this.persistQueue()
						this._onNetworkError?.(item)
					} else {
						// 4xx or 5xx — move to dead-letter
						await this.moveToDeadLetter(item, error, httpStatus)
					}

					break // Stop-on-first-failure
				}
			}
		} finally {
			this.isFlushing.value = false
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
		const item = this.queue.value.find(i => i.id === id)
		if (!item) return

		this.queue.value = this.queue.value.map(i =>
			i.id === id ? { ...i, status: 'flushing' as const } : i
		)

		try {
			await this.executeRequest(item)
			this.queue.value = this.queue.value.filter(i => i.id !== id)
			await this.persistQueue()

			const uniqueTags = [...new Set(item.tags)]
			await RequestProviderRegistry.notifyMutation(uniqueTags)
			this._onFlushComplete?.(uniqueTags)

		} catch (error: any) {
			const isNetworkError = !error?.response && !error?.status
			const httpStatus     = error?.response?.status || error?.status

			this.queue.value = this.queue.value.map(i =>
				i.id === id ? { ...i, status: 'pending' as const, flushAttempts: i.flushAttempts + 1 } : i
			)

			if (isNetworkError) {
				await this.persistQueue()
				this._onNetworkError?.(item)
			} else {
				await this.moveToDeadLetter(item, error, httpStatus)
			}
		}
	}

	/**
	 * Move a dead-letter item back to the FRONT of the pending queue for retry.
	 * App should call flushAll() afterwards.
	 */
	static async retryOne(id: string): Promise<void> {
		await this.init()
		const item = this.deadLetterQueue.value.find(i => i.id === id)
		if (!item) return

		const { failedAt, lastError, httpStatus, ...operation } = item as IDeadLetterItem
		const retried: IQueuedOperation = { ...operation, status: 'pending', flushAttempts: item.flushAttempts }

		this.deadLetterQueue.value = this.deadLetterQueue.value.filter(i => i.id !== id)
		this.queue.value           = [retried, ...this.queue.value] // FRONT of queue
		await this.persistQueue()
		await this.persistDeadLetter()
	}

	/**
	 * Permanently remove an item from either the pending queue or dead-letter store.
	 */
	static async discard(id: string): Promise<void> {
		await this.init()
		const inQueue = this.queue.value.some(i => i.id === id)
		if (inQueue) {
			this.queue.value = this.queue.value.filter(i => i.id !== id)
			await this.persistQueue()
		} else {
			this.deadLetterQueue.value = this.deadLetterQueue.value.filter(i => i.id !== id)
			await this.persistDeadLetter()
		}
	}

	/**
	 * Reorder the pending queue by providing an ordered array of IDs.
	 * Fully permissive — causal ordering is the app's responsibility.
	 */
	static reorder(ids: string[]): void {
		const map = new Map(this.queue.value.map(i => [i.id, i]))
		const reordered = ids.map(id => map.get(id)).filter(Boolean) as IQueuedOperation[]
		// Append any items not in the ids array at the end (safety)
		const remaining = this.queue.value.filter(i => !ids.includes(i.id))
		this.queue.value = [...reordered, ...remaining]
		this.persistQueue()
	}

	// ── Internal helpers ──────────────────────────────────────────────────────

	private static async executeRequest(item: IQueuedOperation): Promise<void> {
		const { url, options } = item
		const fetchOptions: any = {
			method:  item.method,
			body:    options.body,
			headers: options.headers,
			query:   options.query
		}
		const fetchFn = (globalThis as any).$fetch || $fetch
		await fetchFn(url, fetchOptions)
	}

	private static async moveToDeadLetter(
		item: IQueuedOperation,
		error: any,
		httpStatus?: number
	): Promise<void> {
		const deadItem: IDeadLetterItem = {
			...item,
			failedAt:   Date.now(),
			lastError:  error?.message || String(error),
			httpStatus
		}
		this.queue.value           = this.queue.value.filter(i => i.id !== item.id)
		this.deadLetterQueue.value = [...this.deadLetterQueue.value, deadItem]
		await this.persistQueue()
		await this.persistDeadLetter()
		this._onDeadLetter?.(deadItem, error instanceof Error ? error : new Error(String(error)))
	}

	private static async persistQueue(): Promise<void> {
		await this.adapter.saveQueue(this.queue.value)
	}

	private static async persistDeadLetter(): Promise<void> {
		await this.adapter.saveDeadLetter(this.deadLetterQueue.value)
	}

	/** For testing only */
	static _reset(): void {
		this.queue.value           = []
		this.deadLetterQueue.value = []
		this.isFlushing.value      = false
		this.initialized           = false
		this._onDeadLetter         = null
		this._onFlushComplete      = null
		this._onNetworkError       = null
		QueueStorageFactory._reset()
	}
}
