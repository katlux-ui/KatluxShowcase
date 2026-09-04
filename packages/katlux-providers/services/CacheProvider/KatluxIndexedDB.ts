/**
 * KatluxIndexedDB
 *
 * Shared IndexedDB connection singleton for the entire @katlux/providers library.
 * All IndexedDB consumers (CIndexedDBCache, RequestQueue) use this single connection,
 * ensuring there is one database, one version number, and no versionchange conflicts.
 *
 * KatluxDB stores:
 *   cache       — used by CIndexedDBCache
 *   queue       — used by RequestQueue (pending operations)
 *   dead_letter — used by RequestQueue (permanently failed operations)
 */

export type TKatluxStore = 'cache' | 'queue' | 'dead_letter'

export class KatluxIndexedDB {
	private static db: IDBDatabase | null = null
	private static openPromise: Promise<IDBDatabase> | null = null

	static readonly DB_NAME    = 'KatluxDB'
	static readonly DB_VERSION = 3

	/**
	 * Opens (or returns the existing) shared IDBDatabase connection.
	 * Safe to call multiple times — always resolves to the same instance.
	 */
	static open(): Promise<IDBDatabase> {
		if (this.db)         return Promise.resolve(this.db)
		if (this.openPromise) return this.openPromise

		this.openPromise = new Promise<IDBDatabase>((resolve, reject) => {
			const req = indexedDB.open(KatluxIndexedDB.DB_NAME, KatluxIndexedDB.DB_VERSION)

			req.onupgradeneeded = (event) => {
				const db = (event.target as IDBOpenDBRequest).result
				// Single source of truth — all stores declared here
				if (!db.objectStoreNames.contains('cache'))       db.createObjectStore('cache')
				if (!db.objectStoreNames.contains('queue'))       db.createObjectStore('queue')
				if (!db.objectStoreNames.contains('dead_letter')) db.createObjectStore('dead_letter')
			}

			req.onsuccess = () => {
				KatluxIndexedDB.db = req.result

				// Handle external version change (another tab opened a newer version)
				req.result.onversionchange = () => {
					req.result.close()
					KatluxIndexedDB.db = null
					KatluxIndexedDB.openPromise = null
					console.warn('[KatluxIndexedDB] Database closed due to version change. Will reopen on next access.')
				}

				resolve(KatluxIndexedDB.db)
			}

			req.onerror = () => {
				KatluxIndexedDB.openPromise = null
				reject(req.error)
			}

			req.onblocked = () => {
				console.warn('[KatluxIndexedDB] Database upgrade blocked by another open connection.')
			}
		})

		return this.openPromise
	}

	/**
	 * Returns a transaction-bound object store.
	 * Convenience wrapper used by CIndexedDBCache, QueueStorage adapters, etc.
	 */
	static async getStore(storeName: TKatluxStore, mode: IDBTransactionMode): Promise<IDBObjectStore> {
		const db = await KatluxIndexedDB.open()
		return db.transaction(storeName, mode).objectStore(storeName)
	}

	/**
	 * For testing only — resets the singleton so tests can start fresh.
	 */
	static _reset(): void {
		if (this.db) {
			this.db.close()
			this.db = null
		}
		this.openPromise = null
	}
}
