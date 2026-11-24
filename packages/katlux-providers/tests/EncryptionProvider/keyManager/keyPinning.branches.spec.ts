import { describe, it, expect } from 'vitest'
import { resolveAuthorityCryptoKey } from '../../../services/EncryptionProvider/keyManager/keyPinning'

describe('keyPinning branch coverage', () => {
	it('resolveAuthorityCryptoKey handles null, Map, Array, and Record inputs', async () => {
		expect(await resolveAuthorityCryptoKey(null as any, 'fp')).toBeNull()
		expect(await resolveAuthorityCryptoKey(new Map(), '')).toBeNull()

		const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
		const map = new Map<string, CryptoKey>([['fp-1', kp.publicKey]])
		expect(await resolveAuthorityCryptoKey(map, 'fp-1')).toBe(kp.publicKey)
		expect(await resolveAuthorityCryptoKey(map, 'missing')).toBeNull()

		const arr = [{ fingerprint: 'fp-2', key: kp.publicKey }]
		expect(await resolveAuthorityCryptoKey(arr as any, 'fp-2')).toBe(kp.publicKey)
		expect(await resolveAuthorityCryptoKey([null, {}] as any, 'fp-2')).toBeNull()

		const rec = { 'fp-3': kp.publicKey }
		expect(await resolveAuthorityCryptoKey(rec as any, 'fp-3')).toBe(kp.publicKey)
		expect(await resolveAuthorityCryptoKey(rec as any, 'missing')).toBeNull()
	})
})

