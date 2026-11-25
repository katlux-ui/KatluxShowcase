import { describe, it, expect, vi } from 'vitest'
import {
	hashIdentity,
	getEphemeralPassphraseDiscriminator,
	resetEphemeralDiscriminators,
	filterAuthCookies
} from '../../services/RequestProvider/requestHelpers/requestIdentityHelpers'

describe('requestIdentityHelpers branch coverage', () => {
	it('hashIdentity hashes strings deterministically', () => {
		const h1 = hashIdentity('user-1')
		const h2 = hashIdentity('user-1')
		const h3 = hashIdentity('user-2')
		expect(h1).toBe(h2)
		expect(h1).not.toBe(h3)
	})

	it('getEphemeralPassphraseDiscriminator handles objects, primitives, and resetEphemeralDiscriminators', () => {
		resetEphemeralDiscriminators()
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const objKey = { secret: 1 }
		expect(getEphemeralPassphraseDiscriminator(objKey)).toBe(getEphemeralPassphraseDiscriminator(objKey))

		const strId1 = getEphemeralPassphraseDiscriminator('my-passphrase')
		const strId2 = getEphemeralPassphraseDiscriminator('my-passphrase')
		expect(strId1).toBe(strId2)
		expect(warnSpy).toHaveBeenCalledTimes(1)

		expect(getEphemeralPassphraseDiscriminator(12345)).toMatch(/^ephem_/)
		warnSpy.mockRestore()
	})

	it('filterAuthCookies strips analytics/consent cookies and keeps auth cookies', () => {
		expect(filterAuthCookies('')).toBe('')
		const filtered = filterAuthCookies('_ga=123; session=abc; _gid=456; ; auth_token=xyz; _fbp=789')
		expect(filtered).toBe('session=abc; auth_token=xyz')
	})
})

