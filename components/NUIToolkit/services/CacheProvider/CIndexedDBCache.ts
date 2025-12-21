import { ACacheProvider } from './ACacheProvider'
import type { ICacheEntry } from '../types'
import { useNuxtApp } from '#app'

export class CIndexedDBCache extends ACacheProvider {
	private dbName = 'NUIDB'
	private storeName = 'cache'
	private version = 2
	private dbPromise: Promise<IDBDatabase> | null = null

	public setStore(storeName: string = "cache") {
		this.storeName = storeName || 'cache'
		if (import.meta.client) {
			this.dbPromise = this.openDB()

			// Eager hydration
			try {
				const nuxtApp = useNuxtApp()
				const payloadData = nuxtApp.payload.data
				const prefix = ''

				for (const key in payloadData) {
					if (key.startsWith(prefix)) {
						const value = payloadData[key]
						if (value && typeof value === 'object' && 'data' in value && 'timestamp' in value && 'lifetime' in value) {
							this.dbPromise.then(async (db) => {
								try {
									const tx = db.transaction(this.storeName, 'readwrite')
									const store = tx.objectStore(this.storeName)
									store.put(value, key)
									tx.commit?.()
								} catch (e) {
									// Ignore write errors during hydration
								}
							})
						}
					}
				}
			} catch (e) {
				// Silent fail
			}
		}
	}

	private openDB(): Promise<IDBDatabase> {
		return new Promise((resolve, reject) => {
			const request = indexedDB.open(this.dbName, this.version)

			request.onerror = () => reject(request.error)
			request.onsuccess = () => resolve(request.result)

			request.onupgradeneeded = (event) => {
				const db = (event.target as IDBOpenDBRequest).result
				if (!db.objectStoreNames.contains(this.storeName)) {
					db.createObjectStore(this.storeName)
				}

			}
		})
	}

	private async getStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
		if (!this.dbPromise) return Promise.reject("IndexedDB not initialized")
		const db = await this.dbPromise
		return db.transaction(this.storeName, mode).objectStore(this.storeName)
	}

	async getKeyList(nuxtApp?: any): Promise<Array<string>> {
		if (!this.dbPromise) return Promise.reject("IndexedDB not initialized")
		const db = await this.dbPromise
		const store = db.transaction(this.storeName, 'readonly').objectStore(this.storeName)
		const keys = await new Promise<string[]>((resolve, reject) => {
			const req = store.getAllKeys()
			req.onsuccess = () => resolve(req.result as string[])
			req.onerror = () => reject(req.error)
		})
		const prefix = 'cache:'
		return keys
			.filter(key => key.startsWith(prefix))
			.map(key => key.substring(prefix.length))
	}

	async get<T>(key: string, nuxtApp?: any): Promise<T | null> {
		const prefixedKey = 'cache:' + key

		if (import.meta.client) {
			try {
				// 1. Check IDB
				const store = await this.getStore('readonly')
				const data = await new Promise<ICacheEntry<T> | undefined>((resolve, reject) => {
					const req = store.get(prefixedKey)
					req.onsuccess = () => resolve(req.result)
					req.onerror = () => reject(req.error)
				})

				if (data) {
					if (Date.now() - data.timestamp <= data.lifetime) {
						return data.data
					} else {
						// Expired, delete from DB
						const writeStore = await this.getStore('readwrite')
						writeStore.delete(prefixedKey)
					}
				}

				// 2. Check SSR Payload (Hydration)
				const app = nuxtApp || useNuxtApp()
				const payloadEntry = app.payload.data[prefixedKey] as ICacheEntry<T>

				if (payloadEntry) {
					// Validate lifetime even for payload (though usually fresh)
					if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
						// Save to IDB for future use
						this.set(key, payloadEntry.data, payloadEntry.lifetime, nuxtApp)
						return payloadEntry.data
					}
				}

				return null

			} catch (e) {
				return null
			}
		}

		// Server: Check SSR Payload (Request Scoped Reuse)
		if (import.meta.server) {
			const app = nuxtApp || useNuxtApp()
			const payloadEntry = app.payload.data[prefixedKey] as ICacheEntry<T>

			if (payloadEntry) {
				if (Date.now() - payloadEntry.timestamp <= payloadEntry.lifetime) {
					return payloadEntry.data
				}
			}
		}

		return null
	}

	async set<T>(key: string, data: T, lifetime: number, nuxtApp?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		if (import.meta.server) {
			const app = nuxtApp || useNuxtApp()
			app.payload.data[prefixedKey] = entry
		}

		if (import.meta.client) {
			try {
				const store = await this.getStore('readwrite')
				await new Promise<void>((resolve, reject) => {
					const req = store.put(entry, prefixedKey)
					req.onsuccess = () => resolve()
					req.onerror = () => reject(req.error)
				})
			} catch (e) {
				console.warn('Failed to write to IndexedDB', e)
			}
		}
	}

	async getRemainingTime(key: string, nuxtApp?: any): Promise<number | null> {
		if (import.meta.client) {
			try {
				const prefixedKey = 'cache:' + key
				const store = await this.getStore('readonly')
				const entry = await new Promise<ICacheEntry<any> | undefined>((resolve, reject) => {
					const req = store.get(prefixedKey)
					req.onsuccess = () => resolve(req.result)
					req.onerror = () => reject(req.error)
				})

				if (!entry) return null
				return Math.max(0, (entry.timestamp + entry.lifetime) - Date.now())
			} catch (e) {
				return null
			}
		}
		return null
	}

	async cleanupExpired(): Promise<void> {
		if (import.meta.client && this.dbPromise) {
			try {
				const prefix = 'cache:'
				const now = Date.now()
				const keysToDelete: string[] = []

				const store = await this.getStore('readwrite')
				const allKeys = await new Promise<string[]>((resolve, reject) => {
					const req = store.getAllKeys()
					req.onsuccess = () => resolve(req.result as string[])
					req.onerror = () => reject(req.error)
				})

				for (const key of allKeys) {
					if (key.startsWith(prefix)) {
						const entry = await new Promise<ICacheEntry<any> | undefined>((resolve, reject) => {
							const req = store.get(key)
							req.onsuccess = () => resolve(req.result)
							req.onerror = () => reject(req.error)
						})

						if (entry && now - entry.timestamp > entry.lifetime) {
							keysToDelete.push(key)
						}
					}
				}

				for (const key of keysToDelete) {
					await new Promise<void>((resolve, reject) => {
						const req = store.delete(key)
						req.onsuccess = () => resolve()
						req.onerror = () => reject(req.error)
					})
				}
			} catch (e) {
				// Silent fail
			}
		}
	}
}
