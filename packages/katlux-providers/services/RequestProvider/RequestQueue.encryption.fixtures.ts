import { vi } from 'vitest'
import { RequestQueue } from './RequestQueue'
import { EQueueStorage } from '../types'
import { KatluxIndexedDB } from '../CacheProvider/KatluxIndexedDB'

interface IMockIDBRequest<T = unknown> {
	result?: T
	onsuccess: ((event: { target: IMockIDBRequest<T> }) => void) | null
	onerror: ((event: { target: IMockIDBRequest<T> }) => void) | null
}

export class MockIDBObjectStore {
	data = new Map<string, unknown>()
	constructor(public name: string) {}
	get(key: string): IMockIDBRequest<unknown> {
		const req: IMockIDBRequest<unknown> = { result: this.data.get(key), onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
	put(value: unknown, key: string): IMockIDBRequest<undefined> {
		this.data.set(key, value)
		const req: IMockIDBRequest<undefined> = { onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
	delete(key: string): IMockIDBRequest<undefined> {
		this.data.delete(key)
		const req: IMockIDBRequest<undefined> = { onsuccess: null, onerror: null }
		setTimeout(() => req.onsuccess?.({ target: req }), 0)
		return req
	}
	getAllKeys(): IMockIDBRequest<string[]> {
		const req: IMockIDBRequest<string[]> = { result: Array.from(this.data.keys()), onsuccess: null, onerror: null }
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
	transaction(storeNames: string | string[], _mode: IDBTransactionMode): IDBTransaction {
		const names = Array.isArray(storeNames) ? storeNames : [storeNames]
		return new MockIDBTransaction(this, names) as unknown as IDBTransaction
	}
	close() {}
}

type TMutableGlobals = {
	$fetch?: unknown
	indexedDB?: unknown
}

/**
 * Shared setup helper for RequestQueue encryption test files.
 */
export function setupRequestQueueEncryptionEnv(): MockIDBDatabase {
	vi.restoreAllMocks()
	RequestQueue._reset()
	RequestQueue.setStorageBackend(EQueueStorage.Memory)
	const globals = globalThis as unknown as TMutableGlobals
	delete globals.$fetch
	localStorage.clear()

	const mockDb = new MockIDBDatabase('KatluxDB', 1)
	mockDb.createObjectStore('queue')
	mockDb.createObjectStore('dead_letter')
	KatluxIndexedDB._reset()

	globals.indexedDB = {
		open: () => {
			const req: IMockIDBRequest<MockIDBDatabase> & { onupgradeneeded: null } = {
				result: mockDb,
				onsuccess: null,
				onerror: null,
				onupgradeneeded: null
			}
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
	const globals = globalThis as unknown as TMutableGlobals
	delete globals.$fetch
	delete globals.indexedDB
	localStorage.clear()
}

