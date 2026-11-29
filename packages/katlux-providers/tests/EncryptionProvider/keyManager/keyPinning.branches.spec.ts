import { describe, it, expect } from 'vitest'
import { resolveAuthorityCryptoKey } from '#providers/EncryptionProvider/keyManager/keyPinning'
import { getKeyFingerprint } from '#providers/EncryptionProvider/keyManager/keySignatures'

describe('keyPinning branch coverage', () => {
	it('resolveAuthorityCryptoKey resolves direct keys, computed fingerprints, and blocks prototype keys', async () => {
		expect(await resolveAuthorityCryptoKey(null as any, 'fp')).toBeNull()
		expect(await resolveAuthorityCryptoKey(new Map(), '')).toBeNull()

		const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
		const realFp = await getKeyFingerprint(kp.publicKey)

		// Map lookup: direct key and fingerprint fallback
		const map = new Map<string, CryptoKey>([['fp-1', kp.publicKey]])
		expect(await resolveAuthorityCryptoKey(map, 'fp-1')).toBe(kp.publicKey)
		expect(await resolveAuthorityCryptoKey(map, realFp)).toBe(kp.publicKey)
		expect(await resolveAuthorityCryptoKey(map, 'missing')).toBeNull()

		// Array lookup: descriptor entry, raw CryptoKey fingerprint match, and malformed items
		const arr = [{ fingerprint: 'fp-2', key: kp.publicKey }]
		expect(await resolveAuthorityCryptoKey(arr as any, 'fp-2')).toBe(kp.publicKey)
		expect(await resolveAuthorityCryptoKey([kp.publicKey] as any, realFp)).toBe(kp.publicKey)
		expect(await resolveAuthorityCryptoKey([null, {}] as any, 'fp-2')).toBeNull()

		// Record lookup: direct key, computed fingerprint fallback, and prototype key rejection
		const rec = { 'fp-3': kp.publicKey }
		expect(await resolveAuthorityCryptoKey(rec as any, 'fp-3')).toBe(kp.publicKey)
		expect(await resolveAuthorityCryptoKey(rec as any, realFp)).toBe(kp.publicKey)
		expect(await resolveAuthorityCryptoKey(rec as any, 'missing')).toBeNull()
		expect(await resolveAuthorityCryptoKey(rec as any, 'toString')).toBeNull()
		expect(await resolveAuthorityCryptoKey(rec as any, '__proto__')).toBeNull()
	})
})

