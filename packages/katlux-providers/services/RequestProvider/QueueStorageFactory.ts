import type { IQueuedOperation, IDeadLetterItem, EQueueStorage } from '../types'
import { KatluxIndexedDB } from '../CacheProvider/KatluxIndexedDB'

// ============================================================================
// Adapter interface
// ============================================================================

export interface IQueueStorageAdapter {
	loadQueue(): Promise<IQueuedOperation[]>
	saveQueue(items: IQueuedOperation[]): Promise<void>
	loadDeadLetter(): Promise<IDeadLetterItem[]>
	saveDeadLetter(items: IDeadLetterItem[]): Promise<void>
}

// ============================================================================
// IndexedDB adapter (uses shared KatluxDB / 'queue' + 'dead_letter' stores)
// ============================================================================

const IDB_QUEUE_KEY      = 'katlux_queue'
const IDB_DEAD_LETTER_KEY = 'katlux_dead_letter'

class IndexedDBQueueAdapter implements IQueueStorageAdapter {
	private async read<T>(storeName: 'queue' | 'dead_letter', key: string): Promise<T[]> {
		try {
			const store = await KatluxIndexedDB.getStore(storeName, 'readonly')
			return await new Promise<T[]>((resolve, reject) => {
				const req = store.get(key)
				req.onsuccess = () => resolve((req.result as T[]) || [])
				req.onerror   = () => reject(req.error)
			})
		} catch {
			return []
		}
	}

	private async write<T>(storeName: 'queue' | 'dead_letter', key: string, data: T[]): Promise<void> {
		try {
			const store = await KatluxIndexedDB.getStore(storeName, 'readwrite')
			await new Promise<void>((resolve, reject) => {
				const req = store.put(data, key)
				req.onsuccess = () => resolve()
				req.onerror   = () => reject(req.error)
			})
		} catch {
			// Silent fail — in-memory state is still valid
		}
	}

	async loadQueue():                         Promise<IQueuedOperation[]> { return this.read('queue',       IDB_QUEUE_KEY) }
	async saveQueue(items: IQueuedOperation[]): Promise<void>              { return this.write('queue',       IDB_QUEUE_KEY, items) }
	async loadDeadLetter():                     Promise<IDeadLetterItem[]>  { return this.read('dead_letter', IDB_DEAD_LETTER_KEY) }
	async saveDeadLetter(items: IDeadLetterItem[]): Promise<void>          { return this.write('dead_letter', IDB_DEAD_LETTER_KEY, items) }
}

// ============================================================================
// LocalStorage adapter
// ============================================================================

const LS_QUEUE_KEY       = 'katlux:queue'
const LS_DEAD_LETTER_KEY = 'katlux:dead_letter'

class LocalStorageQueueAdapter implements IQueueStorageAdapter {
	private read<T>(key: string): T[] {
		try {
			const raw = localStorage.getItem(key)
			return raw ? JSON.parse(raw) : []
		} catch {
			return []
		}
	}

	private write<T>(key: string, data: T[]): void {
		try {
			localStorage.setItem(key, JSON.stringify(data))
		} catch {
			// Silent fail (quota exceeded, private browsing, etc.)
		}
	}

	async loadQueue():                              Promise<IQueuedOperation[]> { return this.read<IQueuedOperation>(LS_QUEUE_KEY) }
	async saveQueue(items: IQueuedOperation[]):     Promise<void>              { this.write(LS_QUEUE_KEY, items) }
	async loadDeadLetter():                         Promise<IDeadLetterItem[]>  { return this.read<IDeadLetterItem>(LS_DEAD_LETTER_KEY) }
	async saveDeadLetter(items: IDeadLetterItem[]): Promise<void>              { this.write(LS_DEAD_LETTER_KEY, items) }
}

// ============================================================================
// Memory adapter (no persistence — survives session only)
// ============================================================================

class MemoryQueueAdapter implements IQueueStorageAdapter {
	private queue:      IQueuedOperation[] = []
	private deadLetter: IDeadLetterItem[]  = []

	async loadQueue():                              Promise<IQueuedOperation[]> { return [...this.queue] }
	async saveQueue(items: IQueuedOperation[]):     Promise<void>              { this.queue = [...items] }
	async loadDeadLetter():                         Promise<IDeadLetterItem[]>  { return [...this.deadLetter] }
	async saveDeadLetter(items: IDeadLetterItem[]): Promise<void>              { this.deadLetter = [...items] }
}

// ============================================================================
// Factory
// ============================================================================

export class QueueStorageFactory {
	private static indexedDBAdapter: IndexedDBQueueAdapter | null = null
	private static localStorageAdapter: LocalStorageQueueAdapter | null = null
	private static memoryAdapter: MemoryQueueAdapter | null = null

	/**
	 * Returns an adapter for the requested backend.
	 * Falls back automatically if the requested backend is unavailable:
	 *   IndexedDB → LocalStorage → Memory
	 */
	static getAdapter(backend: EQueueStorage): IQueueStorageAdapter {
		if (backend === 'IndexedDB' || backend === 'LocalStorage') {
			// IndexedDB: client-only
			if (backend === 'IndexedDB' && typeof indexedDB !== 'undefined') {
				if (!this.indexedDBAdapter) this.indexedDBAdapter = new IndexedDBQueueAdapter()
				return this.indexedDBAdapter
			}
			// LocalStorage fallback
			if (typeof localStorage !== 'undefined') {
				if (!this.localStorageAdapter) this.localStorageAdapter = new LocalStorageQueueAdapter()
				return this.localStorageAdapter
			}
		}

		if (backend === 'LocalStorage' && typeof localStorage !== 'undefined') {
			if (!this.localStorageAdapter) this.localStorageAdapter = new LocalStorageQueueAdapter()
			return this.localStorageAdapter
		}

		// Memory fallback (always available)
		if (!this.memoryAdapter) this.memoryAdapter = new MemoryQueueAdapter()
		return this.memoryAdapter
	}

	static _reset(): void {
		this.indexedDBAdapter = null
		this.localStorageAdapter = null
		this.memoryAdapter = null
	}
}
