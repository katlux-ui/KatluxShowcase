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
 *
 * SECURITY WARNING & THREAT MODEL NOTICE:
 * Storing pinned public keys in raw browser `localStorage` lacks hardware-backed integrity protection.
 * An XSS payload executing `localStorage.clear()` or deleting individual pinning keys will wipe stored pins
 * and force a silent fresh Trust-On-First-Use (TOFU) key registration. For high-security environments,
 * consider using signed server-side attestation, an authenticated IndexedDB store with subkey HMAC,
 * or an immutable storage back-end.
 */
export class CLocalStorageKeyPinningStore implements IKeyPinningStore {
	private static readonly _keyLocks = new Map<string, Promise<void>>()
	private static _casCounter = 0
	private readonly prefix: string

	constructor(private readonly namespace: string = 'default') {
		this.prefix = `katlux:pin:${this.namespace}:`
	}

	private getStorage(): Storage {
		if (typeof localStorage === 'undefined') {
			throw new Error(
				'[CLocalStorageKeyPinningStore] ERR_SSR_STORAGE_UNAVAILABLE: localStorage is not available in Server-Side Rendering (SSR) environments. ' +
				'Use CMemoryKeyPinningStore or provide a persistent server-side IKeyPinningStore adapter.'
			)
		}
		return localStorage
	}

	private getKey(entityId: string): string {
		return `${this.prefix}${entityId}`
	}

	private static generateCasToken(): string {
		const seq = ++CLocalStorageKeyPinningStore._casCounter
		let rand: string
		if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
			const buf = new Uint8Array(8)
			globalThis.crypto.getRandomValues(buf)
			rand = Array.from(buf, b => b.toString(16).padStart(2, '0')).join('')
		} else {
			rand = Math.random().toString(36).slice(2)
		}
		return `${Date.now().toString(36)}-${seq.toString(36)}-${rand}`
	}

	private static isValidNextPin(entityId: string, next: IKeyPin): boolean {
		return Boolean(
			next &&
			typeof next === 'object' &&
			!Array.isArray(next) &&
			next.entityId === entityId &&
			typeof next.fingerprint === 'string' &&
			next.fingerprint.length > 0 &&
			typeof next.pinnedAt === 'number' &&
			Number.isFinite(next.pinnedAt) &&
			typeof next.attestationSequence === 'number' &&
			Number.isFinite(next.attestationSequence)
		)
	}

	private static parseStoredPin(
		raw: string | null,
		entityId: string
	):
		| { status: 'empty'; raw: null }
		| { status: 'corrupted'; raw: string }
		| { status: 'valid'; raw: string; pin: IKeyPin; version: number; token?: string } {
		if (raw === null) {
			return { status: 'empty', raw: null }
		}
		if (typeof raw !== 'string' || raw.length === 0) {
			return { status: 'corrupted', raw: String(raw) }
		}
		let parsed: unknown
		try {
			parsed = JSON.parse(raw)
		} catch {
			return { status: 'corrupted', raw }
		}
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
			return { status: 'corrupted', raw }
		}
		const rec = parsed as Record<string, unknown>
		if (
			rec.entityId !== entityId ||
			typeof rec.fingerprint !== 'string' ||
			rec.fingerprint.length === 0 ||
			typeof rec.pinnedAt !== 'number' ||
			!Number.isFinite(rec.pinnedAt) ||
			typeof rec.attestationSequence !== 'number' ||
			!Number.isFinite(rec.attestationSequence)
		) {
			return { status: 'corrupted', raw }
		}
		const rawVersion = rec.__casVersion
		let version = 0
		if (rawVersion !== undefined) {
			if (typeof rawVersion !== 'number' || !Number.isInteger(rawVersion) || rawVersion < 0) {
				return { status: 'corrupted', raw }
			}
			version = rawVersion
		}
		const rawToken = rec.__casToken
		let token: string | undefined
		if (rawToken !== undefined) {
			if (typeof rawToken !== 'string' || rawToken.length === 0) {
				return { status: 'corrupted', raw }
			}
			token = rawToken
		}
		return {
			status: 'valid',
			raw,
			pin: {
				entityId: rec.entityId,
				fingerprint: rec.fingerprint,
				pinnedAt: rec.pinnedAt,
				attestationSequence: rec.attestationSequence
			},
			version,
			token
		}
	}

	private async withKeyLock<T>(storageKey: string, task: () => Promise<T> | T): Promise<T> {
		const prev = CLocalStorageKeyPinningStore._keyLocks.get(storageKey) ?? Promise.resolve()
		let release!: () => void
		const current = new Promise<void>(resolve => {
			release = resolve
		})
		const tail = prev.then(() => current, () => current)
		CLocalStorageKeyPinningStore._keyLocks.set(storageKey, tail)

		await prev
		try {
			const locks = typeof navigator !== 'undefined'
				? (navigator as { locks?: { request?: <R>(name: string, options: { mode: 'exclusive' | 'shared' }, callback: () => Promise<R>) => Promise<R> } }).locks
				: undefined
			if (locks && typeof locks.request === 'function') {
				let taskStarted = false
				try {
					return await locks.request(`katlux:lock:${storageKey}`, { mode: 'exclusive' }, async () => {
						taskStarted = true
						return await task()
					})
				} catch (err) {
					if (taskStarted) throw err
					return await task()
				}
			}
			return await task()
		} finally {
			release()
			if (CLocalStorageKeyPinningStore._keyLocks.get(storageKey) === tail) {
				CLocalStorageKeyPinningStore._keyLocks.delete(storageKey)
			}
		}
	}

	async get(entityId: string): Promise<IKeyPin | null> {
		const storage = this.getStorage()
		const raw = storage.getItem(this.getKey(entityId))
		const state = CLocalStorageKeyPinningStore.parseStoredPin(raw, entityId)
		return state.status === 'valid' ? { ...state.pin } : null
	}

	async compareAndSet(
		entityId: string,
		expectedFingerprint: string | null,
		next: IKeyPin
	): Promise<boolean> {
		const storageKey = this.getKey(entityId)
		return this.withKeyLock(storageKey, () => {
			const storage = this.getStorage()
			if (!CLocalStorageKeyPinningStore.isValidNextPin(entityId, next)) {
				return false
			}

			const rawBefore = storage.getItem(storageKey)
			const before = CLocalStorageKeyPinningStore.parseStoredPin(rawBefore, entityId)
			if (before.status === 'corrupted') {
				return false
			}
			const currentFingerprint = before.status === 'valid' ? before.pin.fingerprint : null
			if (currentFingerprint !== expectedFingerprint) {
				return false
			}

			const nextVersion = (before.status === 'valid' ? before.version : 0) + 1
			const casToken = CLocalStorageKeyPinningStore.generateCasToken()
			const recordToStore = {
				entityId: next.entityId,
				fingerprint: next.fingerprint,
				pinnedAt: next.pinnedAt,
				attestationSequence: next.attestationSequence,
				__casVersion: nextVersion,
				__casToken: casToken
			}
			const serialized = JSON.stringify(recordToStore)

			// Pre-write snapshot guard: detect any concurrent mutation before writing
			if (storage.getItem(storageKey) !== rawBefore) {
				return false
			}

			storage.setItem(storageKey, serialized)

			// Strict read-after-write verification: confirm exact serialized record persisted uncorrupted
			const rawAfter = storage.getItem(storageKey)
			if (rawAfter !== serialized) {
				return false
			}
			const after = CLocalStorageKeyPinningStore.parseStoredPin(rawAfter, entityId)
			if (
				after.status !== 'valid' ||
				after.version !== nextVersion ||
				after.token !== casToken ||
				after.pin.entityId !== next.entityId ||
				after.pin.fingerprint !== next.fingerprint ||
				after.pin.pinnedAt !== next.pinnedAt ||
				after.pin.attestationSequence !== next.attestationSequence
			) {
				return false
			}

			return true
		})
	}

	async delete(entityId: string): Promise<void> {
		const storageKey = this.getKey(entityId)
		await this.withKeyLock(storageKey, () => {
			const storage = this.getStorage()
			storage.removeItem(storageKey)
		})
	}

	async clear(): Promise<void> {
		const storage = this.getStorage()
		const keysToRemove: string[] = []
		for (let i = 0; i < storage.length; i++) {
			const key = storage.key(i)
			if (key && key.startsWith(this.prefix)) {
				keysToRemove.push(key)
			}
		}
		for (const key of keysToRemove) {
			storage.removeItem(key)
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

