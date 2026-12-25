/**
 * Decodes HTML entity representations (hex, decimal, and named obfuscation entities)
 * safely using code-point validation to prevent entity-encoding evasion.
 */
function decodeHtmlEntities(str: string): string {
	return str
		.replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => safeFromCodePoint(parseInt(hex, 16)))
		.replace(/&#([0-9]+);?/g, (_, dec: string) => safeFromCodePoint(parseInt(dec, 10)))
		.replace(/&(tab|newline|colon|semi|lpar|rpar|sol|bsol|quot|apos|amp|lt|gt|nbsp);/gi, (match, name: string) => {
			switch (name.toLowerCase()) {
				case 'tab': return '\t'
				case 'newline': return '\n'
				case 'colon': return ':'
				case 'semi': return ';'
				case 'lpar': return '('
				case 'rpar': return ')'
				case 'sol': return '/'
				case 'bsol': return '\\'
				case 'quot': return '"'
				case 'apos': return '\''
				case 'amp': return '&'
				case 'lt': return '<'
				case 'gt': return '>'
				case 'nbsp': return '\u00A0'
				default: return match
			}
		})
}

function safeFromCodePoint(codePoint: number): string {
	if (!Number.isFinite(codePoint) || codePoint <= 0 || codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
		return '\uFFFD'
	}
	return String.fromCodePoint(codePoint)
}

function escapeText(text: string): string {
	return text.replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttrValue(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
}

/**
 * Canonical allowlist of safe SVG and basic HTML tags (lowercase key -> canonical tag name).
 */
const ALLOWED_TAGS: Record<string, string> = {
	svg: 'svg',
	g: 'g',
	defs: 'defs',
	symbol: 'symbol',
	use: 'use',
	clippath: 'clipPath',
	mask: 'mask',
	pattern: 'pattern',
	marker: 'marker',
	lineargradient: 'linearGradient',
	radialgradient: 'radialGradient',
	stop: 'stop',
	path: 'path',
	circle: 'circle',
	rect: 'rect',
	line: 'line',
	polyline: 'polyline',
	polygon: 'polygon',
	ellipse: 'ellipse',
	text: 'text',
	tspan: 'tspan',
	image: 'image',
	a: 'a',
	p: 'p',
	span: 'span',
	div: 'div',
	b: 'b',
	strong: 'strong',
	i: 'i',
	em: 'em',
	u: 'u',
	br: 'br',
	hr: 'hr',
	ul: 'ul',
	ol: 'ol',
	li: 'li',
	img: 'img',
	small: 'small',
	sub: 'sub',
	sup: 'sup',
	code: 'code',
	pre: 'pre'
}

const HTML_VOID_TAGS = new Set(['br', 'hr', 'img'])

const SVG_SELF_CLOSING_TAGS = new Set([
	'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'stop', 'use', 'image'
])

const RAW_TEXT_SKIP_TAGS = new Set([
	'script', 'style', 'textarea', 'title', 'xmp', 'noscript', 'noembed', 'noframes', 'plaintext'
])

const NESTED_SKIP_TAGS = new Set([
	'foreignobject', 'iframe', 'object', 'applet', 'template'
])

/**
 * Canonical allowlist of safe presentation, geometry, accessibility, and strictly scoped URI attributes.
 */
const ALLOWED_ATTRS: Record<string, string> = {
	viewbox: 'viewBox',
	preserveaspectratio: 'preserveAspectRatio',
	xmlns: 'xmlns',
	'xmlns:xlink': 'xmlns:xlink',
	width: 'width',
	height: 'height',
	x: 'x',
	y: 'y',
	x1: 'x1',
	y1: 'y1',
	x2: 'x2',
	y2: 'y2',
	cx: 'cx',
	cy: 'cy',
	r: 'r',
	rx: 'rx',
	ry: 'ry',
	dx: 'dx',
	dy: 'dy',
	d: 'd',
	points: 'points',
	pathlength: 'pathLength',
	fill: 'fill',
	'fill-opacity': 'fill-opacity',
	'fill-rule': 'fill-rule',
	stroke: 'stroke',
	'stroke-width': 'stroke-width',
	'stroke-linecap': 'stroke-linecap',
	'stroke-linejoin': 'stroke-linejoin',
	'stroke-miterlimit': 'stroke-miterlimit',
	'stroke-dasharray': 'stroke-dasharray',
	'stroke-dashoffset': 'stroke-dashoffset',
	'stroke-opacity': 'stroke-opacity',
	opacity: 'opacity',
	color: 'color',
	display: 'display',
	visibility: 'visibility',
	overflow: 'overflow',
	'vector-effect': 'vector-effect',
	'shape-rendering': 'shape-rendering',
	'paint-order': 'paint-order',
	transform: 'transform',
	'transform-origin': 'transform-origin',
	'clip-rule': 'clip-rule',
	'clip-path': 'clip-path',
	mask: 'mask',
	gradientunits: 'gradientUnits',
	gradienttransform: 'gradientTransform',
	spreadmethod: 'spreadMethod',
	offset: 'offset',
	'stop-color': 'stop-color',
	'stop-opacity': 'stop-opacity',
	fx: 'fx',
	fy: 'fy',
	fr: 'fr',
	clippathunits: 'clipPathUnits',
	maskunits: 'maskUnits',
	maskcontentunits: 'maskContentUnits',
	patternunits: 'patternUnits',
	patterncontentunits: 'patternContentUnits',
	patterntransform: 'patternTransform',
	markerwidth: 'markerWidth',
	markerheight: 'markerHeight',
	refx: 'refX',
	refy: 'refY',
	orient: 'orient',
	markerunits: 'markerUnits',
	'marker-start': 'marker-start',
	'marker-mid': 'marker-mid',
	'marker-end': 'marker-end',
	'font-size': 'font-size',
	'font-family': 'font-family',
	'font-weight': 'font-weight',
	'font-style': 'font-style',
	'text-anchor': 'text-anchor',
	'dominant-baseline': 'dominant-baseline',
	'alignment-baseline': 'alignment-baseline',
	'letter-spacing': 'letter-spacing',
	'word-spacing': 'word-spacing',
	'text-decoration': 'text-decoration',
	id: 'id',
	class: 'class',
	role: 'role',
	'aria-label': 'aria-label',
	'aria-hidden': 'aria-hidden',
	'aria-labelledby': 'aria-labelledby',
	'aria-describedby': 'aria-describedby',
	focusable: 'focusable',
	alt: 'alt',
	title: 'title',
	href: 'href',
	'xlink:href': 'xlink:href',
	src: 'src',
	target: 'target',
	rel: 'rel'
}

const FRAGMENT_ID_RE = /^#[a-zA-Z_][a-zA-Z0-9_.:-]*$/
const SAFE_ID_RE = /^[a-zA-Z_][a-zA-Z0-9_.:-]*$/
const SAFE_CLASS_RE = /^[a-zA-Z0-9_\s-]+$/
const ALLOWED_A_TARGETS = new Set(['_blank', '_self', '_parent', '_top'])

const PRESENTATION_URL_ATTRS = new Set([
	'fill', 'stroke', 'clip-path', 'mask', 'marker-start', 'marker-mid', 'marker-end', 'color', 'stop-color'
])

function isAsciiAlpha(ch: string): boolean {
	const code = ch.charCodeAt(0)
	return (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
}

function isWhitespace(ch: string): boolean {
	return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f'
}

function stripControlAndWhitespace(str: string): string {
	// eslint-disable-next-line no-control-regex -- Strip C0/C1 control characters and whitespace before URI scheme check
	return str.replace(/[\u0000-\u0020\u007F-\u009F]/g, '')
}

function isSafeUri(decodedValue: string, allowedSchemes: Set<string>, fragmentOnly: boolean): boolean {
	const normalized = stripControlAndWhitespace(decodedValue)
	if (!normalized) return false
	if (fragmentOnly) {
		return FRAGMENT_ID_RE.test(normalized)
	}
	if (normalized.startsWith('#')) {
		return FRAGMENT_ID_RE.test(normalized)
	}
	// Block protocol-relative external URLs (//evil.com/..., \\evil.com/..., /\evil.com/..., \/evil.com/...)
	if (/^[/\\]{2}/.test(normalized)) {
		return false
	}
	// Check for scheme before first path/query/fragment delimiter
	const firstDelimiter = normalized.search(/[/?#]/)
	const authorityOrSchemePrefix = firstDelimiter === -1 ? normalized : normalized.slice(0, firstDelimiter)
	const colonIndex = authorityOrSchemePrefix.indexOf(':')
	if (colonIndex !== -1) {
		const scheme = authorityOrSchemePrefix.slice(0, colonIndex).toLowerCase()
		return allowedSchemes.has(scheme)
	}
	return true
}

function hasOnlyLocalUrlReferences(decodedValue: string): boolean {
	const normalized = stripControlAndWhitespace(decodedValue).toLowerCase()
	if (
		normalized.includes('javascript:') ||
		normalized.includes('vbscript:') ||
		normalized.includes('data:') ||
		normalized.includes('expression(') ||
		normalized.includes('@import')
	) {
		return false
	}
	let searchFrom = 0
	while (true) {
		const idx = normalized.indexOf('url(', searchFrom)
		if (idx === -1) break
		const closeIdx = normalized.indexOf(')', idx + 4)
		if (closeIdx === -1) return false
		const inner = normalized.slice(idx + 4, closeIdx).replace(/^['"]|['"]$/g, '')
		if (!FRAGMENT_ID_RE.test(inner)) {
			return false
		}
		searchFrom = closeIdx + 1
	}
	return true
}

function validateAndFormatAttr(tagKey: string, attrKey: string, rawValue: string): string | null {
	const decoded = decodeHtmlEntities(rawValue)

	if (attrKey === 'xmlns') {
		return decoded === 'http://www.w3.org/2000/svg' ? decoded : null
	}
	if (attrKey === 'xmlns:xlink') {
		return decoded === 'http://www.w3.org/1999/xlink' ? decoded : null
	}
	if (attrKey === 'id') {
		return SAFE_ID_RE.test(decoded) ? decoded : null
	}
	if (attrKey === 'class') {
		return SAFE_CLASS_RE.test(decoded) ? decoded : null
	}
	if (attrKey === 'target') {
		return tagKey === 'a' && ALLOWED_A_TARGETS.has(decoded) ? decoded : null
	}
	if (attrKey === 'rel') {
		return tagKey === 'a' && SAFE_CLASS_RE.test(decoded) ? decoded : null
	}
	if (attrKey === 'href' || attrKey === 'xlink:href') {
		if (tagKey === 'use') {
			return isSafeUri(decoded, new Set(), true) ? decoded : null
		}
		if (tagKey === 'a') {
			return isSafeUri(decoded, new Set(['http', 'https', 'mailto', 'tel']), false) ? decoded : null
		}
		if (tagKey === 'image') {
			return isSafeUri(decoded, new Set(['http', 'https']), false) ? decoded : null
		}
		return null
	}
	if (attrKey === 'src') {
		if (tagKey === 'img') {
			return isSafeUri(decoded, new Set(['http', 'https']), false) ? decoded : null
		}
		return null
	}
	if (PRESENTATION_URL_ATTRS.has(attrKey)) {
		return hasOnlyLocalUrlReferences(decoded) ? decoded : null
	}

	const normalized = stripControlAndWhitespace(decoded).toLowerCase()
	if (
		normalized.includes('javascript:') ||
		normalized.includes('vbscript:') ||
		normalized.includes('expression(')
	) {
		return null
	}
	return decoded
}

/**
 * Skips content inside a raw-text dangerous tag (e.g., script, style, title) until its closing tag.
 */
function skipRawTextTag(input: string, startIndex: number, tagKey: string): number {
	if (tagKey === 'plaintext') return input.length
	const lower = input.toLowerCase()
	const closeNeedle = `</${tagKey}`
	let idx = startIndex
	while (idx < input.length) {
		const matchIdx = lower.indexOf(closeNeedle, idx)
		if (matchIdx === -1) return input.length
		const afterIdx = matchIdx + closeNeedle.length
		if (afterIdx >= input.length) return input.length
		const nextCh = input[afterIdx]
		if (nextCh === '>' || nextCh === '/' || isWhitespace(nextCh)) {
			const endGt = input.indexOf('>', afterIdx)
			return endGt === -1 ? input.length : endGt + 1
		}
		idx = afterIdx
	}
	return input.length
}

/**
 * Skips content inside a nested dangerous container tag (e.g., foreignObject, iframe, template).
 */
function skipNestedContainerTag(input: string, startIndex: number, tagKey: string): number {
	const lower = input.toLowerCase()
	let idx = startIndex
	let depth = 1

	while (idx < input.length && depth > 0) {
		const ltIdx = input.indexOf('<', idx)
		if (ltIdx === -1) return input.length

		if (lower.startsWith('<!--', ltIdx)) {
			const commentEnd = input.indexOf('-->', ltIdx + 4)
			idx = commentEnd === -1 ? input.length : commentEnd + 3
			continue
		}

		const isClose = input[ltIdx + 1] === '/'
		const nameStart = isClose ? ltIdx + 2 : ltIdx + 1
		if (nameStart >= input.length || !isAsciiAlpha(input[nameStart])) {
			idx = ltIdx + 1
			continue
		}

		let nameEnd = nameStart
		while (nameEnd < input.length && !isWhitespace(input[nameEnd]) && input[nameEnd] !== '>' && input[nameEnd] !== '/') {
			nameEnd++
		}
		const foundTag = lower.slice(nameStart, nameEnd)

		// Advance past the tag, respecting attribute quotes
		let cursor = nameEnd
		let quote: string | null = null
		let selfClosing = false
		while (cursor < input.length) {
			const ch = input[cursor]
			if (quote) {
				if (ch === quote) quote = null
			} else if (ch === '"' || ch === '\'') {
				quote = ch
			} else if (ch === '/' && input[cursor + 1] === '>') {
				selfClosing = true
				cursor += 2
				break
			} else if (ch === '>') {
				cursor++
				break
			}
			cursor++
		}

		if (!isClose && RAW_TEXT_SKIP_TAGS.has(foundTag)) {
			idx = skipRawTextTag(input, cursor, foundTag)
			continue
		}

		if (foundTag === tagKey) {
			if (isClose) {
				depth--
			} else if (!selfClosing) {
				depth++
			}
		}

		idx = cursor
	}

	return idx
}

interface IParsedTag {
	tagKey: string
	isClose: boolean
	selfClosing: boolean
	attrs: Array<{ key: string; value: string }>
	nextIndex: number
	closed: boolean
}

function parseTag(input: string, ltIndex: number): IParsedTag {
	let idx = ltIndex + 1
	let isClose = false
	if (input[idx] === '/') {
		isClose = true
		idx++
	}

	const nameStart = idx
	while (idx < input.length && !isWhitespace(input[idx]) && input[idx] !== '>' && input[idx] !== '/' && input[idx] !== '<') {
		idx++
	}
	const tagKey = input.slice(nameStart, idx).toLowerCase()
	if (input[idx] === '<') {
		return { tagKey, isClose, selfClosing: false, attrs: [], nextIndex: idx, closed: false }
	}
	const attrs: Array<{ key: string; value: string }> = []
	let selfClosing = false

	while (idx < input.length) {
		const ch = input[idx]
		if (isWhitespace(ch)) {
			idx++
			continue
		}
		if (ch === '>') {
			return { tagKey, isClose, selfClosing, attrs, nextIndex: idx + 1, closed: true }
		}
		if (ch === '/') {
			if (input[idx + 1] === '>') {
				selfClosing = true
				return { tagKey, isClose, selfClosing, attrs, nextIndex: idx + 2, closed: true }
			}
			idx++
			continue
		}

		// Read attribute name
		const attrStart = idx
		while (
			idx < input.length &&
			!isWhitespace(input[idx]) &&
			input[idx] !== '=' &&
			input[idx] !== '>' &&
			input[idx] !== '/'
		) {
			idx++
		}
		const attrKey = input.slice(attrStart, idx).toLowerCase()

		while (idx < input.length && isWhitespace(input[idx])) {
			idx++
		}

		let attrValue = ''
		if (input[idx] === '=') {
			idx++
			while (idx < input.length && isWhitespace(input[idx])) {
				idx++
			}
			if (idx < input.length && (input[idx] === '"' || input[idx] === '\'')) {
				const quote = input[idx]
				idx++
				const valStart = idx
				while (idx < input.length && input[idx] !== quote) {
					idx++
				}
				attrValue = input.slice(valStart, idx)
				if (input[idx] === quote) {
					idx++
				}
			} else {
				const valStart = idx
				while (idx < input.length && !isWhitespace(input[idx]) && input[idx] !== '>') {
					idx++
				}
				attrValue = input.slice(valStart, idx)
			}
		}

		if (!isClose && attrKey) {
			attrs.push({ key: attrKey, value: attrValue })
		}
	}

	return { tagKey, isClose, selfClosing, attrs, nextIndex: input.length, closed: false }
}

/**
 * Sanitizes an HTML or SVG string using an SSR-safe, zero-DOM strict allowlist
 * tokenizer and reconstructor. Runs identically in Browser, Node SSR, and Edge workers.
 */
export function sanitizeHtml(input: string | null | undefined): string {
	if (!input || typeof input !== 'string') return ''

	// Strip null bytes to prevent split-keyword evasion
	// eslint-disable-next-line no-control-regex -- Strip NUL bytes for HTML sanitizer security
	const cleanInput = input.replace(/\u0000/g, '')
	const out: string[] = []
	const tagStack: string[] = []
	let idx = 0

	while (idx < cleanInput.length) {
		const ltIdx = cleanInput.indexOf('<', idx)
		if (ltIdx === -1) {
			out.push(escapeText(cleanInput.slice(idx)))
			break
		}

		if (ltIdx > idx) {
			out.push(escapeText(cleanInput.slice(idx, ltIdx)))
		}

		// Drop HTML/XML comments
		if (cleanInput.startsWith('<!--', ltIdx)) {
			const commentEnd = cleanInput.indexOf('-->', ltIdx + 4)
			idx = commentEnd === -1 ? cleanInput.length : commentEnd + 3
			continue
		}

		// Drop CDATA sections
		if (cleanInput.startsWith('<![CDATA[', ltIdx)) {
			const cdataEnd = cleanInput.indexOf(']]>', ltIdx + 9)
			idx = cdataEnd === -1 ? cleanInput.length : cdataEnd + 3
			continue
		}

		// Drop DOCTYPE / XML declarations / processing instructions
		if (cleanInput.startsWith('<!', ltIdx) || cleanInput.startsWith('<?', ltIdx)) {
			const gtEnd = cleanInput.indexOf('>', ltIdx + 2)
			idx = gtEnd === -1 ? cleanInput.length : gtEnd + 1
			continue
		}

		const nextChar = cleanInput[ltIdx + 1]
		if (!nextChar) {
			out.push('&lt;')
			break
		}

		const isClosingCandidate = nextChar === '/'
		const nameFirstChar = isClosingCandidate ? cleanInput[ltIdx + 2] : nextChar
		if (!nameFirstChar || !isAsciiAlpha(nameFirstChar)) {
			// Not a valid tag open; emit literal '<' escaped and advance by 1
			out.push('&lt;')
			idx = ltIdx + 1
			continue
		}

		const parsed = parseTag(cleanInput, ltIdx)
		idx = parsed.nextIndex

		// Drop unclosed/truncated tags to prevent attribute breakout at EOF
		if (!parsed.closed) {
			continue
		}

		if (parsed.isClose) {
			const canonicalClose = ALLOWED_TAGS[parsed.tagKey]
			if (!canonicalClose || HTML_VOID_TAGS.has(parsed.tagKey)) {
				continue
			}
			const stackIdx = tagStack.lastIndexOf(canonicalClose)
			if (stackIdx !== -1) {
				while (tagStack.length > stackIdx) {
					const popped = tagStack.pop()!
					out.push(`</${popped}>`)
				}
			}
			continue
		}

		// Skip dangerous raw-text or nested container tags along with their contents
		if (RAW_TEXT_SKIP_TAGS.has(parsed.tagKey)) {
			idx = skipRawTextTag(cleanInput, idx, parsed.tagKey)
			continue
		}
		if (NESTED_SKIP_TAGS.has(parsed.tagKey)) {
			if (!parsed.selfClosing || parsed.tagKey !== 'foreignobject') {
				idx = skipNestedContainerTag(cleanInput, idx, parsed.tagKey)
			}
			continue
		}

		const canonicalTag = ALLOWED_TAGS[parsed.tagKey]
		if (!canonicalTag) {
			continue
		}

		const seenAttrs = new Set<string>()
		const formattedAttrs: string[] = []
		let hasBlankTarget = false
		let existingRel: string | null = null
		let relIndex = -1
		for (const attr of parsed.attrs) {
			const canonicalAttr = ALLOWED_ATTRS[attr.key]
			if (!canonicalAttr || seenAttrs.has(canonicalAttr)) {
				continue
			}
			const safeVal = validateAndFormatAttr(parsed.tagKey, attr.key, attr.value)
			if (safeVal === null) {
				continue
			}
			seenAttrs.add(canonicalAttr)
			if (canonicalTag === 'a' && canonicalAttr === 'target' && safeVal === '_blank') {
				hasBlankTarget = true
			}
			if (canonicalTag === 'a' && canonicalAttr === 'rel') {
				existingRel = safeVal
				relIndex = formattedAttrs.length
			}
			formattedAttrs.push(`${canonicalAttr}="${escapeAttrValue(safeVal)}"`)
		}

		if (canonicalTag === 'a' && hasBlankTarget) {
			const tokens = existingRel ? existingRel.split(/\s+/).filter(Boolean) : []
			const lowerTokens = new Set(tokens.map(t => t.toLowerCase()))
			if (!lowerTokens.has('noopener')) tokens.push('noopener')
			if (!lowerTokens.has('noreferrer')) tokens.push('noreferrer')
			const mergedRel = `rel="${escapeAttrValue(tokens.join(' '))}"`
			if (relIndex !== -1) {
				formattedAttrs[relIndex] = mergedRel
			} else {
				formattedAttrs.push(mergedRel)
			}
		}

		const attrSegment = formattedAttrs.length > 0 ? ` ${formattedAttrs.join(' ')}` : ''
		if (HTML_VOID_TAGS.has(parsed.tagKey)) {
			out.push(`<${canonicalTag}${attrSegment}>`)
		} else if (parsed.selfClosing && SVG_SELF_CLOSING_TAGS.has(parsed.tagKey)) {
			out.push(`<${canonicalTag}${attrSegment}/>`)
		} else {
			out.push(`<${canonicalTag}${attrSegment}>`)
			tagStack.push(canonicalTag)
		}
	}

	while (tagStack.length > 0) {
		const popped = tagStack.pop()!
		out.push(`</${popped}>`)
	}

	return out.join('')
}
