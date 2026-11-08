/**
 * Fast zero-dependency scanner for project TypeScript/JavaScript types,
 * interfaces, classes, enums, members, and JSDoc @deprecated annotations.
 *
 * Excludes method implementation bodies (signatures only) to conserve context tokens.
 */

import type { ITypeFact, IProjectMember } from '../types.js'

/**
 * Finds matching closing brace or parenthesis handling comments and string literals.
 */
function findBalancedClose(
	text: string,
	openIndex: number,
	openChar = '{',
	closeChar = '}'
): number {
	let count = 0
	let inString: string | null = null
	let isEscaped = false
	let inLineComment = false
	let inBlockComment = false

	for (let i = openIndex; i < text.length; i++) {
		const char = text[i]
		const nextChar = text[i + 1]

		if (inLineComment) {
			if (char === '\n') inLineComment = false
			continue
		}
		if (inBlockComment) {
			if (char === '*' && nextChar === '/') {
				inBlockComment = false
				i++
			}
			continue
		}
		if (inString) {
			if (isEscaped) {
				isEscaped = false
			} else if (char === '\\') {
				isEscaped = true
			} else if (char === inString) {
				inString = null
			}
			continue
		}

		if (char === '/' && nextChar === '/') {
			inLineComment = true
			i++
			continue
		}
		if (char === '/' && nextChar === '*') {
			inBlockComment = true
			i++
			continue
		}
		if (char === "'" || char === '"' || char === '`') {
			inString = char
			continue
		}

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

	// 1. Matches class methods: (JSDoc?)(modifiers?) methodName(args): ReturnType {
	const methodRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?(?:(?:public|protected|private|async|static|readonly)\s+)*([a-zA-Z0-9_$]+)\s*\(([^)]*)\)\s*(?::\s*([^{;\n]+))?\s*\{/g
	let mm: RegExpExecArray | null

	const methodRanges: Array<{ start: number; end: number }> = []

	while ((mm = methodRegex.exec(classBody)) !== null) {
		const jsdoc = mm[1] || ''
		const methodName = mm[2]
		const args = mm[3].trim()
		const returnType = mm[4]?.trim() || 'void'

		const braceStart = mm.index + mm[0].length - 1
		let braceCount = 0
		let braceEnd = -1
		for (let i = braceStart; i < classBody.length; i++) {
			if (classBody[i] === '{') braceCount++
			else if (classBody[i] === '}') {
				braceCount--
				if (braceCount === 0) {
					braceEnd = i
					break
				}
			}
		}

		if (braceEnd !== -1) {
			methodRanges.push({ start: mm.index, end: braceEnd })
			methodRegex.lastIndex = braceEnd + 1
		}

		// Skip constructor
		if (methodName === 'constructor') continue

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

		let lineStart: number | undefined
		let lineEnd: number | undefined
		if (fullContent) {
			const methodStartOffset = bodyStartOffset + mm.index
			const methodEndOffset = bodyStartOffset + (braceEnd !== -1 ? braceEnd : mm.index + mm[0].length)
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
	const propRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?(?:(?:public|protected|private|readonly|static)\s+)*([a-zA-Z0-9_$]+)(\??)\s*:\s*([^;\n=]+)/g
	let pm: RegExpExecArray | null

	while ((pm = propRegex.exec(propBody)) !== null) {
		const jsdoc = pm[1] || ''
		const propName = pm[2]
		const optional = pm[3] === '?'
		const propType = pm[4].trim()

		// If this was already matched as a method, skip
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

	const occupiedRanges: Array<{ start: number; end: number }> = []
	const isInsideOccupied = (offset: number) =>
		occupiedRanges.some(r => offset >= r.start && offset <= r.end)

	// 1. Interfaces: (JSDoc?) interface Name<T>? extends Bar? { ... }
	const interfaceRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?(?:export\s+)?interface\s+([a-zA-Z0-9_$]+)(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?\s*\{/g
	let im: RegExpExecArray | null

	while ((im = interfaceRegex.exec(cleanContent)) !== null) {
		if (isInsideOccupied(im.index)) continue

		const jsdoc = im[1] || ''
		const name = im[2]
		const bodyStart = im.index + im[0].length - 1

		let braceCount = 0
		let bodyEnd = -1
		for (let i = bodyStart; i < cleanContent.length; i++) {
			if (cleanContent[i] === '{') braceCount++
			else if (cleanContent[i] === '}') {
				braceCount--
				if (braceCount === 0) {
					bodyEnd = i
					break
				}
			}
		}

		if (bodyEnd === -1) continue

		const body = cleanContent.slice(bodyStart + 1, bodyEnd)
		const startOffset = im.index
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + cleanContent.slice(startOffset, bodyEnd + 1).split('\n').length - 1
		interfaceRegex.lastIndex = bodyEnd + 1
		occupiedRanges.push({ start: startOffset, end: bodyEnd })

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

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
	const classRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?(?:export\s+)?(?:abstract\s+)?class\s+([a-zA-Z0-9_$]+)(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?(?:\s+implements\s+[^{]+)?\s*\{/g
	let cm: RegExpExecArray | null

	while ((cm = classRegex.exec(cleanContent)) !== null) {
		if (isInsideOccupied(cm.index)) continue

		const jsdoc = cm[1] || ''
		const name = cm[2]
		const bodyStart = cm.index + cm[0].length - 1

		let braceCount = 0
		let bodyEnd = -1
		for (let i = bodyStart; i < cleanContent.length; i++) {
			if (cleanContent[i] === '{') braceCount++
			else if (cleanContent[i] === '}') {
				braceCount--
				if (braceCount === 0) {
					bodyEnd = i
					break
				}
			}
		}

		if (bodyEnd === -1) continue

		const body = cleanContent.slice(bodyStart + 1, bodyEnd)
		const startOffset = cm.index
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + cleanContent.slice(startOffset, bodyEnd + 1).split('\n').length - 1
		classRegex.lastIndex = bodyEnd + 1
		occupiedRanges.push({ start: startOffset, end: bodyEnd })

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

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
	const typeRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?(?:export\s+)?type\s+([a-zA-Z0-9_$]+)(?:<[^>]+>)?\s*=\s*([^;\n]+(?:\{[\s\S]*?\}|[^;\n]+));?/g
	let tm: RegExpExecArray | null

	while ((tm = typeRegex.exec(cleanContent)) !== null) {
		if (isInsideOccupied(tm.index)) continue

		const jsdoc = tm[1] || ''
		const name = tm[2]
		const definition = tm[3].trim()

		const startOffset = tm.index
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + tm[0].split('\n').length - 1
		occupiedRanges.push({ start: startOffset, end: startOffset + tm[0].length })

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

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
	const enumRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?(?:export\s+)?(?:const\s+)?enum\s+([a-zA-Z0-9_$]+)\s*\{([\s\S]*?)\}/g
	let em: RegExpExecArray | null

	while ((em = enumRegex.exec(cleanContent)) !== null) {
		if (isInsideOccupied(em.index)) continue

		const jsdoc = em[1] || ''
		const name = em[2]
		const body = em[3]

		const startOffset = em.index
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + em[0].split('\n').length - 1
		occupiedRanges.push({ start: startOffset, end: startOffset + em[0].length })

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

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
	const funcDeclRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?(?:export\s+)?(?:default\s+)?(?:async\s+)?function(?:\s*\*|\s+)?(?:\s+([a-zA-Z0-9_$]+))?\s*(?:<[^>]+>)?\s*\(/g
	let fm: RegExpExecArray | null

	while ((fm = funcDeclRegex.exec(cleanContent)) !== null) {
		if (isInsideOccupied(fm.index)) continue

		const before = cleanContent.slice(0, fm.index).trimEnd()
		if (before.endsWith('=')) continue

		const isExportDefault = /export\s+default\s+/.test(fm[0])
		if (!fm[2] && !isExportDefault) continue

		const jsdoc = fm[1] || ''
		const name = fm[2] || 'default'

		const parenStart = fm.index + fm[0].length - 1
		const parenEnd = findBalancedClose(cleanContent, parenStart, '(', ')')
		if (parenEnd === -1) continue

		const args = cleanContent.slice(parenStart + 1, parenEnd)

		const braceStart = cleanContent.indexOf('{', parenEnd + 1)
		if (braceStart === -1) continue

		const between = cleanContent.slice(parenEnd + 1, braceStart).trim()
		if (between.includes(';')) continue // type overload without body

		let returnType: string | undefined
		if (between.startsWith(':')) {
			returnType = between.slice(1).trim()
		}

		const braceEnd = findBalancedClose(cleanContent, braceStart, '{', '}')
		if (braceEnd === -1) continue

		const startOffset = fm.index
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, braceEnd + 1).split('\n').length

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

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
	const constDeclRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?(?:export\s+)?const\s+([a-zA-Z0-9_$]+)\s*(?::\s*[^=]+)?\s*=\s*(?:async\s+)?/g
	let cdm: RegExpExecArray | null

	while ((cdm = constDeclRegex.exec(cleanContent)) !== null) {
		if (isInsideOccupied(cdm.index)) continue

		const jsdoc = cdm[1] || ''
		const name = cdm[2]
		const afterEqIndex = cdm.index + cdm[0].length
		const rest = cleanContent.slice(afterEqIndex)
		const trimmedRest = rest.trimStart()
		const leadingSpace = rest.length - trimmedRest.length
		const candidateIndex = afterEqIndex + leadingSpace

		let args = ''
		let returnType: string | undefined
		let bodyStartIndex = -1
		let isFuncExpr = false

		if (trimmedRest.startsWith('function')) {
			// const fn = function(args): Ret { ... }
			const parenStart = cleanContent.indexOf('(', candidateIndex)
			if (parenStart === -1) continue
			const parenEnd = findBalancedClose(cleanContent, parenStart, '(', ')')
			if (parenEnd === -1) continue
			args = cleanContent.slice(parenStart + 1, parenEnd)
			const braceStart = cleanContent.indexOf('{', parenEnd + 1)
			if (braceStart === -1) continue
			const between = cleanContent.slice(parenEnd + 1, braceStart).trim()
			if (between.startsWith(':')) {
				returnType = between.slice(1).trim()
			}
			bodyStartIndex = braceStart
			isFuncExpr = true
		} else if (trimmedRest.startsWith('(')) {
			// const fn = (args): Ret => ...
			const parenStart = candidateIndex
			const parenEnd = findBalancedClose(cleanContent, parenStart, '(', ')')
			if (parenEnd === -1) continue
			args = cleanContent.slice(parenStart + 1, parenEnd)
			const postParen = cleanContent.slice(parenEnd + 1)
			const arrowMatch = postParen.match(/^\s*(?::\s*([^=>{\n]+))?\s*=>/)
			if (!arrowMatch) continue
			if (arrowMatch[1]) {
				returnType = arrowMatch[1].trim()
			}
			bodyStartIndex = parenEnd + 1 + arrowMatch[0].length
		} else {
			// Single identifier param: const fn = x => ...
			const singleParamMatch = trimmedRest.match(/^([a-zA-Z0-9_$]+)\s*(?::\s*([^=>{\n]+))?\s*=>/)
			if (!singleParamMatch) continue
			args = singleParamMatch[1]
			if (singleParamMatch[2]) {
				returnType = singleParamMatch[2].trim()
			}
			bodyStartIndex = candidateIndex + singleParamMatch[0].length
		}

		if (bodyStartIndex === -1) continue

		const afterBody = cleanContent.slice(bodyStartIndex)
		const trimmedBody = afterBody.trimStart()
		const bodyOffset = bodyStartIndex + (afterBody.length - trimmedBody.length)

		let braceEnd = -1
		if (trimmedBody.startsWith('{')) {
			braceEnd = findBalancedClose(cleanContent, bodyOffset, '{', '}')
		} else if (!isFuncExpr) {
			// Concise arrow body: find semicolon or newline
			const semi = cleanContent.indexOf(';', bodyOffset)
			const nl = cleanContent.indexOf('\n', bodyOffset)
			if (semi !== -1 && (nl === -1 || semi < nl)) {
				braceEnd = semi
			} else if (nl !== -1) {
				braceEnd = nl
			} else {
				braceEnd = cleanContent.length - 1
			}
		}

		if (braceEnd === -1) continue

		const startOffset = cdm.index
		const lineStart = cleanContent.slice(0, startOffset).split('\n').length
		const lineEnd = cleanContent.slice(0, braceEnd + 1).split('\n').length

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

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
