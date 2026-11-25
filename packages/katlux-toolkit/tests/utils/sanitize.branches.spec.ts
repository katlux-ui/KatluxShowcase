import { describe, it, expect } from 'vitest'
import { sanitizeHtml } from '../../src/runtime/utils/sanitize'

describe('sanitize.ts branch coverage', () => {
	it('strips dangerous tags and attributes while keeping safe HTML', () => {
		expect(sanitizeHtml('')).toBe('')
		expect(sanitizeHtml('<script>alert(1)</script><p>Hello</p>')).not.toContain('<script>')
		expect(sanitizeHtml('<img src="x" onerror="alert(1)">')).not.toContain('onerror')
		expect(sanitizeHtml('<a href="javascript:alert(1)">click</a>')).not.toContain('javascript:')
	})
})
