import type { IProjectMember } from '../../types.js'
import {
	extractLeadingJsDoc,
	findBalancedClose,
	findFunctionReturnAndBody,
	maskCommentsAndLiterals
} from './masking.js'

/**
 * Strips method bodies { ... } and extracts clean signatures with line numbers.
 */
export function extractClassMembers(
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
export function extractInterfaceMembers(body: string): IProjectMember[] {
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
export function extractEnumMembers(body: string): IProjectMember[] {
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

