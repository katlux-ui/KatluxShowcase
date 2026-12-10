import { vi } from 'vitest'
import { RequestQueue } from './RequestQueue'
import { EQueueStorage } from '../types'
import { KatluxIndexedDB } from '../CacheProvider/KatluxIndexedDB'

export class MockIDBObjectStore {
	data = new Map<string, any>()
	constructor(public name: string) {}
	get(key: string) {
		const req: any = { result: this.data.get(key), onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
	put(value: any, key: string) {
		this.data.set(key, value)
		const req: any = { onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
	delete(key: string) {
		this.data.delete(key)
		const req: any = { onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
	getAllKeys() {
		const req: any = { result: Array.from(this.data.keys()), onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
}

class MockIDBTransaction {
	constructor(private db: MockIDBDatabase, private storeNames: string[]) {}
	objectStore(name: string) {
		return this.db._getStore(name)
	}
	commit() {}
}

export class MockIDBDatabase {
	stores = new Map<string, MockIDBObjectStore>()
	constructor(public name: string, public version: number) {}
	get objectStoreNames() {
		const names = Array.from(this.stores.keys())
		return {
			contains: (name: string) => names.includes(name),
			length: names.length,
			item: (index: number) => names[index]
		}
	}
	createObjectStore(name: string) {
		const store = new MockIDBObjectStore(name)
		this.stores.set(name, store)
		return store
	}
	_getStore(name: string) {
		let s = this.stores.get(name)
		if (!s) {
			s = this.createObjectStore(name)
		}
		return s
	}
	transaction(storeNames: string | string[], _mode: any) {
		const names = Array.isArray(storeNames) ? storeNames : [storeNames]
		return new MockIDBTransaction(this, names) as any
	}
	close() {}
}

/**
 * Shared setup helper for RequestQueue encryption test files.
 */
export function setupRequestQueueEncryptionEnv(): MockIDBDatabase {
	vi.restoreAllMocks()
	RequestQueue._reset()
	RequestQueue.setStorageBackend(EQueueStorage.Memory)
	delete (globalThis as any).$fetch
	localStorage.clear()

	const mockDb = new MockIDBDatabase('KatluxDB', 1)
	mockDb.createObjectStore('queue')
	mockDb.createObjectStore('dead_letter')
	KatluxIndexedDB._reset()

	;(globalThis as any).indexedDB = {
		open: () => {
			const req: any = { result: mockDb, onsuccess: null, onerror: null, onupgradeneeded: null }
			setTimeout(() => {
				req.onsuccess?.({ target: req })
			}, 0)
			return req
		}
	}
	return mockDb
}

/**
 * Shared cleanup helper for RequestQueue encryption test files.
 */
export function teardownRequestQueueEncryptionEnv(): void {
	delete (globalThis as any).$fetch
	delete (globalThis as any).indexedDB
	localStorage.clear()
}

