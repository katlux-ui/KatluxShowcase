/**
 * Decodes HTML entity representations (hex, dec, named) to prevent evasion.
 */
function decodeHtmlEntities(str: string): string {
	return str
		.replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
		.replace(/&#([0-9]+);?/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
		.replace(/&tab;/gi, '\t')
		.replace(/&newline;/gi, '\n')
		.replace(/&colon;/gi, ':')
}

/**
 * Sanitizes an HTML or SVG string by stripping dangerous tags, inline event handlers,
 * and malicious protocol URIs (XSS protection).
 */
export function sanitizeHtml(input: string | null | undefined): string {
	if (!input || typeof input !== 'string') return ''

	let sanitized = input

	// 1. Remove dangerous executable and external resource tags and their contents
	const dangerousTags = [
		'script', 'iframe', 'object', 'embed', 'applet',
		'meta', 'link', 'base', 'style', 'form', 'input', 'button', 'textarea'
	]
	for (const tag of dangerousTags) {
		const tagRegex = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>|<${tag}\\b[^>]*\\/?>`, 'gi')
		sanitized = sanitized.replace(tagRegex, '')
	}

	// 2. Remove inline DOM event handlers (e.g., onload=..., onerror=..., onclick=...)
	// Matches whitespace or slash delimiter before 'on*' (e.g. <svg/onload=...>, <svg onload=...>)
	sanitized = sanitized.replace(/[\s/]+on[a-zA-Z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')

	// 3. Remove javascript:, vbscript:, or dangerous data: URIs in attributes (with entity decoding check)
	sanitized = sanitized.replace(
		/[\s/]+(?:href|xlink:href|src|action|data|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
		(match, qDouble, qSingle, unquoted) => {
			const rawVal = qDouble ?? qSingle ?? unquoted ?? ''
			// Normalize entity encodings, control characters, and whitespace in URI scheme
			const normalized = decodeHtmlEntities(rawVal).replace(/[\u0000-\u001F\u007F-\u009F\s]/g, '').toLowerCase()
			if (
				normalized.startsWith('javascript:') ||
				normalized.startsWith('vbscript:') ||
				normalized.startsWith('data:text/html') ||
				normalized.startsWith('data:image/svg+xml')
			) {
				return ''
			}
			return match
		}
	)

	return sanitized
}

