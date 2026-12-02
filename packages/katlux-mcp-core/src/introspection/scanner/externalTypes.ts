/**
 * Lazy external TypeScript declaration (.d.ts) resolver and parser.
 */

import { resolve, relative, dirname } from 'node:path'
import { safeReadFile, isDescendantOf } from '../../utils/pathConfinement.js'
import { WorkspaceFS } from '../../utils/workspaceFs.js'
import type { IExternalTypeDeclaration, IExternalField, IExternalMethod } from '../types.js'

function existsConfined(wfs: WorkspaceFS, targetPath: string): boolean {
	try {
		return wfs.exists(targetPath)
	} catch {
		return false
	}
}

export function escapeRegExp(str: string): string {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Returns true if an import specifier or package-relative path is a UNC path,
 * device path, absolute path, drive-letter path, null-byte path, or contains
 * traversal segments (`..`).
 */
function isUnsafeSpecifierOrPath(value: string): boolean {
	if (!value || value.includes('\0')) return true
	// Block UNC paths (//..., \\..., /\..., \/...) and device paths (\\?\, \\.\, //?/, //./)
	if (/^[/\\]{2}/.test(value)) return true
	// Block absolute paths (/..., \...) and Windows drive-letter paths (C:\..., C:/...)
	if (/^[/\\]/.test(value) || /^[a-zA-Z]:/.test(value)) return true
	// Block path traversal segments
	const segments = value.split(/[/\\]/)
	if (segments.some((seg) => seg === '..')) return true
	return false
}

export function resolveExternalTypeDeclaration(
	root: string,
	packageName: string,
	symbolName: string
): IExternalTypeDeclaration | null {
	if (isUnsafeSpecifierOrPath(packageName)) {
		return null
	}

	let wfs: WorkspaceFS
	try {
		wfs = new WorkspaceFS(root, { trustedRoot: true })
	} catch {
		return null
	}

	let pkgDir: string | null = null

	if (packageName === '@prisma/client') {
		const prismaCandidate = resolve(root, 'node_modules/.prisma/client/index.d.ts')
		if (isDescendantOf(root, prismaCandidate) && existsConfined(wfs, prismaCandidate)) {
			const content = safeReadFile(root, relative(root, prismaCandidate), { maxSize: 1024 * 1024 })
			if (content) {
				return parseTypeDeclarationFromDts(packageName, symbolName, relative(root, prismaCandidate), content)
			}
		}
	}

	let checkDir = root
	while (true) {
		const candidate = resolve(checkDir, 'node_modules', packageName)
		if (isDescendantOf(root, candidate) && existsConfined(wfs, candidate)) {
			pkgDir = candidate
			break
		}
		const parent = dirname(checkDir)
		if (parent === checkDir || !isDescendantOf(root, parent)) {
			break
		}
		checkDir = parent
	}

	if (!pkgDir) return null

	const pkgJsonPath = resolve(pkgDir, 'package.json')
	if (!isDescendantOf(root, pkgJsonPath) || !existsConfined(wfs, pkgJsonPath)) return null

	let typesPath: string | null = null
	try {
		const pkg = JSON.parse(wfs.readFile(pkgJsonPath, 'utf-8'))
		const typesField = pkg.types || pkg.typings || pkg.exports?.['.']?.types
		if (typeof typesField === 'string' && typesField.length > 0) {
			if (isUnsafeSpecifierOrPath(typesField)) return null
			typesPath = resolve(pkgDir, typesField)
		} else {
			const indexDts = resolve(pkgDir, 'index.d.ts')
			if (isDescendantOf(root, indexDts) && existsConfined(wfs, indexDts)) typesPath = indexDts
		}
	} catch {
		return null
	}

	if (!typesPath || !isDescendantOf(root, typesPath) || !existsConfined(wfs, typesPath)) return null

	const relDts = relative(root, typesPath)
	let content: string | null = null
	try {
		content = safeReadFile(root, relDts, { maxSize: 1024 * 1024 })
	} catch {
		return null
	}

	if (!content) return null
	return parseTypeDeclarationFromDts(packageName, symbolName, relDts, content)
}

export function parseTypeDeclarationFromDts(
	packageName: string,
	symbolName: string,
	filePath: string,
	dtsContent: string
): IExternalTypeDeclaration | null {
	if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(symbolName)) return null
	const escapedSymbol = escapeRegExp(symbolName)
	const symbolPattern = new RegExp(
		`(?:export\\s+)?(interface|type|class|enum)\\s+${escapedSymbol}(?![a-zA-Z0-9_$])([^{;]*)(?:\\{([\\s\\S]*?)\\})?`,
		'm'
	)
	const match = symbolPattern.exec(dtsContent)
	if (!match) return null

	let jsdoc = ''
	const before = dtsContent.slice(0, match.index).trimEnd()
	if (before.endsWith('*/')) {
		const jsdocStart = before.lastIndexOf('/**')
		if (jsdocStart !== -1 && before.indexOf('*/', jsdocStart + 3) === before.length - 2) {
			jsdoc = before.slice(jsdocStart)
		}
	}
	const kind = match[1] as 'interface' | 'type' | 'class' | 'enum'
	const body = match[3] || ''

	let symbolDeprecated: string | boolean | undefined
	const deprecationMatch = jsdoc.match(/@deprecated(?:\s+([^\r\n*]+))?/)
	if (deprecationMatch) {
		symbolDeprecated = deprecationMatch[1]?.trim() || true
	}

	const fields: IExternalField[] = []
	const methods: IExternalMethod[] = []

	if (body) {
		const memberRegex = /(?:(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)\s*)?([a-zA-Z0-9_$]+)(\??)\s*(?::\s*([^;,\n]+)|\(([^)]*)\)\s*:\s*([^;,\n]+))/g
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
				fields.push({ name, type: fieldType, deprecated: memberDeprecated, optional })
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

