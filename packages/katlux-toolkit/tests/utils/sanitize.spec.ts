import { describe, it, expect } from 'vitest'
import { sanitizeHtml } from '#toolkit/utils/sanitize'

describe('sanitizeHtml & XSS Prevention (TASK-023)', () => {
	it('preserves clean SVG markup and attributes', () => {
		const cleanSvg = '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>'
		const result = sanitizeHtml(cleanSvg)
		expect(result).toBe(cleanSvg)
	})

	it('strips script tags and their contents', () => {
		const malicious = '<svg><script>alert("xss")</script><circle cx="5" cy="5" r="5"/></svg>'
		const result = sanitizeHtml(malicious)
		expect(result).not.toContain('<script>')
		expect(result).not.toContain('alert("xss")')
		expect(result).toContain('<circle cx="5" cy="5" r="5"/>')
	})

	it('strips inline event handlers (onload, onerror, onclick, onmouseover)', () => {
		const malicious = '<svg onload="alert(1)" onclick="stealCookies()"><image href="x" onerror="alert(2)"/></svg>'
		const result = sanitizeHtml(malicious)
		expect(result).not.toContain('onload')
		expect(result).not.toContain('onclick')
		expect(result).not.toContain('onerror')
		expect(result).not.toContain('stealCookies')
	})

	it('strips javascript: URIs from href and xlink:href attributes', () => {
		const malicious = '<a href="javascript:alert(1)"><text xlink:href="javascript:void(0)">Click</text></a>'
		const result = sanitizeHtml(malicious)
		expect(result).not.toContain('javascript:')
	})

	it('strips dangerous iframe, object, and embed tags', () => {
		const malicious = '<svg><iframe src="https://evil.com"></iframe><embed src="malware.swf"></embed></svg>'
		const result = sanitizeHtml(malicious)
		expect(result).not.toContain('<iframe')
		expect(result).not.toContain('<embed')
	})

	it('strips inline event handlers with slash delimiters (<svg/onload=...>)', () => {
		const slashBypass = '<svg/onload=alert(1)><image/onerror=steal() href="test.png"/>'
		const result = sanitizeHtml(slashBypass)
		expect(result).not.toContain('onload')
		expect(result).not.toContain('onerror')
		expect(result).not.toContain('steal()')
	})

	it('strips entity-encoded javascript: URIs', () => {
		const entityBypass = '<a href="&#x6A;&#x61;vascript:alert(1)"><text>Click</text></a>'
		const result = sanitizeHtml(entityBypass)
		expect(result).not.toContain('javascript:')
		expect(result).not.toContain('href=')
	})

	it('strips dangerous form and input elements', () => {
		const malicious = '<svg><form action="https://evil.com"><input type="text"/></form></svg>'
		const result = sanitizeHtml(malicious)
		expect(result).not.toContain('<form')
		expect(result).not.toContain('<input')
	})

	it('handles null, undefined, and empty string safely', () => {
		expect(sanitizeHtml(null)).toBe('')
		expect(sanitizeHtml(undefined)).toBe('')
		expect(sanitizeHtml('')).toBe('')
	})
})

