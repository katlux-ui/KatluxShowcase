/**
 * Lexical masking and signature scanning helpers for TypeScript/JavaScript type analysis.
 */

const REGEX_PRECEDERS = new Set([
	'(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '^', '~', '+', '-', '*', '%', '<', '>'
])

/**
 * Replaces comments, string literals, template literals, and RegExp literals
 * with spaces (preserving newlines and exact character indices) so structural
 * regexes and brace/paren balancers never match tokens inside comments or strings.
 */
export function maskCommentsAndLiterals(text: string): string {
	const chars = text.split('')
	const len = chars.length
	let i = 0
	let lastNonSpaceChar = ''

	while (i < len) {
		const ch = chars[i]
		const next = chars[i + 1]

		// 1. Line comment: // ...
		if (ch === '/' && next === '/') {
			chars[i] = ' '
			chars[i + 1] = ' '
			i += 2
			while (i < len && chars[i] !== '\n') {
				chars[i] = ' '
				i++
			}
			continue
		}

		// 2. Block comment: /* ... */
		if (ch === '/' && next === '*') {
			chars[i] = ' '
			chars[i + 1] = ' '
			i += 2
			while (i < len) {
				if (chars[i] === '*' && chars[i + 1] === '/') {
					chars[i] = ' '
					chars[i + 1] = ' '
					i += 2
					break
				}
				if (chars[i] !== '\n') chars[i] = ' '
				i++
			}
			continue
		}

		// 3. Single or double quoted string (single-line unless escaped)
		if (ch === "'" || ch === '"') {
			const quote = ch
			i++ // keep opening quote
			while (i < len) {
				const c = chars[i]
				if (c === '\\') {
					chars[i] = ' '
					if (i + 1 < len && chars[i + 1] !== '\n') chars[i + 1] = ' '
					i += 2
					continue
				}
				if (c === quote) {
					i++ // keep closing quote
					break
				}
				if (c === '\n') {
					break
				}
				chars[i] = ' '
				i++
			}
			lastNonSpaceChar = quote
			continue
		}

		// 4. Template literal: ` ... `
		if (ch === '`') {
			i++ // keep opening backtick
			while (i < len) {
				const c = chars[i]
				if (c === '\\') {
					chars[i] = ' '
					if (i + 1 < len && chars[i + 1] !== '\n') chars[i + 1] = ' '
					i += 2
					continue
				}
				if (c === '`') {
					i++ // keep closing backtick
					break
				}
				if (c !== '\n') chars[i] = ' '
				i++
			}
			lastNonSpaceChar = '`'
			continue
		}

		// 5. RegExp literal: / ... /flags (bounded to single line)
		if (ch === '/' && (!lastNonSpaceChar || REGEX_PRECEDERS.has(lastNonSpaceChar))) {
			let j = i + 1
			let inCharClass = false
			let foundClose = -1
			while (j < len && chars[j] !== '\n') {
				if (chars[j] === '\\') {
					j += 2
					continue
				}
				if (chars[j] === '[') {
					inCharClass = true
				} else if (chars[j] === ']') {
					inCharClass = false
				} else if (chars[j] === '/' && !inCharClass) {
					foundClose = j
					break
				}
				j++
			}
			if (foundClose !== -1 && foundClose > i + 1) {
				for (let k = i + 1; k < foundClose; k++) {
					chars[k] = ' '
				}
				i = foundClose + 1
				while (i < len && /[a-z]/i.test(chars[i])) {
					i++
				}
				lastNonSpaceChar = '/'
				continue
			}
		}

		if (!/\s/.test(ch)) {
			lastNonSpaceChar = ch
		}
		i++
	}

	return chars.join('')
}

/**
 * Extracts an immediately preceding JSDoc comment (without crossing statements or other comments)
 * and checks for @deprecated annotations.
 */
export function extractLeadingJsDoc(
	cleanContent: string,
	declOffset: number
): { deprecated?: string | boolean; startOffset: number } {
	const before = cleanContent.slice(0, declOffset)
	const trimmed = before.trimEnd()
	if (!trimmed.endsWith('*/')) {
		return { startOffset: declOffset }
	}
	const commentStart = trimmed.lastIndexOf('/**')
	if (commentStart === -1) {
		return { startOffset: declOffset }
	}
	const commentBody = trimmed.slice(commentStart + 3, trimmed.length - 2)
	if (commentBody.includes('*/')) {
		return { startOffset: declOffset }
	}
	const depMatch = commentBody.match(/@deprecated(?:\s+([^\r\n*]+))?/)
	const deprecated = depMatch ? (depMatch[1]?.trim() || true) : undefined
	return {
		deprecated,
		startOffset: deprecated ? commentStart : declOffset
	}
}

/**
 * Finds matching closing brace or parenthesis on a masked string.
 */
export function findBalancedClose(
	maskedText: string,
	openIndex: number,
	openChar = '{',
	closeChar = '}'
): number {
	let count = 0
	for (let i = openIndex; i < maskedText.length; i++) {
		const char = maskedText[i]
		if (char === openChar) {
			count++
		} else if (char === closeChar) {
			count--
			if (count === 0) {
				return i
			}
		}
	}
	return -1
}

/**
 * Scans past an optional TypeScript return type annotation (including inline object types like `: { a: number }`)
 * to locate the true opening `{` of a function body or `=>` of an arrow function.
 */
export function findFunctionReturnAndBody(
	maskedContent: string,
	cleanContent: string,
	parenEnd: number,
	isArrow = false
): { returnType?: string; bodyOpenIndex: number; isConciseArrow?: boolean } | null {
	let i = parenEnd + 1
	const len = maskedContent.length

	while (i < len && /\s/.test(maskedContent[i])) i++
	if (i >= len) return null

	let returnType: string | undefined

	if (maskedContent[i] === ':') {
		const colonIndex = i
		i++ // skip ':'
		let angleDepth = 0
		let parenDepth = 0
		let bracketDepth = 0
		let lastNonSpace = ':'

		while (i < len) {
			const ch = maskedContent[i]
			const nextCh = maskedContent[i + 1]

			if (/\s/.test(ch)) {
				i++
				continue
			}

			if (ch === '=' && nextCh === '>') {
				if (
					isArrow &&
					angleDepth === 0 &&
					parenDepth === 0 &&
					bracketDepth === 0 &&
					lastNonSpace !== ':' &&
					lastNonSpace !== '|' &&
					lastNonSpace !== '&'
				) {
					break
				}
				lastNonSpace = '=>'
				i += 2
				continue
			}

			if (ch === '(') {
				parenDepth++
				lastNonSpace = '('
				i++
				continue
			}
			if (ch === ')') {
				if (parenDepth > 0) parenDepth--
				lastNonSpace = ')'
				i++
				continue
			}
			if (ch === '[') {
				bracketDepth++
				lastNonSpace = '['
				i++
				continue
			}
			if (ch === ']') {
				if (bracketDepth > 0) bracketDepth--
				lastNonSpace = ']'
				i++
				continue
			}
			if (ch === '<') {
				angleDepth++
				lastNonSpace = '<'
				i++
				continue
			}
			if (ch === '>') {
				if (angleDepth > 0) angleDepth--
				lastNonSpace = '>'
				i++
				continue
			}

			if (angleDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
				if (ch === ';') {
					return null
				}
				if (ch === '{') {
					if (
						lastNonSpace === ':' ||
						lastNonSpace === '|' ||
						lastNonSpace === '&' ||
						lastNonSpace === '=>'
					) {
						const closeBrace = findBalancedClose(maskedContent, i, '{', '}')
						if (closeBrace === -1) return null
						lastNonSpace = '}'
						i = closeBrace + 1
						continue
					} else if (!isArrow) {
						break
					}
				}
			}

			lastNonSpace = ch
			i++
		}

		returnType = cleanContent.slice(colonIndex + 1, i).trim()
	}

	while (i < len && /\s/.test(maskedContent[i])) i++
	if (i >= len) return null

	if (isArrow) {
		if (maskedContent[i] !== '=' || maskedContent[i + 1] !== '>') return null
		i += 2
		while (i < len && /\s/.test(maskedContent[i])) i++
		if (i >= len) return null
		if (maskedContent[i] === '{') {
			return { returnType, bodyOpenIndex: i, isConciseArrow: false }
		}
		return { returnType, bodyOpenIndex: i, isConciseArrow: true }
	} else {
		if (maskedContent[i] !== '{') return null
		return { returnType, bodyOpenIndex: i }
	}
}

/**
 * Formats a clean parameter and return type signature.
 */
export function formatSignature(args: string, returnType?: string): string {
	const cleanArgs = args.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()
	const cleanReturn = returnType?.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()
	if (cleanReturn) {
		return `(${cleanArgs}): ${cleanReturn}`
	}
	return `(${cleanArgs})`
}

