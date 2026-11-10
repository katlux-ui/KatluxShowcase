/**
 * Fast zero-dependency scanner for project TypeScript/JavaScript types,
 * interfaces, classes, enums, members, and JSDoc @deprecated annotations.
 *
 * Excludes method implementation bodies (signatures only) to conserve context tokens.
 */

import type { ITypeFact, IProjectMember } from '../types.js'

const REGEX_PRECEDERS = new Set([
	'(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '^', '~', '+', '-', '*', '%', '<', '>'
])

/**
 * Replaces comments, string literals, template literals, and RegExp literals
 * with spaces (preserving newlines and exact character indices) so structural
 * regexes and brace/paren balancers never match tokens inside comments or strings.
 */
function maskCommentsAndLiterals(text: string): string {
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
function extractLeadingJsDoc(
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
function findBalancedClose(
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
function findFunctionReturnAndBody(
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
function formatSignature(args: string, returnType?: string): string {
	const cleanArgs = args.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()
	const cleanReturn = returnType?.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()
	if (cleanReturn) {
		return `(${cleanArgs}): ${cleanReturn}`
	}
	return `(${cleanArgs})`
}

/**
 * Strips method bodies { ... } and extracts clean signatures with line numbers.
 */
function extractClassMembers(
	classBody: string,
	fullContent?: string,
	bodyStartOffset: number = 0
): IProjectMember[] {
	const members: IProjectMember[] = []
	const maskedBody = maskCommentsAndLiterals(classBody)

	// 1. Matches class methods: (modifiers?) methodName(args): ReturnType {
	const methodRegex = /(?:(?:public|protected|private|async|static|readonly)\s+)*([a-zA-Z0-9_$]+)\s*\(/g
	let mm: RegExpExecArray | null

	const methodRanges: Array<{ start: number; end: number }> = []

	while ((mm = methodRegex.exec(maskedBody)) !== null) {
		const methodName = mm[1]
		if (
			methodName === 'if' ||
			methodName === 'for' ||
			methodName === 'while' ||
			methodName === 'switch' ||
			methodName === 'catch' ||
			methodName === 'function'
		) {
			continue
		}

		const parenStart = mm.index + mm[0].length - 1
		const parenEnd = findBalancedClose(maskedBody, parenStart, '(', ')')
		if (parenEnd === -1) continue

		const sigAndBody = findFunctionReturnAndBody(maskedBody, classBody, parenEnd, false)
		if (!sigAndBody) continue

		const braceStart = sigAndBody.bodyOpenIndex
		const braceEnd = findBalancedClose(maskedBody, braceStart, '{', '}')

		if (braceEnd !== -1) {
			methodRanges.push({ start: mm.index, end: braceEnd })
			methodRegex.lastIndex = braceEnd + 1
		}

		if (methodName === 'constructor') continue

		const args = classBody.slice(parenStart + 1, parenEnd).trim()
		const returnType = sigAndBody.returnType || 'void'
		const { deprecated } = extractLeadingJsDoc(classBody, mm.index)

		let lineStart: number | undefined
		let lineEnd: number | undefined
		if (fullContent) {
			const methodStartOffset = bodyStartOffset + mm.index
			const methodEndOffset = bodyStartOffset + (braceEnd !== -1 ? braceEnd : braceStart)
			lineStart = fullContent.slice(0, methodStartOffset).split('\n').length
			lineEnd = fullContent.slice(0, methodEndOffset + 1).split('\n').length
		}

		members.push({
			name: methodName,
			signature: `(${args}) => ${returnType}`,
			deprecated,
			lineStart,
			lineEnd
		})
	}

	// 2. Strip method bodies before parsing class properties
	let propBody = ''
	let lastIndex = 0
	for (const range of methodRanges) {
		propBody += classBody.slice(lastIndex, range.start) + '\n'
		lastIndex = range.end + 1
	}
	propBody += classBody.slice(lastIndex)

	// 3. Matches class properties: (JSDoc?)(modifiers?) propName?: Type;
	const propRegex = /(?:(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)\s*)?(?:(?:public|protected|private|readonly|static)\s+)*([a-zA-Z0-9_$]+)(\??)\s*:\s*([^;\n=]+)/g
	let pm: RegExpExecArray | null

	while ((pm = propRegex.exec(propBody)) !== null) {
		const jsdoc = pm[1] || ''
		const propName = pm[2]
		const optional = pm[3] === '?'
		const propType = pm[4].trim()

		if (members.some(m => m.name === propName)) continue

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

		members.push({
			name: propName,
			type: propType,
			optional,
			deprecated
		})
	}

	return members
}

/**
 * Extracts members from an interface or type literal body.
 */
function extractInterfaceMembers(body: string): IProjectMember[] {
	const members: IProjectMember[] = []

	// Matches methods: (JSDoc?) methodName(args): ReturnType;
	const methodRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?([a-zA-Z0-9_$]+)\s*\(([^)]*)\)\s*:\s*([^;\n]+)/g
	let mm: RegExpExecArray | null

	while ((mm = methodRegex.exec(body)) !== null) {
		const jsdoc = mm[1] || ''
		const methodName = mm[2]
		const args = mm[3].trim()
		const returnType = mm[4]?.trim() || 'void'

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

		members.push({
			name: methodName,
			signature: `(${args}) => ${returnType}`,
			deprecated
		})
	}

	// Matches properties: (JSDoc?) propName?: Type;
	const propRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?([a-zA-Z0-9_$]+)(\??)\s*:\s*([^;\n]+)/g
	let pm: RegExpExecArray | null

	while ((pm = propRegex.exec(body)) !== null) {
		const jsdoc = pm[1] || ''
		const propName = pm[2]
		const optional = pm[3] === '?'
		const propType = pm[4].trim()

		if (members.some(m => m.name === propName)) continue

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

		members.push({
			name: propName,
			type: propType,
			optional,
			deprecated
		})
	}

	return members
}

/**
 * Extracts members from an enum body.
 */
function extractEnumMembers(body: string): IProjectMember[] {
	const members: IProjectMember[] = []
	const enumMemberRegex = /([a-zA-Z0-9_$]+)(?:\s*=\s*[^,\n]+)?/g
	let em: RegExpExecArray | null

	while ((em = enumMemberRegex.exec(body)) !== null) {
		const name = em[1]
		if (name) {
			members.push({ name })
		}
	}

	return members
}

/**
 * Analyzes source code for interface, class, type, enum, and function declarations.
 */
export function analyzeTypesAndClasses(
	relPath: string,
	content: string
): { types: ITypeFact[] } {
	const types: ITypeFact[] = []

	// For .vue SFCs, blank out <template> and <style> blocks (preserving newlines)
	// so example code inside templates or styles is never extracted as real types or functions.
	const cleanContent = relPath.endsWith('.vue')
		? content
				.replace(/<template[\s\S]*?<\/template>/g, m => m.replace(/[^\n]/g, ' '))
				.replace(/<style[\s\S]*?<\/style>/g, m => m.replace(/[^\n]/g, ' '))
		: content

	// Fast pre-filter
	if (
		!cleanContent.includes('interface ') &&
		!cleanContent.includes('class ') &&
		!cleanContent.includes('type ') &&
		!cleanContent.includes('enum ') &&
		!cleanContent.includes('function') &&
		!cleanContent.includes('=>')
	) {
		return { types }
	}

	const maskedContent = maskCommentsAndLiterals(cleanContent)

	const occupiedRanges: Array<{ start: number; end: number }> = []
	const isInsideOccupied = (offset: number) =>
		occupiedRanges.some(r => offset >= r.start && offset <= r.end)

	// 1. Interfaces: (JSDoc?) interface Name<T>? extends Bar? { ... }
	const interfaceRegex = /(?:export\s+)?interface\s+([a-zA-Z0-9_$]+)(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?\s*\{/g
	let im: RegExpExecArray | null

	while ((im = interfaceRegex.exec(maskedContent)) !== null) {
		if (isInsideOccupied(im.index)) continue

		const name = im[1]
		const bodyStart = im.index + im[0].length - 1
		const bodyEnd = findBalancedClose(maskedContent, bodyStart, '{', '}')
		if (bodyEnd === -1) continue

		const body = cleanContent.slice(bodyStart + 1, bodyEnd)
		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, im.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + cleanContent.slice(startOffset, bodyEnd + 1).split('\n').length - 1
		interfaceRegex.lastIndex = bodyEnd + 1
		occupiedRanges.push({ start: startOffset, end: bodyEnd })

		const members = extractInterfaceMembers(body)

		types.push({
			name,
			kind: 'interface',
			lineStart,
			lineEnd,
			deprecated,
			members
		})
	}

	// 2. Classes: (JSDoc?) class Name<T>? extends Bar? implements Baz? { ... }
	const classRegex = /(?:export\s+)?(?:abstract\s+)?class\s+([a-zA-Z0-9_$]+)(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?(?:\s+implements\s+[^{]+)?\s*\{/g
	let cm: RegExpExecArray | null

	while ((cm = classRegex.exec(maskedContent)) !== null) {
		if (isInsideOccupied(cm.index)) continue

		const name = cm[1]
		const bodyStart = cm.index + cm[0].length - 1
		const bodyEnd = findBalancedClose(maskedContent, bodyStart, '{', '}')
		if (bodyEnd === -1) continue

		const body = cleanContent.slice(bodyStart + 1, bodyEnd)
		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, cm.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + cleanContent.slice(startOffset, bodyEnd + 1).split('\n').length - 1
		classRegex.lastIndex = bodyEnd + 1
		occupiedRanges.push({ start: startOffset, end: bodyEnd })

		const members = extractClassMembers(body, cleanContent, bodyStart + 1)

		types.push({
			name,
			kind: 'class',
			lineStart,
			lineEnd,
			deprecated,
			members
		})
	}

	// 3. Types: (JSDoc?) type Name<T>? = ...
	const typeRegex = /(?:export\s+)?type\s+([a-zA-Z0-9_$]+)(?:<[^>]+>)?\s*=\s*([^;\n]+(?:\{[\s\S]*?\}|[^;\n]+));?/g
	let tm: RegExpExecArray | null

	while ((tm = typeRegex.exec(maskedContent)) !== null) {
		if (isInsideOccupied(tm.index)) continue

		const name = tm[1]
		const eqIdx = tm[0].indexOf('=')
		const definition = cleanContent
			.slice(tm.index + eqIdx + 1, tm.index + tm[0].length)
			.replace(/;$/, '')
			.trim()

		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, tm.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, tm.index + tm[0].length).split('\n').length
		occupiedRanges.push({ start: startOffset, end: tm.index + tm[0].length })

		let members: IProjectMember[] | undefined
		if (definition.startsWith('{') && definition.endsWith('}')) {
			members = extractInterfaceMembers(definition.slice(1, -1))
		}

		types.push({
			name,
			kind: 'type',
			lineStart,
			lineEnd,
			deprecated,
			members: members && members.length > 0 ? members : undefined
		})
	}

	// 4. Enums: (JSDoc?) enum Name { ... }
	const enumRegex = /(?:export\s+)?(?:const\s+)?enum\s+([a-zA-Z0-9_$]+)\s*\{([\s\S]*?)\}/g
	let em: RegExpExecArray | null

	while ((em = enumRegex.exec(maskedContent)) !== null) {
		if (isInsideOccupied(em.index)) continue

		const name = em[1]
		const body = em[2]

		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, em.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, em.index + em[0].length).split('\n').length
		occupiedRanges.push({ start: startOffset, end: em.index + em[0].length })

		const members = extractEnumMembers(body)

		types.push({
			name,
			kind: 'enum',
			lineStart,
			lineEnd,
			deprecated,
			members
		})
	}

	// 5. Functions: (JSDoc?) (export)? (default)? (async)? function Name?(args): ReturnType? { ... }
	const funcDeclRegex = /(?:export\s+)?(?:default\s+)?(?:async\s+)?function(?:\s*\*|\s+)?(?:\s+([a-zA-Z0-9_$]+))?\s*(?:<[^>]+>)?\s*\(/g
	let fm: RegExpExecArray | null

	while ((fm = funcDeclRegex.exec(maskedContent)) !== null) {
		if (isInsideOccupied(fm.index)) continue

		const before = maskedContent.slice(0, fm.index).trimEnd()
		if (before.endsWith('=')) continue

		const isExportDefault = /export\s+default\s+/.test(fm[0])
		if (!fm[1] && !isExportDefault) continue

		const name = fm[1] || 'default'

		const parenStart = fm.index + fm[0].length - 1
		const parenEnd = findBalancedClose(maskedContent, parenStart, '(', ')')
		if (parenEnd === -1) continue

		const args = cleanContent.slice(parenStart + 1, parenEnd)
		const sigAndBody = findFunctionReturnAndBody(maskedContent, cleanContent, parenEnd, false)
		if (!sigAndBody) continue

		const returnType = sigAndBody.returnType
		const braceStart = sigAndBody.bodyOpenIndex
		const braceEnd = findBalancedClose(maskedContent, braceStart, '{', '}')
		if (braceEnd === -1) continue

		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, fm.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, braceEnd + 1).split('\n').length

		occupiedRanges.push({ start: startOffset, end: braceEnd })
		funcDeclRegex.lastIndex = braceEnd + 1

		types.push({
			name,
			kind: 'function',
			signature: formatSignature(args, returnType),
			lineStart,
			lineEnd,
			deprecated
		})
	}

	// 6. Const functions: (JSDoc?) (export)? const Name = (async)? (args) => { ... }
	const constDeclRegex = /(?:export\s+)?const\s+([a-zA-Z0-9_$]+)\s*(?::\s*[^=]+)?\s*=\s*(?:async\s+)?/g
	let cdm: RegExpExecArray | null

	while ((cdm = constDeclRegex.exec(maskedContent)) !== null) {
		if (isInsideOccupied(cdm.index)) continue

		const name = cdm[1]
		const afterEqIndex = cdm.index + cdm[0].length
		const rest = maskedContent.slice(afterEqIndex)
		const trimmedRest = rest.trimStart()
		const leadingSpace = rest.length - trimmedRest.length
		const candidateIndex = afterEqIndex + leadingSpace

		let args = ''
		let returnType: string | undefined
		let bodyStartIndex = -1
		let isConciseArrow = false

		if (trimmedRest.startsWith('function')) {
			// const fn = function(args): Ret { ... }
			const parenStart = maskedContent.indexOf('(', candidateIndex)
			if (parenStart === -1) continue
			const parenEnd = findBalancedClose(maskedContent, parenStart, '(', ')')
			if (parenEnd === -1) continue
			args = cleanContent.slice(parenStart + 1, parenEnd)
			const sigAndBody = findFunctionReturnAndBody(maskedContent, cleanContent, parenEnd, false)
			if (!sigAndBody) continue
			returnType = sigAndBody.returnType
			bodyStartIndex = sigAndBody.bodyOpenIndex
		} else if (trimmedRest.startsWith('(')) {
			// const fn = (args): Ret => ...
			const parenStart = candidateIndex
			const parenEnd = findBalancedClose(maskedContent, parenStart, '(', ')')
			if (parenEnd === -1) continue
			args = cleanContent.slice(parenStart + 1, parenEnd)
			const sigAndBody = findFunctionReturnAndBody(maskedContent, cleanContent, parenEnd, true)
			if (!sigAndBody) continue
			returnType = sigAndBody.returnType
			bodyStartIndex = sigAndBody.bodyOpenIndex
			isConciseArrow = Boolean(sigAndBody.isConciseArrow)
		} else {
			// Single identifier param: const fn = x => ...
			const singleParamMatch = trimmedRest.match(/^([a-zA-Z0-9_$]+)\s*(?::\s*([^=>{\n]+))?\s*=>/)
			if (!singleParamMatch) continue
			args = singleParamMatch[1]
			if (singleParamMatch[2]) {
				returnType = singleParamMatch[2].trim()
			}
			const afterArrow = candidateIndex + singleParamMatch[0].length
			let idx = afterArrow
			while (idx < maskedContent.length && /\s/.test(maskedContent[idx])) idx++
			if (idx >= maskedContent.length) continue
			bodyStartIndex = idx
			isConciseArrow = maskedContent[idx] !== '{'
		}

		if (bodyStartIndex === -1) continue

		let braceEnd = -1
		if (!isConciseArrow) {
			braceEnd = findBalancedClose(maskedContent, bodyStartIndex, '{', '}')
		} else {
			// Concise arrow body: find semicolon or newline
			const semi = maskedContent.indexOf(';', bodyStartIndex)
			const nl = maskedContent.indexOf('\n', bodyStartIndex)
			if (semi !== -1 && (nl === -1 || semi < nl)) {
				braceEnd = semi
			} else if (nl !== -1) {
				braceEnd = nl
			} else {
				braceEnd = maskedContent.length - 1
			}
		}

		if (braceEnd === -1) continue

		const { deprecated, startOffset } = extractLeadingJsDoc(cleanContent, cdm.index)
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, braceEnd + 1).split('\n').length

		occupiedRanges.push({ start: startOffset, end: braceEnd })
		constDeclRegex.lastIndex = braceEnd + 1

		types.push({
			name,
			kind: 'function',
			signature: formatSignature(args, returnType),
			lineStart,
			lineEnd,
			deprecated
		})
	}

	// Natural document order
	types.sort((a, b) => (a.lineStart ?? 0) - (b.lineStart ?? 0))

	return { types }
}
