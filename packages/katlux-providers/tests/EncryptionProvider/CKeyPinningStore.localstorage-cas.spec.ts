import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { CLocalStorageKeyPinningStore } from '#providers/EncryptionProvider/CKeyPinningStore'
import type { IKeyPin } from '#providers/EncryptionProvider/types'

function createPin(entityId: string, fingerprint: string, sequence = 0, pinnedAt = 1_700_000_000_000): IKeyPin {
	return {
		entityId,
		fingerprint,
		pinnedAt,
		attestationSequence: sequence
	}
}

describe('CLocalStorageKeyPinningStore', () => {
	const originalLocalStorage = globalThis.localStorage
	const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator')

	beforeEach(() => {
		globalThis.localStorage = originalLocalStorage
		if (typeof localStorage !== 'undefined') {
			localStorage.clear()
		}
	})

	afterEach(() => {
		globalThis.localStorage = originalLocalStorage
		if (originalNavigatorDescriptor) {
			Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor)
		}
		vi.restoreAllMocks()
	})

	it('serializes concurrent TOFU compareAndSet calls so only one writer succeeds across single and multiple store instances', async () => {
		const storeA = new CLocalStorageKeyPinningStore('race-tofu')
		const storeB = new CLocalStorageKeyPinningStore('race-tofu')

		const candidates = [
			createPin('alice', 'SHA256:fp-1', 0, 1001),
			createPin('alice', 'SHA256:fp-2', 0, 1002),
			createPin('alice', 'SHA256:fp-3', 0, 1003),
			createPin('alice', 'SHA256:fp-4', 0, 1004)
		]

		const results = await Promise.all([
			storeA.compareAndSet('alice', null, candidates[0]),
			storeB.compareAndSet('alice', null, candidates[1]),
			storeA.compareAndSet('alice', null, candidates[2]),
			storeB.compareAndSet('alice', null, candidates[3])
		])

		const winners = results.filter(Boolean)
		expect(winners).toHaveLength(1)
		const winningIndex = results.indexOf(true)
		const stored = await storeA.get('alice')
		expect(stored).toEqual(candidates[winningIndex])
		// Internal CAS metadata must not leak through get()
		expect(stored).not.toHaveProperty('__casVersion')
		expect(stored).not.toHaveProperty('__casToken')
	})

	it('serializes concurrent pin rotation compareAndSet calls against the same expectedFingerprint', async () => {
		const store = new CLocalStorageKeyPinningStore('race-rotate')
		const initial = createPin('bob', 'SHA256:fp-initial', 0, 1000)
		expect(await store.compareAndSet('bob', null, initial)).toBe(true)

		const rotationA = createPin('bob', 'SHA256:fp-rot-a', 1, 2000)
		const rotationB = createPin('bob', 'SHA256:fp-rot-b', 1, 2001)

		const [resA, resB] = await Promise.all([
			store.compareAndSet('bob', 'SHA256:fp-initial', rotationA),
			store.compareAndSet('bob', 'SHA256:fp-initial', rotationB)
		])

		expect([resA, resB].filter(Boolean)).toHaveLength(1)
		const stored = await store.get('bob')
		expect(stored).toEqual(resA ? rotationA : rotationB)
	})

	it('detects concurrent cross-tab overwrites during read-after-write verification', async () => {
		const backing = new Map<string, string>()
		const otherTabPin = JSON.stringify({
			...createPin('carol', 'SHA256:other-tab-winner', 0, 5000),
			__casVersion: 1,
			__casToken: 'other-tab-token'
		})

		const racingStorage: Storage = {
			get length() { return backing.size },
			clear: () => backing.clear(),
			key: (index: number) => Array.from(backing.keys())[index] ?? null,
			removeItem: (key: string) => { backing.delete(key) },
			getItem: (key: string) => backing.get(key) ?? null,
			setItem: (key: string, _value: string) => {
				// Simulate another browser tab overwriting the slot right after our write
				backing.set(key, otherTabPin)
			}
		}
		globalThis.localStorage = racingStorage

		const store = new CLocalStorageKeyPinningStore('cross-tab-race')
		const ok = await store.compareAndSet('carol', null, createPin('carol', 'SHA256:our-pin', 0, 5000))
		expect(ok).toBe(false)
		expect(await store.get('carol')).toEqual(createPin('carol', 'SHA256:other-tab-winner', 0, 5000))
	})

	it('detects silent write drop or truncation via read-after-write verification', async () => {
		const backing = new Map<string, string>()
		let mode: 'drop' | 'truncate' = 'drop'

		const faultyStorage: Storage = {
			get length() { return backing.size },
			clear: () => backing.clear(),
			key: (index: number) => Array.from(backing.keys())[index] ?? null,
			removeItem: (key: string) => { backing.delete(key) },
			getItem: (key: string) => backing.get(key) ?? null,
			setItem: (key: string, value: string) => {
				if (mode === 'drop') return
				backing.set(key, value.slice(0, 10))
			}
		}
		globalThis.localStorage = faultyStorage

		const store = new CLocalStorageKeyPinningStore('faulty-storage')
		expect(await store.compareAndSet('dave', null, createPin('dave', 'SHA256:fp-dave'))).toBe(false)

		mode = 'truncate'
		expect(await store.compareAndSet('dave', null, createPin('dave', 'SHA256:fp-dave'))).toBe(false)
	})

	it('aborts before setItem when pre-write snapshot detects concurrent storage mutation', async () => {
		const backing = new Map<string, string>()
		let readCount = 0
		const setItemSpy = vi.fn((key: string, value: string) => {
			backing.set(key, value)
		})

		const mutatingStorage: Storage = {
			get length() { return backing.size },
			clear: () => backing.clear(),
			key: (index: number) => Array.from(backing.keys())[index] ?? null,
			removeItem: (key: string) => { backing.delete(key) },
			getItem: (key: string) => {
				readCount++
				if (readCount === 2) {
					// Simulate another tab inserting a pin between read and write
					backing.set(key, JSON.stringify(createPin('eve', 'SHA256:concurrent-insert')))
				}
				return backing.get(key) ?? null
			},
			setItem: setItemSpy
		}
		globalThis.localStorage = mutatingStorage

		const store = new CLocalStorageKeyPinningStore('pre-write-guard')
		expect(await store.compareAndSet('eve', null, createPin('eve', 'SHA256:late-writer'))).toBe(false)
		expect(setItemSpy).not.toHaveBeenCalled()
	})

	it('fails closed when existing localStorage record is corrupted or malformed instead of resetting TOFU', async () => {
		const store = new CLocalStorageKeyPinningStore('corrupt-guard')
		const storageKey = 'katlux:pin:corrupt-guard:frank'

		for (const corruptPayload of [
			'{not-valid-json',
			'',
			'null',
			'[]',
			JSON.stringify({ entityId: 'frank' }),
			JSON.stringify({ entityId: 'wrong-entity', fingerprint: 'SHA256:x', pinnedAt: 1, attestationSequence: 0 }),
			JSON.stringify({ ...createPin('frank', 'SHA256:x'), __casVersion: -1 })
		]) {
			localStorage.setItem(storageKey, corruptPayload)
			expect(await store.get('frank')).toBeNull()
			// Must NOT treat corrupted storage as empty slot (null)
			expect(await store.compareAndSet('frank', null, createPin('frank', 'SHA256:replacement'))).toBe(false)
			// Corrupted value was not silently overwritten
			expect(localStorage.getItem(storageKey)).toBe(corruptPayload)
		}

		// Positive companion: after explicit delete(), fresh TOFU compareAndSet succeeds
		await store.delete('frank')
		expect(await store.compareAndSet('frank', null, createPin('frank', 'SHA256:clean-pin'))).toBe(true)
		expect(await store.get('frank')).toEqual(createPin('frank', 'SHA256:clean-pin'))
	})

	it('rejects malformed or entity-mismatched next pin records without mutating storage', async () => {
		const store = new CLocalStorageKeyPinningStore('validate-next')

		expect(await store.compareAndSet('grace', null, createPin('other-id', 'SHA256:fp-1'))).toBe(false)
		expect(await store.compareAndSet('grace', null, createPin('grace', ''))).toBe(false)
		expect(await store.compareAndSet('grace', null, createPin('grace', 'SHA256:fp-1', Number.NaN))).toBe(false)
		expect(await store.get('grace')).toBeNull()
	})

	it('remains backwards-compatible with legacy plain IKeyPin JSON entries and upgrades them on rotation', async () => {
		const store = new CLocalStorageKeyPinningStore('legacy-compat')
		const legacyPin = createPin('heidi', 'SHA256:legacy-fp', 0, 1_600_000_000_000)
		localStorage.setItem('katlux:pin:legacy-compat:heidi', JSON.stringify(legacyPin))

		expect(await store.get('heidi')).toEqual(legacyPin)
		expect(await store.compareAndSet('heidi', null, createPin('heidi', 'SHA256:other'))).toBe(false)

		const rotated = createPin('heidi', 'SHA256:new-fp', 1, 1_700_000_000_000)
		expect(await store.compareAndSet('heidi', 'SHA256:legacy-fp', rotated)).toBe(true)
		expect(await store.get('heidi')).toEqual(rotated)
	})

	it('uses navigator.locks when available, falls back on restricted Web Locks, and releases queue on storage errors', async () => {
		const acquiredLocks: string[] = []
		const mockRequest = vi.fn(async (name: string, _opts: any, cb: () => Promise<any>) => {
			acquiredLocks.push(name)
			return await cb()
		})
		Object.defineProperty(globalThis, 'navigator', {
			configurable: true,
			value: { locks: { request: mockRequest } }
		})

		const store = new CLocalStorageKeyPinningStore('weblocks-ns')
		expect(await store.compareAndSet('ivan', null, createPin('ivan', 'SHA256:fp-ivan'))).toBe(true)
		expect(acquiredLocks).toContain('katlux:lock:katlux:pin:weblocks-ns:ivan')

		// Restricted Web Locks (throws SecurityError before executing callback) falls back cleanly
		mockRequest.mockRejectedValueOnce(new DOMException('Locks unavailable in opaque origin', 'SecurityError'))
		expect(
			await store.compareAndSet('ivan', 'SHA256:fp-ivan', createPin('ivan', 'SHA256:fp-ivan-2', 1))
		).toBe(true)
		expect(await store.get('ivan')).toEqual(createPin('ivan', 'SHA256:fp-ivan-2', 1))

		// Storage error thrown inside callback propagates and does NOT deadlock subsequent CAS calls
		const originalSetItem = localStorage.setItem.bind(localStorage)
		const quotaStorage: Storage = {
			get length() { return localStorage.length },
			clear: () => originalLocalStorage.clear(),
			key: (i: number) => originalLocalStorage.key(i),
			removeItem: (k: string) => originalLocalStorage.removeItem(k),
			getItem: (k: string) => originalLocalStorage.getItem(k),
			setItem: vi.fn(() => {
				throw new Error('QuotaExceededError')
			})
		}
		globalThis.localStorage = quotaStorage
		await expect(
			store.compareAndSet('ivan', 'SHA256:fp-ivan-2', createPin('ivan', 'SHA256:fp-ivan-3', 2))
		).rejects.toThrow('QuotaExceededError')

		// Restore working storage and verify lock was released (no deadlock)
		globalThis.localStorage = originalLocalStorage
		expect(
			await store.compareAndSet('ivan', 'SHA256:fp-ivan-2', createPin('ivan', 'SHA256:fp-ivan-3', 2))
		).toBe(true)
		expect(originalSetItem).toBeTypeOf('function')
	})
})

