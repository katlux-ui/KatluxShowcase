/**
 * Lazy external TypeScript declaration (.d.ts) resolver and parser.
 * Never walks node_modules; targets package.json types entry directly.
 */

import { resolve, relative, dirname } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { safeReadFile, isDescendantOf } from '../../utils/pathConfinement.js'
import type { IExternalTypeDeclaration, IExternalField, IExternalMethod } from '../types.js'

/**
 * Escapes special regular expression metacharacters in a literal string.
 */
export function escapeRegExp(str: string): string {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Lazily resolves external TypeScript declaration files (.d.ts) for a specific symbol.
 * Never walks node_modules; directly targets package.json types field (or .prisma/client/index.d.ts).
 */
export function resolveExternalTypeDeclaration(
	root: string,
	packageName: string,
	symbolName: string
): IExternalTypeDeclaration | null {
	let pkgDir: string | null = null

	// Handle @prisma/client special case
	if (packageName === '@prisma/client') {
		const prismaCandidate = resolve(root, 'node_modules/.prisma/client/index.d.ts')
		if (existsSync(prismaCandidate)) {
			const content = safeReadFile(root, relative(root, prismaCandidate), { maxSize: 1024 * 1024 })
			if (content) {
				return parseTypeDeclarationFromDts(packageName, symbolName, relative(root, prismaCandidate), content)
			}
		}
	}

	// 1. Locate package folder in node_modules
	let checkDir = root
	while (true) {
		const candidate = resolve(checkDir, 'node_modules', packageName)
		if (existsSync(candidate)) {
			pkgDir = candidate
			break
		}
		const parent = dirname(checkDir)
		if (parent === checkDir || !isDescendantOf(root, parent)) {
			break
		}
		checkDir = parent
	}

	if (!pkgDir) {
		return null
	}

	const pkgJsonPath = resolve(pkgDir, 'package.json')
	if (!existsSync(pkgJsonPath)) {
		return null
	}

	let typesPath: string | null = null
	try {
		const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
		const typesField = pkg.types || pkg.typings || pkg.exports?.['.']?.types
		if (typesField) {
			typesPath = resolve(pkgDir, typesField)
		} else {
			const indexDts = resolve(pkgDir, 'index.d.ts')
			if (existsSync(indexDts)) {
				typesPath = indexDts
			}
		}
	} catch {
		return null
	}

	if (!typesPath || !existsSync(typesPath)) {
		return null
	}

	const relDts = relative(root, typesPath)
	let content: string | null = null
	try {
		// Read via safeReadFile with 1 MB limit
		content = safeReadFile(root, relDts, { maxSize: 1024 * 1024 })
	} catch {
		return null
	}

	if (!content) {
		return null
	}

	return parseTypeDeclarationFromDts(packageName, symbolName, relDts, content)
}

/**
 * Parses an external .d.ts content to extract declaration metadata for symbolName,
 * including JSDoc @deprecated tags on the symbol or individual fields/methods.
 */
export function parseTypeDeclarationFromDts(
	packageName: string,
	symbolName: string,
	filePath: string,
	dtsContent: string
): IExternalTypeDeclaration | null {
	const escapedSymbol = escapeRegExp(symbolName)
	// Pattern to match interface, type, class, or enum
	const symbolPattern = new RegExp(
		`((?:\\/\\*\\*[\\s\\S]*?\\*\\/\\s*)?)(?:export\\s+)?(interface|type|class|enum)\\s+${escapedSymbol}(?![a-zA-Z0-9_$])([^{;]*)(?:\\{([\\s\\S]*?)\\})?`,
		'm'
	)
	const match = symbolPattern.exec(dtsContent)
	if (!match) {
		return null
	}

	const jsdoc = match[1] || ''
	const kind = match[2] as 'interface' | 'type' | 'class' | 'enum'
	const body = match[4] || ''

	// Check @deprecated tag on symbol
	let symbolDeprecated: string | boolean | undefined
	const deprecationMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
	if (deprecationMatch) {
		symbolDeprecated = deprecationMatch[1]?.trim() || true
	}

	const fields: IExternalField[] = []
	const methods: IExternalMethod[] = []

	if (body) {
		// Parse members: (JSDoc?)(name)(?:)(type)
		const memberRegex = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?([a-zA-Z0-9_$]+)(\??)\s*(?::\s*([^;,\n]+)|\(([^)]*)\)\s*:\s*([^;,\n]+))/g
		let m: RegExpExecArray | null
		while ((m = memberRegex.exec(body)) !== null) {
			const memberJsDoc = m[1] || ''
			const name = m[2]
			const optional = m[3] === '?'
			const fieldType = m[4]?.trim()
			const methodArgs = m[5]
			const methodReturn = m[6]?.trim()

			let memberDeprecated: string | boolean | undefined
			const mDepMatch = memberJsDoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
			if (mDepMatch) {
				memberDeprecated = mDepMatch[1]?.trim() || true
			}

			if (fieldType) {
				fields.push({
					name,
					type: fieldType,
					deprecated: memberDeprecated,
					optional
				})
			} else if (methodReturn) {
				methods.push({
					name,
					signature: `(${methodArgs || ''}) => ${methodReturn}`,
					deprecated: memberDeprecated
				})
			}
		}
	}

	return {
		packageName,
		symbolName,
		filePath,
		kind,
		deprecated: symbolDeprecated,
		fields,
		methods: methods.length > 0 ? methods : undefined,
		rawSnippet: match[0].slice(0, 500)
	}
}

