import { describe, it, expect } from 'vitest'
import { sanitizeHtml } from '../../src/runtime/utils/sanitize'

describe('sanitize.ts branch coverage', () => {
	it('strips dangerous tags and attributes while preserving safe HTML output', () => {
		expect(sanitizeHtml('')).toBe('')
		expect(sanitizeHtml('<script>alert(1)</script><p>Hello</p>')).toBe('<p>Hello</p>')
		expect(sanitizeHtml('<img src="https://example.com/a.png" alt="Logo" onerror="alert(1)">')).toBe(
			'<img src="https://example.com/a.png" alt="Logo">'
		)
		expect(sanitizeHtml('<a href="javascript:alert(1)">click</a>')).toBe('<a>click</a>')
		expect(sanitizeHtml('<a href="java&#x73;cript:alert(1)">encoded</a>')).toBe('<a>encoded</a>')
		expect(sanitizeHtml('<a href="https://example.com" target="_blank">safe</a>')).toBe(
			'<a href="https://example.com" target="_blank" rel="noopener noreferrer">safe</a>'
		)
	})
})
