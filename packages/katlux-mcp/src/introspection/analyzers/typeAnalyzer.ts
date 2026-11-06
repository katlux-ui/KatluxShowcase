/**
 * Fast zero-dependency scanner for project TypeScript/JavaScript types,
 * interfaces, classes, enums, members, and JSDoc @deprecated annotations.
 *
 * Excludes method implementation bodies (signatures only) to conserve context tokens.
 */

import type { ITypeFact, IProjectMember } from '../types.js'

/**
 * Strips method bodies { ... } and extracts clean signatures.
 */
function extractClassMembers(classBody: string): IProjectMember[] {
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

		members.push({
			name: methodName,
			signature: `(${args}) => ${returnType}`,
			deprecated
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
 * Analyzes source code for interface, class, type, and enum declarations.
 */
export function analyzeTypesAndClasses(
	relPath: string,
	content: string
): { types: ITypeFact[] } {
	const types: ITypeFact[] = []

	// Fast pre-filter
	if (
		!content.includes('interface ') &&
		!content.includes('class ') &&
		!content.includes('type ') &&
		!content.includes('enum ')
	) {
		return { types }
	}

	// 1. Interfaces: (JSDoc?) interface Name<T>? extends Bar? { ... }
	const interfaceRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?(?:export\s+)?interface\s+([a-zA-Z0-9_$]+)(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?\s*\{/g
	let im: RegExpExecArray | null

	while ((im = interfaceRegex.exec(content)) !== null) {
		const jsdoc = im[1] || ''
		const name = im[2]
		const bodyStart = im.index + im[0].length - 1

		let braceCount = 0
		let bodyEnd = -1
		for (let i = bodyStart; i < content.length; i++) {
			if (content[i] === '{') braceCount++
			else if (content[i] === '}') {
				braceCount--
				if (braceCount === 0) {
					bodyEnd = i
					break
				}
			}
		}

		if (bodyEnd === -1) continue

		const body = content.slice(bodyStart + 1, bodyEnd)
		const startOffset = im.index
		const lineStart = content.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + content.slice(startOffset, bodyEnd + 1).split('\n').length - 1
		interfaceRegex.lastIndex = bodyEnd + 1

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

	while ((cm = classRegex.exec(content)) !== null) {
		const jsdoc = cm[1] || ''
		const name = cm[2]
		const bodyStart = cm.index + cm[0].length - 1

		let braceCount = 0
		let bodyEnd = -1
		for (let i = bodyStart; i < content.length; i++) {
			if (content[i] === '{') braceCount++
			else if (content[i] === '}') {
				braceCount--
				if (braceCount === 0) {
					bodyEnd = i
					break
				}
			}
		}

		if (bodyEnd === -1) continue

		const body = content.slice(bodyStart + 1, bodyEnd)
		const startOffset = cm.index
		const lineStart = content.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + content.slice(startOffset, bodyEnd + 1).split('\n').length - 1
		classRegex.lastIndex = bodyEnd + 1

		let deprecated: string | boolean | undefined
		const depMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
		if (depMatch) {
			deprecated = depMatch[1]?.trim() || true
		}

		const members = extractClassMembers(body)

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

	while ((tm = typeRegex.exec(content)) !== null) {
		const jsdoc = tm[1] || ''
		const name = tm[2]
		const definition = tm[3].trim()

		const startOffset = tm.index
		const lineStart = content.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + tm[0].split('\n').length - 1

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

	while ((em = enumRegex.exec(content)) !== null) {
		const jsdoc = em[1] || ''
		const name = em[2]
		const body = em[3]

		const startOffset = em.index
		const lineStart = content.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + em[0].split('\n').length - 1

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

	return { types }
}
