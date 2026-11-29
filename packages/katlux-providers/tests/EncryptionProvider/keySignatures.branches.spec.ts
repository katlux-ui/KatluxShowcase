import { describe, it, expect } from 'vitest'
import {
	computeBlindIndexSchemeId,
	deriveBlindIndexHmacKey,
	computeBlindIndex,
	_bidxHmacKeyCache,
	clearBlindIndexKeyCache,
	generateSigningKeyPair,
	sign,
	verify
} from '../../services/EncryptionProvider/keyManager/keySignatures'

describe('keySignatures branch coverage', () => {
	it('computeBlindIndexSchemeId covers framing, scope, kid, locale, asciiFold, and normalizer options', () => {
		expect(computeBlindIndexSchemeId()).toBe('lp1|scope=field-type|locale=default|asciiFold=0|norm=none')
		expect(computeBlindIndexSchemeId({
			framing: 'lp1',
			legacyUnscopedTokens: true,
			includeKidInHmac: true,
			locale: 'tr-TR',
			asciiFold: true,
			normalizerId: 'custom-v1'
		})).toBe('lp1|scope=unscoped+kid|locale=tr-TR|asciiFold=1|norm=custom-v1')
		expect(() => computeBlindIndexSchemeId({
			framing: 'legacy-unframed' as any
		})).toThrow(/ERR_BIDX_UNSUPPORTED_FRAMING/)
		expect(computeBlindIndexSchemeId({
			kid: 'k1',
			normalizer: (v) => v
		})).toBe('lp1|scope=field-type+kid|locale=default|asciiFold=0|norm=custom')
	})

	it('clearBlindIndexKeyCache evicts derived HMAC keys and generateSigningKeyPair produces working P-384 ECDSA keys', async () => {
		clearBlindIndexKeyCache()
		expect(_bidxHmacKeyCache.size).toBe(0)

		const hmacKey = await deriveBlindIndexHmacKey('passphrase-with-sufficient-entropy-32!', { kdfIterations: 1000 })
		const token = await computeBlindIndex('alice@example.com', hmacKey, {
			field: 'email',
			type: 'eq'
		})
		expect(token).toMatch(/^[a-f0-9]{64}$/)
		expect(_bidxHmacKeyCache.size).toBe(1)

		clearBlindIndexKeyCache()
		expect(_bidxHmacKeyCache.size).toBe(0)

		const pair = await generateSigningKeyPair('P-384', true)
		expect(pair.publicKey.type).toBe('public')
		expect(pair.privateKey.type).toBe('private')
		expect((pair.publicKey.algorithm as EcKeyAlgorithm).name).toBe('ECDSA')
		expect((pair.publicKey.algorithm as EcKeyAlgorithm).namedCurve).toBe('P-384')
		expect(pair.privateKey.extractable).toBe(true)

		const sig = await sign('authenticated-message', pair.privateKey)
		expect(await verify('authenticated-message', sig, pair.publicKey)).toBe(true)
		expect(await verify('tampered-message', sig, pair.publicKey)).toBe(false)
	})
})

