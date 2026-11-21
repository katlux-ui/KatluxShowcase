import { describe, it, expect } from 'vitest'
import { normalizeUrl, resolveEffectiveAad } from './encryptionHelpers'

describe('encryptionHelpers branch coverage', () => {
	it('normalizeUrl handles empty, protocol+default ports, trailing slash, hash, and tracking params', () => {
		expect(normalizeUrl('')).toBe('')
		expect(normalizeUrl('   ')).toBe('')
		expect(normalizeUrl(null as any)).toBe('')
		expect(normalizeUrl('HTTP://Example.COM:80/api//users/?utm_source=x&_t=123&b=2&a=1#frag'))
			.toBe('http://example.com/api/users?a=1&b=2')
		expect(normalizeUrl('HTTPS://Example.COM:443/'))
			.toBe('https://example.com/')
		expect(normalizeUrl('api/items/')).toBe('/api/items')
	})

	it('resolveEffectiveAad handles undefined, function aad, baseAad, bindRequestContextAad, and request context', () => {
		expect(resolveEffectiveAad(undefined)).toBeUndefined()
		expect(resolveEffectiveAad({ aad: () => 'fn-aad', bindRequestContextAad: false })).toBe('fn-aad')
		expect(resolveEffectiveAad({ baseAad: 'base-aad', bindRequestContextAad: true, url: '/api/x', method: 'put' }))
			.toContain('base-aad')
		expect(resolveEffectiveAad({ aad: new Uint8Array([1, 2]), bindRequestContextAad: true, url: '/api/x' }))
			.toBeDefined()
	})
})

