import { ACacheProvider } from './ACacheProvider'
import { KatluxIndexedDB } from './KatluxIndexedDB'
import type { ICacheEntry } from '../types'
import { getSSRPayload } from '../hydration'


export class CIndexedDBCache extends ACacheProvider {
	private static instance: CIndexedDBCache | null = null
	private static instances = new Map<string, CIndexedDBCache>()
	public readonly storeName: string

	public static getInstance(storeName: string = 'cache'): CIndexedDBCache {
		if (storeName === 'cache' && this.instance) {
			return this.instance
		}
		if (!this.instances.has(storeName)) {
			const inst = new CIndexedDBCache(storeName)
			this.instances.set(storeName, inst)
			if (storeName === 'cache') {
				this.instance = inst
			}
		}
		return this.instances.get(storeName)!
	}

	public constructor(storeName: string = 'cache') {
		super()
		this.storeName = storeName
		if ((typeof window !== 'undefined')) {
			this._hydrateFromPayload()
		}
	}

	private async _hydrateFromPayload() {
		try {
			const payloadData = getSSRPayload()
			if (!payloadData) return

			const prefix = 'cache:'
			let count = 0
			for (const key in payloadData) {
				if (key.startsWith(prefix)) {
					const value = payloadData[key]
					if (value && typeof value === 'object' && 'data' in value && 'timestamp' in value && 'lifetime' in value) {
						KatluxIndexedDB.open().then(async (db) => {
							try {
								const tx = db.transaction(this.storeName, 'readwrite')
								const store = tx.objectStore(this.storeName)
								store.put(value, key)
								tx.commit?.()
							} catch (e) {
								console.warn('[Katlux Cache] IndexedDB error storing hydrated entry for key: ' + key, e)
							}
						}).catch((err) => {
							console.warn('[Katlux Cache] IndexedDB open error during hydration', err)
						})
					}
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] IndexedDB payload hydration failed', e)
		}
	}

	private async getStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
		return KatluxIndexedDB.getStore(this.storeName as any, mode)
	}

	async getKeyList(context?: any): Promise<Array<string>> {
		if (!(typeof window !== 'undefined')) return []
		try {
			const store = await this.getStore('readonly')
			const keys = await new Promise<string[]>((resolve, reject) => {
				const req = store.getAllKeys()
				req.onsuccess = () => resolve(req.result as string[])
				req.onerror = () => reject(req.error)
			})
			const prefix = 'cache:'
			return keys
				.filter(key => key.startsWith(prefix))
				.map(key => key.substring(prefix.length))
		} catch (e) {
			console.warn('[Katlux Cache] IndexedDB getKeyList failed', e)
			return []
		}
	}

	async get<T>(key: string, context?: any): Promise<T | null> {
		const prefixedKey = 'cache:' + key

		if ((typeof window !== 'undefined')) {
			try {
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
						const writeStore = await this.getStore('readwrite')
						writeStore.delete(prefixedKey)
					}
				}
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error getting key: ' + key, e)
			}
		}

		// Check SSR Payload
		try {
			const payloadData = getSSRPayload(context)

			if (payloadData && payloadData[prefixedKey]) {
				const entry = payloadData[prefixedKey] as ICacheEntry<T>
				if (Date.now() - entry.timestamp <= entry.lifetime) {
					if ((typeof window !== 'undefined')) {
						this.set(key, entry.data, entry.lifetime, context)
					}
					return entry.data
				}
			}
		} catch (e) {
			console.warn('[Katlux Cache] IndexedDB error reading SSR payload for key: ' + key, e)
		}

		return null
	}

	async set<T>(key: string, data: T, lifetime: number, context?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		const entry: ICacheEntry<T> = {
			data,
			timestamp: Date.now(),
			lifetime
		}

		// IndexedDB is client-only. We do not write to the SSR payload here because
		// cache entries must not be embedded into HTML for client hydration.
		// The client will re-fetch from IndexedDB directly if it has a prior entry.

		if ((typeof window !== 'undefined')) {
			try {
				const store = await this.getStore('readwrite')
				await new Promise<void>((resolve, reject) => {
					const req = store.put(entry, prefixedKey)
					req.onsuccess = () => resolve()
					req.onerror = () => reject(req.error)
				})
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error writing key: ' + key, e)
			}
		}
	}

	async remove(key: string, context?: any): Promise<void> {
		const prefixedKey = 'cache:' + key
		if ((typeof window !== 'undefined')) {
			try {
				const store = await this.getStore('readwrite')
				await new Promise<void>((resolve, reject) => {
					const req = store.delete(prefixedKey)
					req.onsuccess = () => resolve()
					req.onerror = () => reject(req.error)
				})
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error deleting key: ' + key, e)
			}
		}
		if ((typeof window === 'undefined') && context) {
			try {
				const payload = context.payload?.data || context.ssrContext?.payload?.data
				if (payload && payload[prefixedKey]) {
					delete payload[prefixedKey]
				}
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error deleting key from SSR payload: ' + key, e)
			}
		}
	}

	async removeByPrefix(prefix: string, context?: any): Promise<void> {
		const fullPrefix = 'cache:' + prefix
		if ((typeof window !== 'undefined')) {
			try {
				const store = await this.getStore('readwrite')
				const allKeys = await new Promise<string[]>((resolve, reject) => {
					const req = store.getAllKeys()
					req.onsuccess = () => resolve(req.result as string[])
					req.onerror = () => reject(req.error)
				})

				const keysToDelete = allKeys.filter(k => k.startsWith(fullPrefix))

				for (const key of keysToDelete) {
					await new Promise<void>((resolve, reject) => {
						const req = store.delete(key)
						req.onsuccess = () => resolve()
						req.onerror = () => reject(req.error)
					})
				}
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error removing by prefix: ' + prefix, e)
			}
		}
		if ((typeof window === 'undefined') && context) {
			try {
				const payload = context.payload?.data || context.ssrContext?.payload?.data
				if (payload) {
					for (const key in payload) {
						if (key.startsWith(fullPrefix)) {
							delete payload[key]
						}
					}
				}
			} catch (e) {
				console.warn('[Katlux Cache] IndexedDB error removing prefix from SSR payload: ' + prefix, e)
			}
		}
	}

	async getRemainingTime(key: string, context?: any): Promise<number | null> {
		if ((typeof window !== 'undefined')) {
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
				console.warn('[Katlux Cache] IndexedDB error in getRemainingTime for key: ' + key, e)
				return null
			}
		}
		return null
	}

	async cleanupExpired(): Promise<void> {
		if (!(typeof window !== 'undefined')) return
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
			console.warn('[Katlux Cache] IndexedDB error during cleanupExpired', e)
		}
	}
}
