import type { IKeyPin, IKeyPinningStore } from './types'
import { KatluxIndexedDB } from '../CacheProvider/KatluxIndexedDB'

/**
 * In-memory storage adapter for public key pinning records.
 * Ideal for unit tests, ephemeral sessions, and server-side runtimes.
 */
export class CMemoryKeyPinningStore implements IKeyPinningStore {
	private pins = new Map<string, IKeyPin>()

	async get(entityId: string): Promise<IKeyPin | null> {
		const pin = this.pins.get(entityId)
		return pin ? { ...pin } : null
	}

	async compareAndSet(
		entityId: string,
		expectedFingerprint: string | null,
		next: IKeyPin
	): Promise<boolean> {
		const current = this.pins.get(entityId) || null
		const currentFingerprint = current ? current.fingerprint : null
		if (currentFingerprint !== expectedFingerprint) {
			return false
		}
		this.pins.set(entityId, { ...next })
		return true
	}

	async delete(entityId: string): Promise<void> {
		this.pins.delete(entityId)
	}

	async clear(): Promise<void> {
		this.pins.clear()
	}
}

/**
 * LocalStorage adapter for public key pinning records in browser environments.
 * Uses namespaced keys in the form `katlux:pin:<namespace>:<entityId>`.
 */
export class CLocalStorageKeyPinningStore implements IKeyPinningStore {
	private readonly prefix: string

	constructor(private readonly namespace: string = 'default') {
		this.prefix = `katlux:pin:${this.namespace}:`
	}

	private getKey(entityId: string): string {
		return `${this.prefix}${entityId}`
	}

	async get(entityId: string): Promise<IKeyPin | null> {
		if (typeof localStorage === 'undefined') {
			return null
		}
		const raw = localStorage.getItem(this.getKey(entityId))
		if (!raw) {
			return null
		}
		try {
			return JSON.parse(raw) as IKeyPin
		} catch {
			return null
		}
	}

	async compareAndSet(
		entityId: string,
		expectedFingerprint: string | null,
		next: IKeyPin
	): Promise<boolean> {
		if (typeof localStorage === 'undefined') {
			return false
		}
		const current = await this.get(entityId)
		const currentFingerprint = current ? current.fingerprint : null
		if (currentFingerprint !== expectedFingerprint) {
			return false
		}
		localStorage.setItem(this.getKey(entityId), JSON.stringify(next))
		return true
	}

	async delete(entityId: string): Promise<void> {
		if (typeof localStorage === 'undefined') {
			return
		}
		localStorage.removeItem(this.getKey(entityId))
	}

	async clear(): Promise<void> {
		if (typeof localStorage === 'undefined') {
			return
		}
		const keysToRemove: string[] = []
		for (let i = 0; i < localStorage.length; i++) {
			const key = localStorage.key(i)
			if (key && key.startsWith(this.prefix)) {
				keysToRemove.push(key)
			}
		}
		for (const key of keysToRemove) {
			localStorage.removeItem(key)
		}
	}
}

/**
 * IndexedDB adapter for public key pinning records.
 * Integrates with KatluxIndexedDB shared database singleton and executes
 * atomic compare-and-set operations within a single readwrite transaction.
 */
export class CIndexedDBKeyPinningStore implements IKeyPinningStore {
	constructor(private readonly storeName: string = 'key_pins') {}

	async get(entityId: string): Promise<IKeyPin | null> {
		const db = await KatluxIndexedDB.ensureStore(this.storeName)
		return new Promise<IKeyPin | null>((resolve, reject) => {
			const tx = db.transaction(this.storeName, 'readonly')
			const store = tx.objectStore(this.storeName)
			const req = store.get(entityId)

			req.onsuccess = () => {
				resolve((req.result as IKeyPin) ?? null)
			}
			req.onerror = () => {
				reject(req.error)
			}
		})
	}

	async compareAndSet(
		entityId: string,
		expectedFingerprint: string | null,
		next: IKeyPin
	): Promise<boolean> {
		const db = await KatluxIndexedDB.ensureStore(this.storeName)
		return new Promise<boolean>((resolve, reject) => {
			const tx = db.transaction(this.storeName, 'readwrite')
			const store = tx.objectStore(this.storeName)
			const getReq = store.get(entityId)

			let matched = false

			getReq.onsuccess = () => {
				const current = getReq.result as IKeyPin | undefined
				const currentFingerprint = current ? current.fingerprint : null
				if (currentFingerprint === expectedFingerprint) {
					matched = true
					store.put(next, entityId)
				} else {
					matched = false
				}
			}

			getReq.onerror = () => {
				reject(getReq.error)
			}

			tx.oncomplete = () => {
				resolve(matched)
			}

			tx.onerror = () => {
				reject(tx.error)
			}

			tx.onabort = () => {
				resolve(false)
			}
		})
	}

	async delete(entityId: string): Promise<void> {
		const db = await KatluxIndexedDB.ensureStore(this.storeName)
		return new Promise<void>((resolve, reject) => {
			const tx = db.transaction(this.storeName, 'readwrite')
			const store = tx.objectStore(this.storeName)
			const req = store.delete(entityId)

			req.onsuccess = () => resolve()
			req.onerror = () => reject(req.error)
			tx.onerror = () => reject(tx.error)
		})
	}

	async clear(): Promise<void> {
		const db = await KatluxIndexedDB.ensureStore(this.storeName)
		return new Promise<void>((resolve, reject) => {
			const tx = db.transaction(this.storeName, 'readwrite')
			const store = tx.objectStore(this.storeName)
			const req = store.clear()

			req.onsuccess = () => resolve()
			req.onerror = () => reject(req.error)
			tx.onerror = () => reject(tx.error)
		})
	}
}

export const CKeyPinningStore = {
	Memory: CMemoryKeyPinningStore,
	LocalStorage: CLocalStorageKeyPinningStore,
	IndexedDB: CIndexedDBKeyPinningStore
}

