import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { KatluxIndexedDB } from '../../services/CacheProvider/KatluxIndexedDB'

// Lightweight mock IDB for unit testing KatluxIndexedDB logic
class MockIDBObjectStore {
	private data = new Map<string, any>()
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

class MockIDBDatabase {
	version: number
	stores = new Map<string, MockIDBObjectStore>()
	onversionchange: (() => void) | null = null

	constructor(public name: string, version: number) {
		this.version = version
	}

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
		const s = this.stores.get(name)
		if (!s) throw new Error(`NotFoundError: The specified object store was not found: ${name}`)
		return s
	}

	transaction(storeNames: string | string[], mode: any) {
		const names = Array.isArray(storeNames) ? storeNames : [storeNames]
		for (const n of names) {
			if (!this.stores.has(n)) {
				throw new Error(`NotFoundError: The specified object store was not found: ${n}`)
			}
		}
		return new MockIDBTransaction(this, names) as any
	}

	close() {}
}

describe('KatluxIndexedDB (Issue 4)', () => {
	let existingDb: MockIDBDatabase | null = null

	beforeEach(() => {
		existingDb = null
		KatluxIndexedDB._reset()

		const mockIndexedDB = {
			open: (name: string, version?: number) => {
				const req: any = { result: null, onsuccess: null, onerror: null, onupgradeneeded: null }
				setTimeout(() => {
					if (!existingDb) {
						existingDb = new MockIDBDatabase(name, version || 1)
						req.result = existingDb
						req.onupgradeneeded?.({
							target: req,
							oldVersion: 0,
							newVersion: version || 1
						})
					} else if (version && version > existingDb.version) {
						existingDb.version = version
						req.result = existingDb
						req.onupgradeneeded?.({
							target: req,
							oldVersion: existingDb.version,
							newVersion: version
						})
					} else {
						req.result = existingDb
					}
					req.onsuccess?.({ target: req })
				}, 0)
				return req
			}
		}

		Object.defineProperty(globalThis, 'indexedDB', {
			value: mockIndexedDB,
			configurable: true,
			writable: true
		})
	})

	afterEach(() => {
		KatluxIndexedDB._reset()
	})

	it('creates standard stores (cache, queue, dead_letter) on initialization', async () => {
		const db = await KatluxIndexedDB.open()
		expect(db.objectStoreNames.contains('cache')).toBe(true)
		expect(db.objectStoreNames.contains('queue')).toBe(true)
		expect(db.objectStoreNames.contains('dead_letter')).toBe(true)
	})

	it('dynamically creates a new store when requested without silent failure', async () => {
		// Requesting a custom store that was not pre-registered should dynamically upgrade and create the store
		const store = await KatluxIndexedDB.getStore('custom_analytics' as any, 'readwrite')
		expect(store).toBeDefined()
		expect(store.name).toBe('custom_analytics')

		const db = await KatluxIndexedDB.open()
		expect(db.objectStoreNames.contains('custom_analytics')).toBe(true)
	})
})
