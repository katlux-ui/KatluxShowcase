import { describe, it, expect } from 'vitest'
import { sanitizeHtml } from '#toolkit/utils/sanitize'

describe('sanitizeHtml', () => {
	it('preserves clean SVG markup and attributes', () => {
		const cleanSvg = '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>'
		const result = sanitizeHtml(cleanSvg)
		expect(result).toBe(cleanSvg)
	})

	it('preserves SVG definitions, gradients, CSS variables, and local clipPath/url references', () => {
		const svgWithDefs = '<svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="grad1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#06B6D4"/><stop offset="100%" stop-color="#A3E635"/></linearGradient><clipPath id="clip1"><rect x="0" y="0" width="24" height="24" rx="4"/></clipPath></defs><rect x="5" y="13" width="3.5" height="3.5" fill="var(--icon-secondary, #FFD700)" clip-path="url(#clip1)"/><path d="M0 0" fill="url(#grad1)"/></svg>'
		expect(sanitizeHtml(svgWithDefs)).toBe(svgWithDefs)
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

	it('strips attributes placed immediately after quoted attributes without whitespace', () => {
		const noSpace = '<svg viewBox="0 0 1 1"onload=alert(1)><path d="M0 0"onmouseover="steal()"/></svg>'
		const result = sanitizeHtml(noSpace)
		expect(result).toBe('<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>')
		expect(result).not.toContain('onload')
		expect(result).not.toContain('onmouseover')
	})

	it('prevents nested tag reconstruction bypasses', () => {
		expect(sanitizeHtml('<scr<script>ipt>')).toBe('')
		expect(sanitizeHtml('<scr<script>alert(1)</script>ipt>')).not.toContain('<script')
		expect(sanitizeHtml('<scr<script>alert(1)</script>ipt>')).not.toContain('alert(1)')
		expect(sanitizeHtml('<<script>alert(1)</script>')).not.toContain('<script')
		expect(sanitizeHtml('<<script>alert(1)</script>')).not.toContain('alert(1)')
		expect(sanitizeHtml('<svg><scr<script>alert(1)</script>ipt></svg>')).not.toContain('<script')
		expect(sanitizeHtml('<svg><scr<script>alert(1)</script>ipt></svg>')).not.toContain('alert(1)')
		expect(sanitizeHtml('<st<style></style>yle>body{background:red}</style>')).not.toContain('<style')
	})

	it('strips foreignObject elements and all nested HTML/XSS content', () => {
		const nestedForeign = '<svg><foreignObject width="100" height="100"><foreignObject><div onclick="alert(1)">inner</div></foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="alert(2)"/><script>alert(3)</script></body></foreignObject><circle cx="5" cy="5" r="5"/></svg>'
		const result = sanitizeHtml(nestedForeign)
		expect(result).toBe('<svg><circle cx="5" cy="5" r="5"/></svg>')
		expect(result).not.toContain('foreignObject')
		expect(result).not.toContain('onerror')
		expect(result).not.toContain('alert')
	})

	it('restricts <use> href and xlink:href strictly to local fragment IDs', () => {
		const maliciousUse = '<svg><use href="https://evil.com/sprite.svg#icon"/><use xlink:href="//evil.com/s.svg#x"/><use href="javascript:alert(1)"/><use href="data:image/svg+xml,<svg/>"/><use href="external.svg#icon"/><use href="#valid-icon"/></svg>'
		const result = sanitizeHtml(maliciousUse)
		expect(result).not.toContain('evil.com')
		expect(result).not.toContain('javascript:')
		expect(result).not.toContain('data:')
		expect(result).not.toContain('external.svg')
		expect(result).toContain('<use href="#valid-icon"/>')
	})

	it('strips javascript:, vbscript:, data:, and protocol-relative URIs from href, xlink:href, and src', () => {
		const malicious = '<a href="javascript:alert(1)"><text xlink:href="javascript:void(0)">Click</text></a><img src="//evil.com/track.png" alt="x"/><img src="\\\\evil.com/track.png" alt="y"/><a href="/\\evil.com">Slash</a><a href="\\/evil.com">Backslash</a><image href="data:image/svg+xml,<svg/>"/>'
		const result = sanitizeHtml(malicious)
		expect(result).not.toContain('javascript:')
		expect(result).not.toContain('evil.com')
		expect(result).not.toContain('data:')
		expect(result).toContain('<img alt="x">')
		expect(result).toContain('<img alt="y">')
	})

	it('enforces rel="noopener noreferrer" on anchors with target="_blank"', () => {
		expect(sanitizeHtml('<a href="https://example.com" target="_blank">open</a>')).toBe(
			'<a href="https://example.com" target="_blank" rel="noopener noreferrer">open</a>'
		)
		expect(sanitizeHtml('<a href="https://example.com" target="_blank" rel="nofollow noopener">open</a>')).toBe(
			'<a href="https://example.com" target="_blank" rel="nofollow noopener noreferrer">open</a>'
		)
	})

	it('strips inline event handlers with slash delimiters (<svg/onload=...>)', () => {
		const slashBypass = '<svg/onload=alert(1)><image/onerror=steal() href="test.png"/></svg>'
		const result = sanitizeHtml(slashBypass)
		expect(result).not.toContain('onload')
		expect(result).not.toContain('onerror')
		expect(result).not.toContain('steal()')
		expect(result).toContain('<image href="test.png"/>')
	})

	it('strips entity-encoded, semicolon-less, whitespace-split, and null-byte obfuscated URIs', () => {
		const vectors = [
			'<a href="&#x6A;&#x61;vascript:alert(1)">Click</a>',
			'<a href="&#106&#97&#118&#97&#115&#99&#114&#105&#112&#116&#58alert(1)">NoSemi</a>',
			'<a href="&#0000106;avascript:alert(1)">ZeroPad</a>',
			'<a href="java&Tab;script&colon;alert(1)">Named</a>',
			'<a href="java\u0000script:alert(1)">NullByte</a>',
			'<a href="&#65642;avascript:alert(1)">OverflowCodePoint</a>'
		]
		for (const vector of vectors) {
			const result = sanitizeHtml(vector)
			expect(result).not.toContain('javascript:')
			expect(result).not.toContain('href=')
		}
	})

	it('blocks external url() references and expression() in presentation attributes', () => {
		const malicious = '<svg><path d="M0 0" fill="url(https://evil.com/leak)" stroke="expression(alert(1))" clip-path="url(javascript:alert(1))"/></svg>'
		const result = sanitizeHtml(malicious)
		expect(result).toBe('<svg><path d="M0 0"/></svg>')
	})

	it('strips dangerous SVG animation, style, title integration, iframe, object, embed, and form elements', () => {
		const malicious = '<svg><iframe src="https://evil.com"></iframe><embed src="malware.swf"><object data="x"></object><style>svg{background:url(https://evil.com)}</style><animate attributeName="href" values="javascript:alert(1)"/><set attributeName="onbegin" to="alert(1)"/><title><img src="x" onerror="alert(1)"/></title><form action="https://evil.com"><input type="text"/></form></svg>'
		const result = sanitizeHtml(malicious)
		expect(result).toBe('<svg></svg>')
	})

	it('drops comments, CDATA, processing instructions, non-SVG xmlns, unclosed tags, and balances open tags', () => {
		const dirty = '<?xml version="1.0"?><!-- comment --><![CDATA[<script>alert(1)</script>]]><svg xmlns="http://www.w3.org/1999/xhtml"><path d="M0 0"/><svg onload="alert(1"'
		const result = sanitizeHtml(dirty)
		expect(result).not.toContain('comment')
		expect(result).not.toContain('CDATA')
		expect(result).not.toContain('xhtml')
		expect(result).not.toContain('onload')
		expect(result).toBe('<svg><path d="M0 0"/></svg>')
	})

	it('ignores stray closing tags that could break outer container markup during SSR', () => {
		const stray = '</span></svg><circle cx="5" cy="5" r="5"/>'
		const result = sanitizeHtml(stray)
		expect(result).toBe('<circle cx="5" cy="5" r="5"/>')
	})

	it('handles null, undefined, and empty string safely', () => {
		expect(sanitizeHtml(null)).toBe('')
		expect(sanitizeHtml(undefined)).toBe('')
		expect(sanitizeHtml('')).toBe('')
	})
})
