import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const STEPS_DIR = join(process.cwd(), 'tests/bdd/steps')
const files = readdirSync(STEPS_DIR).filter((f) => f.endsWith('.steps.ts'))

const errors = []

const STEP_PARAM_HELPERS = new Set([
	'length', 'size', 'trim', 'toLowerCase', 'toUpperCase',
	'every', 'some', 'filter', 'map', 'includes',
	'Boolean', 'String', 'Number', 'Array', 'Object', 'Math'
])

function extractBalancedGroup(source, openParenIdx) {
	let depth = 0
	let inSingle = false
	let inDouble = false
	let inTemplate = false
	for (let i = openParenIdx; i < source.length; i++) {
		const ch = source[i]
		const prev = source[i - 1]
		if (prev === '\\') continue
		if (!inDouble && !inTemplate && ch === "'") { inSingle = !inSingle; continue }
		if (!inSingle && !inTemplate && ch === '"') { inDouble = !inDouble; continue }
		if (!inSingle && !inDouble && ch === '`') { inTemplate = !inTemplate; continue }
		if (inSingle || inDouble || inTemplate) continue
		if (ch === '(') depth++
		else if (ch === ')') {
			depth--
			if (depth === 0) return { content: source.slice(openParenIdx + 1, i), endIdx: i }
		}
	}
	return null
}

function stripStringLiterals(expr) {
	return expr
		.replace(/'(?:\\.|[^'\\])*'/g, '')
		.replace(/"(?:\\.|[^"\\])*"/g, '')
		.replace(/`(?:\\.|[^`\\])*`/g, '')
}

function isSelfComparingSubject(subject, expected, paramSet) {
	const trimmed = subject.trim()
	if (!trimmed) return false
	if (/^(true|false|null|undefined|\d+(?:\.\d+)?)$/.test(trimmed)) return true
	const withoutStrings = stripStringLiterals(trimmed)
	if (withoutStrings.trim() === '') return true
	if (/\bawait\b/.test(withoutStrings)) return false
	const idents = withoutStrings.match(/\b[A-Za-z_$][A-Za-z0-9_$]*\b/g) || []
	if (idents.length === 0) {
		// Array/object literal subject (e.g. expect(['a', 'b']).toContain(actual)) is valid if expected uses a runtime variable
		const expWithoutStrings = stripStringLiterals(expected || '')
		const expIdents = expWithoutStrings.match(/\b[A-Za-z_$][A-Za-z0-9_$]*\b/g) || []
		return expIdents.length === 0 || expIdents.every((id) => paramSet.has(id) || STEP_PARAM_HELPERS.has(id))
	}
	return paramSet.size > 0 && idents.every((id) => paramSet.has(id) || STEP_PARAM_HELPERS.has(id))
}

for (const file of files) {
	const filePath = join(STEPS_DIR, file)
	const content = readFileSync(filePath, 'utf8')
	const lines = content.split('\n')

	// 1. Check for isVisible().catch, ', body' fallback, inline mock classes, or trivial matchers
	lines.forEach((line, idx) => {
		if (/isVisible\(\)\.catch\s*\(/.test(line)) {
			errors.push(`${file}:${idx + 1}: Forbidden 'isVisible().catch(' guard`)
		}
		if (/,\s*body['"`]/.test(line)) {
			errors.push(`${file}:${idx + 1}: Forbidden ', body' fallback selector`)
		}
		if (/^\s*(?:export\s+)?class\s+[A-Z]\w*/.test(line)) {
			errors.push(`${file}:${idx + 1}: Forbidden inline mock class definition inside BDD step file`)
		}
		if (/\.toBeGreaterThanOrEqual\(\s*0\s*\)/.test(line) || /\.toBeGreaterThan\(\s*-1\s*\)/.test(line)) {
			errors.push(`${file}:${idx + 1}: Trivial non-negative assertion (.toBeGreaterThanOrEqual(0))`)
		}
		if (/toHaveAttribute\([^)]*\/\^\(true\|false\)\$\//.test(line)) {
			errors.push(`${file}:${idx + 1}: Tautological /^(true|false)$/ attribute assertion`)
		}
	})

	// 2. Parse step definitions for comment-only bodies, unused parameters, missing Then expects, and self-comparisons
	const stepRegex = /^(Given|When|Then)\(\s*(['"`])[\s\S]*?\2\s*,\s*async\s*\(\s*\{[^}]*\}\s*(?:,\s*([^)]+))?\)\s*=>\s*\{/gm
	let match
	while ((match = stepRegex.exec(content)) !== null) {
		const stepType = match[1]
		const startIdx = match.index + match[0].length
		const paramsRaw = match[3] || ''
		const lineNum = content.slice(0, match.index).split('\n').length

		// Find matching closing brace for the step body
		let depth = 1
		let i = startIdx
		while (i < content.length && depth > 0) {
			if (content[i] === '{') depth++
			else if (content[i] === '}') depth--
			i++
		}
		const body = content.slice(startIdx, i - 1)

		// Strip comments and whitespace to check for comment-only bodies
		const stripped = body
			.replace(/\/\/.*$/gm, '')
			.replace(/\/\*[\s\S]*?\*\//g, '')
			.trim()
		if (stripped.length === 0) {
			errors.push(`${file}:${lineNum}: Empty or comment-only step body`)
		}

		// Require expect() assertion in every Then step
		if (stepType === 'Then' && !/\bexpect\s*(?:\(|\.)/.test(stripped)) {
			errors.push(`${file}:${lineNum}: 'Then' step is missing an expect() assertion`)
		}

		const paramNames = paramsRaw.trim()
			? paramsRaw
				.split(',')
				.map((p) => p.trim().split(':')[0].trim())
				.filter(Boolean)
			: []

		// Check declared parameters are used in the body
		for (const param of paramNames) {
			const paramRegex = new RegExp(`\\b${param}\\b`)
			if (!paramRegex.test(stripped)) {
				errors.push(`${file}:${lineNum}: Unused step parameter '${param}'`)
			}
		}

		// Check for self-comparing or parameter-only expect() calls
		const paramSet = new Set(paramNames)
		const expectRegex = /\bexpect\s*\(/g
		let expMatch
		while ((expMatch = expectRegex.exec(stripped)) !== null) {
			const openIdx = expMatch.index + expMatch[0].length - 1
			const subjGroup = extractBalancedGroup(stripped, openIdx)
			if (!subjGroup) continue
			const subject = subjGroup.content.trim()
			const afterSubject = stripped.slice(subjGroup.endIdx + 1)
			const matcherMatch = afterSubject.match(/^\s*(?:\.\s*not)?\s*\.\s*([A-Za-z0-9_]+)\s*\(/)
			let expected = ''
			if (matcherMatch) {
				const matcherOpenIdx = subjGroup.endIdx + 1 + matcherMatch[0].length - 1
				const expectedGroup = extractBalancedGroup(stripped, matcherOpenIdx)
				if (expectedGroup) {
					expected = expectedGroup.content.trim()
					if (
						['toBe', 'toEqual', 'toStrictEqual'].includes(matcherMatch[1]) &&
						subject === expected
					) {
						errors.push(`${file}:${lineNum}: Self-comparing assertion 'expect(${subject}).${matcherMatch[1]}(${expected})'`)
					}
				}
			}
			if (isSelfComparingSubject(subject, expected, paramSet)) {
				errors.push(`${file}:${lineNum}: Parameter-only or constant assertion 'expect(${subject})'`)
			}
		}
	}
}

if (errors.length > 0) {
	console.error('BDD step audit failed:\n' + errors.map((e) => `  - ${e}`).join('\n'))
	process.exit(1)
}

console.log(`BDD step audit passed (${files.length} files checked).`)

