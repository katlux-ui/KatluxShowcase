import { describe, it, expect, afterEach, vi } from 'vitest'
import {
	hashIdentity,
	getEphemeralPassphraseDiscriminator,
	resetEphemeralDiscriminators,
	filterAuthCookies
} from '../../services/RequestProvider/requestHelpers/requestIdentityHelpers'

describe('requestIdentityHelpers branch coverage', () => {
	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it('hashIdentity hashes strings deterministically on both Node SHA-256 and browser cyb53 fallback', () => {
		const h1 = hashIdentity('user-1')
		const h2 = hashIdentity('user-1')
		const h3 = hashIdentity('user-2')
		expect(h1).toBe(h2)
		expect(h1).not.toBe(h3)
		expect(h1).toMatch(/^[0-9a-f]{16}$/)

		// Browser fallback when Node process is unavailable
		vi.stubGlobal('process', undefined)
		const b1 = hashIdentity('user-1')
		const b2 = hashIdentity('user-1')
		const b3 = hashIdentity('user-2')
		expect(b1).toBe(b2)
		expect(b1).not.toBe(b3)
		expect(b1).toMatch(/^[0-9a-f]+$/)
	})

	it('getEphemeralPassphraseDiscriminator isolates objects, strings, and primitives and resets cleanly', () => {
		resetEphemeralDiscriminators()
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const objKey1 = { secret: 1 }
		const objKey2 = { secret: 1 }
		const objId1 = getEphemeralPassphraseDiscriminator(objKey1)
		expect(objId1).toMatch(/^ephem_[0-9a-f]+$/)
		expect(getEphemeralPassphraseDiscriminator(objKey1)).toBe(objId1)
		expect(getEphemeralPassphraseDiscriminator(objKey2)).not.toBe(objId1)
		expect(warnSpy).not.toHaveBeenCalled()

		const strId1 = getEphemeralPassphraseDiscriminator('my-passphrase')
		const strId2 = getEphemeralPassphraseDiscriminator('my-passphrase')
		const strIdOther = getEphemeralPassphraseDiscriminator('other-passphrase')
		expect(strId1).toMatch(/^ephem_[0-9a-f]+$/)
		expect(strId1).toBe(strId2)
		expect(strId1).not.toBe(strIdOther)
		expect(warnSpy).toHaveBeenCalledTimes(1)
		expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('without a "kid" or "keyId"'))

		const numId1 = getEphemeralPassphraseDiscriminator(12345)
		expect(numId1).toMatch(/^ephem_[0-9a-f]+$/)
		expect(getEphemeralPassphraseDiscriminator(12345)).toBe(numId1)
		expect(getEphemeralPassphraseDiscriminator(67890)).not.toBe(numId1)

		// Reset invalidates cached string discriminators and re-arms the once-per-session warning
		resetEphemeralDiscriminators()
		const strIdAfterReset = getEphemeralPassphraseDiscriminator('my-passphrase')
		expect(strIdAfterReset).not.toBe(strId1)
		expect(warnSpy).toHaveBeenCalledTimes(2)
	})

	it('filterAuthCookies strips analytics/consent cookies case-insensitively and preserves auth cookies', () => {
		expect(filterAuthCookies('')).toBe('')
		expect(filterAuthCookies('_ga=1; _gid=2; _gat=3; _fbp=4; _clck=5; _clsk=6; CookieConsent=yes')).toBe('')
		const filtered = filterAuthCookies('_GA=123; session=abc; _gid=456; ; auth_token=xyz; _fbp=789; cookieconsent_status=allow')
		expect(filtered).toBe('session=abc; auth_token=xyz')
	})
})

