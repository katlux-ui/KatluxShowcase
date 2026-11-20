import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const STEPS_DIR = join(process.cwd(), 'tests/bdd/steps')
const files = readdirSync(STEPS_DIR).filter((f) => f.endsWith('.steps.ts'))

const errors = []

for (const file of files) {
	const filePath = join(STEPS_DIR, file)
	const content = readFileSync(filePath, 'utf8')
	const lines = content.split('\n')

	// 1. Check for isVisible().catch or similar swallowed assertion guards
	lines.forEach((line, idx) => {
		if (/isVisible\(\)\.catch\s*\(/.test(line)) {
			errors.push(`${file}:${idx + 1}: Forbidden 'isVisible().catch(' guard`)
		}
		if (/,\s*body['"`]/.test(line)) {
			errors.push(`${file}:${idx + 1}: Forbidden ', body' fallback selector`)
		}
	})

	// 2. Parse step definitions for comment-only bodies and unused parameters
	const stepRegex = /^(Given|When|Then)\(\s*(['"`])[\s\S]*?\2\s*,\s*async\s*\(\s*\{[^}]*\}\s*(?:,\s*([^)]+))?\)\s*=>\s*\{/gm
	let match
	while ((match = stepRegex.exec(content)) !== null) {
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

		// Check declared parameters are used in the body
		if (paramsRaw.trim()) {
			const paramNames = paramsRaw
				.split(',')
				.map((p) => p.trim().split(':')[0].trim())
				.filter(Boolean)
			for (const param of paramNames) {
				const paramRegex = new RegExp(`\\b${param}\\b`)
				if (!paramRegex.test(stripped)) {
					errors.push(`${file}:${lineNum}: Unused step parameter '${param}'`)
				}
			}
		}
	}
}

if (errors.length > 0) {
	console.error('BDD step audit failed:\n' + errors.map((e) => `  - ${e}`).join('\n'))
	process.exit(1)
}

console.log(`BDD step audit passed (${files.length} files checked).`)

