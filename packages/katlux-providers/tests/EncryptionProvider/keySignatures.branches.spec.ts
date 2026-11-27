import { describe, it, expect } from 'vitest'
import {
	computeBlindIndexSchemeId,
	clearBlindIndexKeyCache,
	generateSigningKeyPair
} from '../../services/EncryptionProvider/keyManager/keySignatures'

describe('keySignatures branch coverage', () => {
	it('computeBlindIndexSchemeId covers framing, scope, kid, locale, asciiFold, and normalizer options', () => {
		expect(computeBlindIndexSchemeId()).toContain('lp1|scope=field-type|locale=default|asciiFold=0|norm=none')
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
		})).toContain('+kid|locale=default|asciiFold=0|norm=custom')
	})

	it('clearBlindIndexKeyCache and generateSigningKeyPair work across curves', async () => {
		clearBlindIndexKeyCache()
		const pair = await generateSigningKeyPair('P-384', true)
		expect(pair.publicKey).toBeDefined()
		expect(pair.privateKey).toBeDefined()
	})
})

