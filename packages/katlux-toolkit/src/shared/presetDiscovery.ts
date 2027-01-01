import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { IKatluxAutoImportEntry, IKatluxComponentEntry } from '../../types'
import { PROVIDER_RUNTIME_EXPORTS } from './providerExports'

export interface IToolkitPaths {
	packageDir: string
	runtimeDir: string
	typesPath: string
	defaultCssPath: string
	mixinsPath: string
	componentsDir: string
	composablesDir: string
}

export function normalizePosixPath(filePath: string): string {
	return filePath.replace(/\\/g, '/')
}

/**
 * Resolves toolkit package directories from either `src/` (dev/monorepo) or `dist/` (published).
 */
export function resolveToolkitPaths(metaUrl: string): IToolkitPaths {
	const currentDir = dirname(fileURLToPath(metaUrl))
	// Check candidate package roots relative to src/vite.ts, src/shared/presetDiscovery.ts, or dist/vite.mjs
	const candidates = [
		resolve(currentDir, '..'),
		resolve(currentDir, '../..'),
		currentDir
	]

	let packageDir = candidates[0]
	for (const candidate of candidates) {
		if (existsSync(join(candidate, 'package.json'))) {
			try {
				const pkg = JSON.parse(readFileSync(join(candidate, 'package.json'), 'utf-8')) as { name?: string }
				if (pkg.name === '@katlux/toolkit') {
					packageDir = candidate
					break
				}
			} catch {
				// Continue searching
			}
		}
	}

	const srcRuntime = join(packageDir, 'src', 'runtime')
	const distRuntime = join(packageDir, 'dist', 'runtime')
	const dirName = basename(currentDir)
	const runtimeDir = dirName === 'dist'
		? (existsSync(distRuntime) ? distRuntime : srcRuntime)
		: (existsSync(srcRuntime) ? srcRuntime : distRuntime)

	const scssPath = join(runtimeDir, 'presets/default/assets/scss/index.scss')
	const cssPath = join(runtimeDir, 'presets/default/assets/scss/index.css')
	const mixinsScssPath = join(runtimeDir, 'presets/default/assets/scss/mixins.scss')
	const mixinsCssPath = join(runtimeDir, 'presets/default/assets/scss/mixins.css')

	return {
		packageDir,
		runtimeDir,
		typesPath: join(packageDir, 'types.ts'),
		defaultCssPath: existsSync(scssPath) ? scssPath : cssPath,
		mixinsPath: existsSync(mixinsScssPath) ? mixinsScssPath : mixinsCssPath,
		componentsDir: join(runtimeDir, 'components'),
		composablesDir: join(runtimeDir, 'composables')
	}
}

/**
 * Locates a user's custom `presets/` directory checking `srcDir/presets` and `rootDir/presets`.
 */
export function discoverUserPresetsDir(rootDir: string, srcDir?: string, explicitDir?: string): string | null {
	const candidates: string[] = []
	if (explicitDir) {
		candidates.push(resolve(rootDir, explicitDir))
	}
	if (srcDir) {
		candidates.push(resolve(srcDir, 'presets'))
	}
	candidates.push(resolve(rootDir, 'src', 'presets'))
	candidates.push(resolve(rootDir, 'presets'))

	for (const candidate of candidates) {
		if (existsSync(candidate)) {
			return candidate
		}
	}
	return null
}

/**
 * Discovers CSS/SCSS entry files inside each preset subdirectory under `presetsDir`.
 */
export function findUserPresetCssFiles(presetsDir: string): string[] {
	const found: string[] = []
	try {
		const entries = readdirSync(presetsDir, { withFileTypes: true })
		for (const entry of entries) {
			if (!entry.isDirectory()) continue
			const presetName = entry.name
			const cssCandidates = [
				join(presetsDir, presetName, 'assets/css-variables.css'),
				join(presetsDir, presetName, 'assets/css-variables.scss'),
				join(presetsDir, presetName, 'assets/scss/index.scss'),
				join(presetsDir, presetName, 'assets/scss/index.css')
			]
			for (const candidate of cssCandidates) {
				if (existsSync(candidate)) {
					found.push(candidate)
					break
				}
			}
		}
	} catch (err) {
		console.warn('[Katlux] Failed to auto-scan user presets directory:', err)
	}
	return found
}

/**
 * Recursively scans a components directory for `.vue` files, matching Nuxt `pathPrefix: false` behavior.
 * Strips `.global.vue` and `.vue` suffixes from component names.
 */
export function scanComponentsDir(
	dir: string,
	options: { prefix?: string; ignore?: string[] } = {}
): IKatluxComponentEntry[] {
	if (!existsSync(dir)) return []
	const prefix = options.prefix || ''
	const byName = new Map<string, { entry: IKatluxComponentEntry; isGlobal: boolean }>()

	function walk(current: string) {
		const entries = readdirSync(current, { withFileTypes: true })
		for (const entry of entries) {
			const fullPath = join(current, entry.name)
			if (entry.isDirectory()) {
				walk(fullPath)
				continue
			}
			if (!entry.name.endsWith('.vue')) continue
			if (/\.(spec|test)\.vue$/.test(entry.name)) continue
			const isGlobal = entry.name.endsWith('.global.vue')
			const baseName = entry.name.replace(/\.global\.vue$/, '').replace(/\.vue$/, '')
			if (!baseName) continue
			const name = `${prefix}${baseName}`
			const existing = byName.get(name)
			// Prefer `.global.vue` preset wrappers over sibling default `.vue` components
			if (!existing || (isGlobal && !existing.isGlobal)) {
				byName.set(name, {
					entry: { name, filePath: fullPath },
					isGlobal
				})
			}
		}
	}

	walk(dir)
	return [...byName.values()]
		.map((item) => item.entry)
		.sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Extracts named runtime exports from top-level `.ts`/`.mjs`/`.js` files inside a composables directory.
 */
export function scanComposablesExports(dir: string): IKatluxAutoImportEntry[] {
	if (!existsSync(dir)) return []
	const results: IKatluxAutoImportEntry[] = []
	const seen = new Set<string>()

	const entries = readdirSync(dir, { withFileTypes: true })
	for (const entry of entries) {
		if (entry.isDirectory()) continue
		if (!/\.(ts|mts|js|mjs)$/.test(entry.name)) continue
		if (entry.name.endsWith('.d.ts') || /\.(spec|test)\./.test(entry.name)) continue
		if (entry.name === 'locales.ts' || entry.name === 'locales.js' || entry.name === 'locales.mjs') continue

		const fullPath = join(dir, entry.name)
		const importPath = normalizePosixPath(fullPath).replace(/\.(ts|mts)$/, '')
		const content = readFileSync(fullPath, 'utf-8')

		const exportMatches = [
			...content.matchAll(/^\s*export\s+(?:async\s+)?(?:function\*?|const|let|var|class|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm),
			...content.matchAll(/^\s*export\s*\{([^}]+)\}(?!\s*from)/gm)
		]

		for (const match of exportMatches) {
			if (match[0].includes('{')) {
				const list = match[1].split(',')
				for (const item of list) {
					const trimmed = item.trim()
					if (!trimmed || trimmed.startsWith('type ')) continue
					const parts = trimmed.split(/\s+as\s+/)
					const exportedName = (parts[1] || parts[0]).trim()
					if (exportedName && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(exportedName) && !seen.has(exportedName)) {
						seen.add(exportedName)
						results.push({ name: exportedName, from: importPath })
					}
				}
			} else {
				const name = match[1]
				if (name && !seen.has(name)) {
					seen.add(name)
					results.push({ name, from: importPath })
				}
			}
		}
	}

	results.sort((a, b) => a.name.localeCompare(b.name))
	return results
}

export function kebabToPascal(name: string): string {
	return name
		.replace(/-([a-z0-9])/g, (_, ch: string) => ch.toUpperCase())
		.replace(/^([a-z])/, (_, ch: string) => ch.toUpperCase())
}

/**
 * Strips comments and string literals from JS/TS source code while preserving code tokens
 * so identifier scanning does not match inside strings, regexes, or comments.
 */
function stripCommentsAndStrings(code: string): string {
	let out = ''
	let i = 0
	const len = code.length
	while (i < len) {
		const ch = code[i]
		const next = code[i + 1]

		if (ch === '/' && next === '/') {
			while (i < len && code[i] !== '\n') i++
			out += '\n'
			continue
		}
		if (ch === '/' && next === '*') {
			i += 2
			while (i < len && !(code[i] === '*' && code[i + 1] === '/')) i++
			i += 2
			out += ' '
			continue
		}
		if (ch === '\'' || ch === '"') {
			const quote = ch
			i++
			while (i < len && code[i] !== quote) {
				if (code[i] === '\\') i++
				i++
			}
			i++
			out += ' "" '
			continue
		}
		if (ch === '`') {
			i++
			let depth = 0
			while (i < len) {
				if (code[i] === '\\') {
					i += 2
					continue
				}
				if (code[i] === '$' && code[i + 1] === '{') {
					depth++
					i += 2
					out += ' '
					continue
				}
				if (depth > 0 && code[i] === '}') {
					depth--
					i++
					out += ' '
					continue
				}
				if (depth === 0 && code[i] === '`') {
					i++
					break
				}
				if (depth > 0) {
					out += code[i]
				}
				i++
			}
			out += ' '
			continue
		}
		out += ch
		i++
	}
	return out
}

/**
 * Collects identifiers already imported or declared at top level inside a JS/TS script block.
 */
function collectDeclaredIdentifiers(stripped: string): Set<string> {
	const declared = new Set<string>()

	// Named/default/namespace imports
	for (const m of stripped.matchAll(/\bimport\s+(?:type\s+)?([^;]*?)\s+from\s+/g)) {
		const clause = m[1]
		const braceMatch = clause.match(/\{([^}]*)\}/)
		if (braceMatch) {
			for (const part of braceMatch[1].split(',')) {
				const clean = part.trim().replace(/^type\s+/, '')
				if (!clean) continue
				const aliasParts = clean.split(/\s+as\s+/)
				declared.add((aliasParts[1] || aliasParts[0]).trim())
			}
		}
		const nsMatch = clause.match(/\*\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)/)
		if (nsMatch) declared.add(nsMatch[1])
		const withoutBraces = clause.replace(/\{[^}]*\}/g, '').replace(/\*\s+as\s+\w+/g, '').replace(/,/g, '').trim()
		if (withoutBraces && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(withoutBraces)) {
			declared.add(withoutBraces)
		}
	}

	// Local declarations (function, class, const, let, var, enum)
	for (const m of stripped.matchAll(/\b(?:function\*?|class|const|let|var|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
		declared.add(m[1])
	}

	// Destructured declarations: const { a, b: c } = ...
	for (const m of stripped.matchAll(/\b(?:const|let|var)\s*\{([^}]+)\}/g)) {
		for (const part of m[1].split(',')) {
			const clean = part.trim().split('=')[0].trim()
			if (!clean) continue
			const colonParts = clean.split(':')
			const name = (colonParts[1] || colonParts[0]).trim().replace(/^\.\.\./, '')
			if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) {
				declared.add(name)
			}
		}
	}

	return declared
}

/**
 * Finds known auto-import identifiers referenced as free variables inside JS/TS code.
 */
export function extractUnimportedIdentifiers(code: string, knownNames: Set<string>): string[] {
	const stripped = stripCommentsAndStrings(code)
	const declared = collectDeclaredIdentifiers(stripped)
	const needed = new Set<string>()

	const identRe = /\b([A-Za-z_$][A-Za-z0-9_$]*)\b/g
	let match: RegExpExecArray | null
	while ((match = identRe.exec(stripped)) !== null) {
		const name = match[1]
		if (!knownNames.has(name) || declared.has(name) || needed.has(name)) continue

		// Skip property access (e.g. obj.CFlatClientDataProvider)
		let prevIdx = match.index - 1
		while (prevIdx >= 0 && /\s/.test(stripped[prevIdx])) prevIdx--
		if (prevIdx >= 0 && stripped[prevIdx] === '.') continue

		// Skip plain object property keys (e.g. { useToast: true })
		let nextIdx = match.index + name.length
		while (nextIdx < stripped.length && /\s/.test(stripped[nextIdx])) nextIdx++
		if (stripped[nextIdx] === ':' && prevIdx >= 0 && (stripped[prevIdx] === '{' || stripped[prevIdx] === ',')) {
			continue
		}

		needed.add(name)
	}

	return Array.from(needed)
}

/**
 * Builds a unified global TypeScript declaration file covering auto-imported components,
 * composables, `@katlux/providers` runtime exports, ambient provider types, and virtual modules.
 */
export function buildKatluxDts(options: {
	components: IKatluxComponentEntry[]
	composables: IKatluxAutoImportEntry[]
	providersSpecifier?: string
}): string {
	const providersSpec = options.providersSpecifier || '@katlux/providers'

	const componentLines = options.components.map((comp) => {
		const importPath = normalizePosixPath(comp.filePath)
		return `\t\t${comp.name}: typeof import('${importPath}')['default']`
	})

	const composableLines = options.composables.map((entry) => {
		const importPath = normalizePosixPath(entry.from)
		return `\tconst ${entry.name}: typeof import('${importPath}')['${entry.name}']`
	})

	const providerLines = PROVIDER_RUNTIME_EXPORTS.map(
		(name) => `\tconst ${name}: typeof import('${providersSpec}')['${name}']`
	)

	return `/* eslint-disable */
/* prettier-ignore */
// Generated by @katlux/toolkit/vite — do not edit manually.
/// <reference types="@katlux/providers/global" />

declare module 'virtual:katlux/setup' {}

declare module 'vue' {
\texport interface GlobalComponents {
${componentLines.join('\n')}
\t}
}

declare global {
${composableLines.join('\n')}
${providerLines.join('\n')}
}

export {}
`
}
