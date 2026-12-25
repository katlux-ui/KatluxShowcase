/**
 * package.json manifest fact extraction and external npm package specifier parsing.
 * Purely parses workspace manifests via safeJsonParse without accessing node_modules.
 */

import { builtinModules } from 'node:module'
import { safeJsonParse } from '../../utils/safeJson.js'
import type {
	IPackageDependencyFact,
	IPackageManifestFact,
	IPackageScriptFact,
	TPackageDependencyKind
} from '@katlux/mcp-core/types'

type TManifestSection = TPackageDependencyKind | 'scripts'

const TARGET_SECTIONS = new Set<TManifestSection>([
	'dependencies',
	'devDependencies',
	'peerDependencies',
	'scripts'
])

const NODE_BUILTINS = new Set<string>([
	...builtinModules,
	...builtinModules.map(m => (m.startsWith('node:') ? m.slice(5) : `node:${m}`))
])

const SCOPED_PKG_RE = /^@[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/
const UNSCOPED_PKG_RE = /^[a-zA-Z0-9_.-]+$/
const URI_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/

/**
 * Extracts the canonical npm package name from a module import specifier,
 * or returns null for relative paths, workspace aliases, virtual modules, and Node built-ins.
 */
export function extractExternalPackageName(source: string): string | null {
	const trimmed = source.trim()
	if (!trimmed) return null
	if (
		trimmed.startsWith('.') ||
		trimmed.startsWith('/') ||
		trimmed.startsWith('~') ||
		trimmed.startsWith('#') ||
		trimmed.startsWith('\0') ||
		trimmed.startsWith('@/') ||
		trimmed.startsWith('@@/') ||
		trimmed.startsWith('node:')
	) {
		return null
	}
	if (URI_SCHEME_RE.test(trimmed)) {
		return null
	}

	if (trimmed.startsWith('@')) {
		const parts = trimmed.split('/')
		if (parts.length < 2 || !parts[1]) return null
		const pkg = `${parts[0]}/${parts[1]}`
		return SCOPED_PKG_RE.test(pkg) ? pkg : null
	}

	const pkg = trimmed.split('/')[0]
	if (!pkg || NODE_BUILTINS.has(trimmed) || NODE_BUILTINS.has(pkg)) {
		return null
	}
	return UNSCOPED_PKG_RE.test(pkg) ? pkg : null
}

/**
 * Returns true if the relative path represents a workspace root or member package.json manifest
 * (excluding test fixture package.json files nested under test directories).
 */
export function isWorkspaceManifestPath(relPath: string): boolean {
	const norm = relPath.replace(/\\/g, '/')
	if (norm === 'package.json') return true
	if (!norm.endsWith('/package.json')) return false
	return !/(?:^|\/)(?:tests|__tests__|e2e)\//.test(norm)
}

function readJsonQuotedString(
	raw: string,
	startIdx: number,
	startLine: number
): { value: string; endIdx: number; endLine: number } {
	let i = startIdx + 1
	let line = startLine
	let value = ''
	while (i < raw.length) {
		const ch = raw[i]
		if (ch === '\n') {
			line++
			i++
			continue
		}
		if (ch === '\\') {
			if (i + 1 < raw.length) {
				if (raw[i + 1] === '\n') line++
				value += raw[i + 1]
				i += 2
				continue
			}
			i++
			continue
		}
		if (ch === '"') {
			return { value, endIdx: i + 1, endLine: line }
		}
		value += ch
		i++
	}
	return { value, endIdx: raw.length, endLine: line }
}

function findSectionEntryLines(content: string): Record<TManifestSection, Map<string, number>> {
	const result: Record<TManifestSection, Map<string, number>> = {
		dependencies: new Map(),
		devDependencies: new Map(),
		peerDependencies: new Map(),
		scripts: new Map()
	}

	let i = 0
	let line = 1
	let depth = 0
	let activeSection: TManifestSection | null = null
	let activeSectionDepth = 0

	while (i < content.length) {
		const ch = content[i]
		if (ch === '\n') {
			line++
			i++
			continue
		}
		if (ch === '"') {
			const keyStartLine = line
			const str = readJsonQuotedString(content, i, line)
			i = str.endIdx
			line = str.endLine

			let look = i
			let lookLine = line
			while (look < content.length && /\s/.test(content[look])) {
				if (content[look] === '\n') lookLine++
				look++
			}
			if (content[look] === ':') {
				if (depth === 1 && TARGET_SECTIONS.has(str.value as TManifestSection)) {
					let afterColon = look + 1
					let afterColonLine = lookLine
					while (afterColon < content.length && /\s/.test(content[afterColon])) {
						if (content[afterColon] === '\n') afterColonLine++
						afterColon++
					}
					if (content[afterColon] === '{') {
						activeSection = str.value as TManifestSection
						activeSectionDepth = 2
						depth = 2
						i = afterColon + 1
						line = afterColonLine
						continue
					}
				} else if (depth === 2 && activeSection !== null) {
					result[activeSection].set(str.value, keyStartLine)
				}
			}
			continue
		}
		if (ch === '{') {
			depth++
		} else if (ch === '}') {
			if (activeSection !== null && depth === activeSectionDepth) {
				activeSection = null
				activeSectionDepth = 0
			}
			if (depth > 0) depth--
		}
		i++
	}

	return result
}

function extractDepEntries(
	rawSection: unknown,
	kind: TPackageDependencyKind,
	lineMap: Map<string, number>
): IPackageDependencyFact[] {
	if (!rawSection || typeof rawSection !== 'object' || Array.isArray(rawSection)) {
		return []
	}
	const entries: IPackageDependencyFact[] = []
	for (const [name, version] of Object.entries(rawSection as Record<string, unknown>)) {
		if (typeof version !== 'string') continue
		const line = lineMap.get(name)
		entries.push({
			name,
			versionRange: version,
			kind,
			...(line !== undefined ? { line } : {})
		})
	}
	entries.sort((a, b) => a.name.localeCompare(b.name))
	return entries
}

function extractScriptEntries(
	rawScripts: unknown,
	lineMap: Map<string, number>
): IPackageScriptFact[] {
	if (!rawScripts || typeof rawScripts !== 'object' || Array.isArray(rawScripts)) {
		return []
	}
	const entries: IPackageScriptFact[] = []
	for (const [name, command] of Object.entries(rawScripts as Record<string, unknown>)) {
		if (typeof command !== 'string') continue
		const line = lineMap.get(name)
		entries.push({
			name,
			command,
			...(line !== undefined ? { line } : {})
		})
	}
	entries.sort((a, b) => a.name.localeCompare(b.name))
	return entries
}

/**
 * Parses a workspace package.json string using safeJsonParse and returns structured
 * dependency and script facts without reading node_modules.
 */
export function parsePackageManifest(content: string): IPackageManifestFact | undefined {
	let parsed: unknown
	try {
		parsed = safeJsonParse<unknown>(content)
	} catch {
		return undefined
	}

	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
		return undefined
	}

	const obj = parsed as Record<string, unknown>
	const sectionLines = findSectionEntryLines(content)

	let workspaces: string[] | undefined
	if (Array.isArray(obj.workspaces)) {
		const list = obj.workspaces.filter((w): w is string => typeof w === 'string')
		if (list.length > 0) workspaces = list
	} else if (
		obj.workspaces &&
		typeof obj.workspaces === 'object' &&
		!Array.isArray(obj.workspaces) &&
		Array.isArray((obj.workspaces as Record<string, unknown>).packages)
	) {
		const list = ((obj.workspaces as Record<string, unknown>).packages as unknown[]).filter(
			(w): w is string => typeof w === 'string'
		)
		if (list.length > 0) workspaces = list
	}

	return {
		...(typeof obj.name === 'string' && obj.name ? { name: obj.name } : {}),
		...(typeof obj.version === 'string' && obj.version ? { version: obj.version } : {}),
		...(typeof obj.private === 'boolean' ? { private: obj.private } : {}),
		...(workspaces ? { workspaces } : {}),
		dependencies: extractDepEntries(obj.dependencies, 'dependencies', sectionLines.dependencies),
		devDependencies: extractDepEntries(obj.devDependencies, 'devDependencies', sectionLines.devDependencies),
		peerDependencies: extractDepEntries(obj.peerDependencies, 'peerDependencies', sectionLines.peerDependencies),
		scripts: extractScriptEntries(obj.scripts, sectionLines.scripts)
	}
}
