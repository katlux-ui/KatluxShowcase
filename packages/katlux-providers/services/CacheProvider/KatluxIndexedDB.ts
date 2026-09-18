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

export type TKatluxStore = 'cache' | 'queue' | 'dead_letter' | (string & {})

export class KatluxIndexedDB {
	private static db: IDBDatabase | null = null
	private static openPromise: Promise<IDBDatabase> | null = null
	private static currentVersion = 3
	private static customStores = new Set<string>()

	static readonly DB_NAME = 'KatluxDB'
	static get DB_VERSION(): number {
		return KatluxIndexedDB.currentVersion
	}

	/**
	 * Opens (or returns the existing) shared IDBDatabase connection.
	 * Safe to call multiple times — always resolves to the same instance.
	 */
	static open(): Promise<IDBDatabase> {
		if (this.db) return Promise.resolve(this.db)
		if (this.openPromise) return this.openPromise

		this.openPromise = new Promise<IDBDatabase>((resolve, reject) => {
			if (typeof indexedDB === 'undefined') {
				return reject(new Error('IndexedDB is not available in this environment'))
			}

			// Open without version parameter so it opens at whatever version already exists on disk,
			// preventing VersionError when earlier sessions dynamically upgraded the schema.
			const req = indexedDB.open(KatluxIndexedDB.DB_NAME)

			req.onupgradeneeded = (event) => {
				const db = (event.target as IDBOpenDBRequest).result
				// Standard stores
				if (!db.objectStoreNames.contains('cache')) db.createObjectStore('cache')
				if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue')
				if (!db.objectStoreNames.contains('dead_letter')) db.createObjectStore('dead_letter')

				// Custom dynamically registered stores
				for (const store of KatluxIndexedDB.customStores) {
					if (!db.objectStoreNames.contains(store)) {
						db.createObjectStore(store)
					}
				}
			}

			req.onsuccess = async () => {
				const db = req.result
				KatluxIndexedDB.db = db
				if (db.version) {
					KatluxIndexedDB.currentVersion = db.version
				}

				db.onversionchange = () => {
					db.close()
					KatluxIndexedDB.db = null
					KatluxIndexedDB.openPromise = null
					console.warn('[KatluxIndexedDB] Database closed due to version change. Will reopen on next access.')
				}

				// Check if any standard stores are missing; if so, trigger a dynamic upgrade
				const missingStandards = ['cache', 'queue', 'dead_letter'].some(s => !db.objectStoreNames.contains(s))
				if (missingStandards) {
					try {
						const upgraded = await KatluxIndexedDB.upgradeToVersion((db.version || 1) + 1)
						resolve(upgraded)
						return
					} catch (e) {
						// fallback to current db
					}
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

	private static async upgradeToVersion(newVersion: number): Promise<IDBDatabase> {
		KatluxIndexedDB.currentVersion = newVersion
		if (KatluxIndexedDB.db) {
			KatluxIndexedDB.db.close()
			KatluxIndexedDB.db = null
		}
		KatluxIndexedDB.openPromise = null

		return new Promise<IDBDatabase>((resolve, reject) => {
			const req = indexedDB.open(KatluxIndexedDB.DB_NAME, newVersion)

			req.onupgradeneeded = (event) => {
				const upgradedDb = (event.target as IDBOpenDBRequest).result
				if (!upgradedDb.objectStoreNames.contains('cache')) upgradedDb.createObjectStore('cache')
				if (!upgradedDb.objectStoreNames.contains('queue')) upgradedDb.createObjectStore('queue')
				if (!upgradedDb.objectStoreNames.contains('dead_letter')) upgradedDb.createObjectStore('dead_letter')

				for (const s of KatluxIndexedDB.customStores) {
					if (!upgradedDb.objectStoreNames.contains(s)) {
						upgradedDb.createObjectStore(s)
					}
				}
			}

			req.onsuccess = () => {
				KatluxIndexedDB.db = req.result
				KatluxIndexedDB.currentVersion = req.result.version
				resolve(req.result)
			}

			req.onerror = () => {
				KatluxIndexedDB.openPromise = null
				reject(req.error)
			}
		})
	}

	/**
	 * Dynamically ensures that an object store exists in the database.
	 * If not present, performs a database version bump and creates the store.
	 */
	static async ensureStore(storeName: string): Promise<IDBDatabase> {
		KatluxIndexedDB.customStores.add(storeName)
		let db = await KatluxIndexedDB.open()

		if (!db.objectStoreNames.contains(storeName)) {
			const newVersion = (db.version || KatluxIndexedDB.currentVersion) + 1
			db = await KatluxIndexedDB.upgradeToVersion(newVersion)
		}

		return db
	}

	/**
	 * Returns a transaction-bound object store.
	 * Convenience wrapper used by CIndexedDBCache, QueueStorage adapters, etc.
	 */
	static async getStore(storeName: TKatluxStore, mode: IDBTransactionMode): Promise<IDBObjectStore> {
		let db = await KatluxIndexedDB.open()
		if (!db.objectStoreNames.contains(storeName)) {
			db = await KatluxIndexedDB.ensureStore(storeName)
		}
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
		this.customStores.clear()
		this.currentVersion = 3
	}
}
