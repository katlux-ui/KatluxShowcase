/**
 * Workspace-aware import specifier resolver for Layer 1 fact extraction.
 * Resolves relative paths, tsconfig.json paths (with baseUrl and relative extends),
 * package.json #* subpath imports, monorepo workspace package names/exports,
 * and Nuxt app-relative ~/ and @/ aliases (including monorepo apps/<app>/).
 * Never reads or traverses node_modules/**.
 */

import { dirname, posix, resolve } from 'node:path'
import { WorkspaceFS } from '../../utils/workspaceFs.js'
import { safeJsonParse } from '../../utils/safeJson.js'

interface ITsConfigPathRule {
	pattern: string
	prefix: string
	suffix: string
	hasWildcard: boolean
	targets: string[]
	baseDirRel: string
}

interface IParsedTsConfig {
	baseDirRel: string
	rules: ITsConfigPathRule[]
}

interface IWorkspacePackageEntry {
	name: string
	dirRel: string
	exports?: Record<string, unknown>
	imports?: Record<string, unknown>
	main?: string
	module?: string
	types?: string
}

export interface IWorkspaceImportResolver {
	resolve(fileDir: string, source: string): string | undefined
}

const SOURCE_RESOLVE_EXTENSIONS = ['.ts', '.mts', '.tsx', '.js', '.mjs', '.jsx', '.vue']
const SOURCE_INDEX_EXTENSIONS = ['/index.ts', '/index.mts', '/index.js', '/index.mjs', '/index.vue']

/**
 * Strips JSONC line/block comments and trailing commas while preserving string literals.
 */
export function stripJsonCommentsAndTrailingCommas(raw: string): string {
	const out: string[] = []
	let i = 0
	const len = raw.length

	while (i < len) {
		const ch = raw[i]

		if (ch === '"') {
			out.push(ch)
			i++
			while (i < len) {
				const c = raw[i]
				out.push(c)
				if (c === '\\' && i + 1 < len) {
					out.push(raw[i + 1])
					i += 2
					continue
				}
				i++
				if (c === '"') break
			}
			continue
		}

		if (ch === '/' && raw[i + 1] === '/') {
			i += 2
			while (i < len && raw[i] !== '\n') i++
			continue
		}

		if (ch === '/' && raw[i + 1] === '*') {
			i += 2
			while (i < len) {
				if (raw[i] === '*' && raw[i + 1] === '/') {
					i += 2
					break
				}
				if (raw[i] === '\n') out.push('\n')
				i++
			}
			continue
		}

		out.push(ch)
		i++
	}

	// Remove trailing commas before '}' or ']' outside string literals
	const noComments = out.join('')
	const finalOut: string[] = []
	i = 0
	while (i < noComments.length) {
		const ch = noComments[i]
		if (ch === '"') {
			finalOut.push(ch)
			i++
			while (i < noComments.length) {
				const c = noComments[i]
				finalOut.push(c)
				if (c === '\\' && i + 1 < noComments.length) {
					finalOut.push(noComments[i + 1])
					i += 2
					continue
				}
				i++
				if (c === '"') break
			}
			continue
		}
		if (ch === ',') {
			let j = i + 1
			while (j < noComments.length && /\s/.test(noComments[j])) j++
			if (j < noComments.length && (noComments[j] === '}' || noComments[j] === ']')) {
				i++
				continue
			}
		}
		finalOut.push(ch)
		i++
	}

	return finalOut.join('')
}

function normalizeRelPosix(p: string): string {
	const norm = posix.normalize(p.replace(/\\/g, '/'))
	if (norm === '.') return ''
	return norm.startsWith('./') ? norm.slice(2) : norm
}

function joinRelPosix(baseDirRel: string, target: string): string | undefined {
	const cleanTarget = target.replace(/\\/g, '/')
	const joined = baseDirRel ? posix.normalize(`${baseDirRel}/${cleanTarget}`) : posix.normalize(cleanTarget)
	if (joined === '..' || joined.startsWith('../')) return undefined
	const cleaned = joined === '.' ? '' : joined.startsWith('./') ? joined.slice(2) : joined
	if (cleaned === 'node_modules' || cleaned.startsWith('node_modules/') || cleaned.includes('/node_modules/')) {
		return undefined
	}
	return cleaned
}

function buildPatternRule(pattern: string, targets: string[], baseDirRel: string): ITsConfigPathRule {
	const starIdx = pattern.indexOf('*')
	if (starIdx === -1) {
		return {
			pattern,
			prefix: pattern,
			suffix: '',
			hasWildcard: false,
			targets,
			baseDirRel
		}
	}
	return {
		pattern,
		prefix: pattern.slice(0, starIdx),
		suffix: pattern.slice(starIdx + 1),
		hasWildcard: true,
		targets,
		baseDirRel
	}
}

function sortPatternRules(rules: ITsConfigPathRule[]): ITsConfigPathRule[] {
	return [...rules].sort((a, b) => {
		if (a.hasWildcard !== b.hasWildcard) return a.hasWildcard ? 1 : -1
		const aLen = a.prefix.length + a.suffix.length
		const bLen = b.prefix.length + b.suffix.length
		return bLen - aLen || a.pattern.localeCompare(b.pattern)
	})
}

function matchPattern(source: string, rule: ITsConfigPathRule): string | null {
	if (!rule.hasWildcard) {
		return source === rule.pattern ? '' : null
	}
	if (
		source.length >= rule.prefix.length + rule.suffix.length &&
		source.startsWith(rule.prefix) &&
		source.endsWith(rule.suffix)
	) {
		return source.slice(rule.prefix.length, source.length - rule.suffix.length)
	}
	return null
}

function collectExportConditionTargets(entry: unknown, out: string[] = []): string[] {
	if (typeof entry === 'string') {
		if (!out.includes(entry)) out.push(entry)
		return out
	}
	if (Array.isArray(entry)) {
		for (const item of entry) collectExportConditionTargets(item, out)
		return out
	}
	if (entry && typeof entry === 'object') {
		const record = entry as Record<string, unknown>
		const priorityKeys = ['source', 'types', 'import', 'module', 'default', 'node', 'browser', 'require']
		for (const k of priorityKeys) {
			if (k in record) collectExportConditionTargets(record[k], out)
		}
		for (const [k, v] of Object.entries(record)) {
			if (!priorityKeys.includes(k)) collectExportConditionTargets(v, out)
		}
	}
	return out
}

function isDistPath(relPath: string, pkgDirRel: string): boolean {
	const sub = pkgDirRel ? (relPath.startsWith(`${pkgDirRel}/`) ? relPath.slice(pkgDirRel.length + 1) : relPath) : relPath
	return sub === 'dist' || sub.startsWith('dist/') || sub === 'build' || sub.startsWith('build/')
}

function stripExtForTsMapping(p: string): string[] {
	const out: string[] = [p]
	if (p.endsWith('.d.mts')) out.push(`${p.slice(0, -6)}.mts`, `${p.slice(0, -6)}.ts`)
	else if (p.endsWith('.d.cts')) out.push(`${p.slice(0, -6)}.cts`, `${p.slice(0, -6)}.ts`)
	else if (p.endsWith('.d.ts')) out.push(`${p.slice(0, -5)}.ts`, `${p.slice(0, -5)}.vue`)
	else if (p.endsWith('.mjs')) out.push(`${p.slice(0, -4)}.ts`, `${p.slice(0, -4)}.mts`, `${p.slice(0, -4)}.vue`)
	else if (p.endsWith('.cjs')) out.push(`${p.slice(0, -4)}.ts`, `${p.slice(0, -4)}.cts`)
	else if (p.endsWith('.js')) out.push(`${p.slice(0, -3)}.ts`, `${p.slice(0, -3)}.vue`)
	return out
}

function mapDistCandidateToSource(wfs: WorkspaceFS, candidateRel: string, pkgDirRel: string): string | undefined {
	const sub = pkgDirRel
		? candidateRel.startsWith(`${pkgDirRel}/`)
			? candidateRel.slice(pkgDirRel.length + 1)
			: candidateRel
		: candidateRel

	const subRoots: string[] = []
	if (sub.startsWith('dist/compiled/')) {
		const rest = sub.slice('dist/compiled/'.length)
		subRoots.push(`src/runtime/${rest}`, `src/${rest}`, rest)
	} else if (sub.startsWith('dist/')) {
		const rest = sub.slice('dist/'.length)
		subRoots.push(`src/runtime/${rest}`, `src/${rest}`, `services/${rest}`, rest)
	} else {
		subRoots.push(sub)
	}

	for (const s of subRoots) {
		const base = pkgDirRel ? `${pkgDirRel}/${s}` : s
		for (const variant of stripExtForTsMapping(base)) {
			if (tryResolveExistingFile(wfs, variant)) return variant
		}
	}
	return undefined
}

function tryResolveExistingFile(wfs: WorkspaceFS, relNoExtOrWithExt: string): string | undefined {
	try {
		if (wfs.exists(relNoExtOrWithExt)) {
			const st = wfs.stat(relNoExtOrWithExt)
			if (st.isFile()) return relNoExtOrWithExt
		}
		for (const ext of SOURCE_RESOLVE_EXTENSIONS) {
			const cand = `${relNoExtOrWithExt}${ext}`
			if (wfs.exists(cand) && wfs.stat(cand).isFile()) return cand
		}
		for (const idxExt of SOURCE_INDEX_EXTENSIONS) {
			const cand = `${relNoExtOrWithExt}${idxExt}`
			if (wfs.exists(cand) && wfs.stat(cand).isFile()) return cand
		}
	} catch {
		// ignore confined/unreadable paths
	}
	return undefined
}

function expandWorkspacePkgDirs(wfs: WorkspaceFS, rawWorkspaces: unknown[]): string[] {
	const pkgDirs: string[] = []
	for (const entry of rawWorkspaces) {
		if (typeof entry !== 'string') continue
		const norm = entry.replace(/\\/g, '/').replace(/\/+$/, '')
		if (!norm || norm.startsWith('!') || norm.includes('..') || norm.includes('node_modules')) continue
		if (norm.endsWith('/*') || norm.endsWith('/**')) {
			const parentRel = norm.replace(/\/\*+$/, '')
			try {
				if (!wfs.exists(parentRel)) continue
				const dirents = wfs
					.readdir(parentRel)
					.filter(d => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules')
					.sort((a, b) => a.name.localeCompare(b.name))
				for (const d of dirents) {
					const dirRel = parentRel ? `${parentRel}/${d.name}` : d.name
					const pkgRel = `${dirRel}/package.json`
					try {
						if (wfs.exists(pkgRel)) pkgDirs.push(dirRel)
					} catch {
						// ignore
					}
				}
			} catch {
				// ignore
			}
		} else {
			const pkgRel = `${norm}/package.json`
			try {
				if (wfs.exists(pkgRel)) pkgDirs.push(norm)
			} catch {
				// ignore
			}
		}
	}
	return pkgDirs
}

function readPackageJsonAt(wfs: WorkspaceFS, pkgRel: string): Record<string, unknown> | null {
	try {
		if (!wfs.exists(pkgRel)) return null
		const raw = wfs.readFile(pkgRel, 'utf-8')
		const parsed = safeJsonParse<unknown>(raw)
		return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: null
	} catch {
		return null
	}
}

class WorkspaceImportResolverImpl implements IWorkspaceImportResolver {
	private wfs: WorkspaceFS
	private tsConfigCache = new Map<string, IParsedTsConfig | null>()
	private pkgJsonImportsCache = new Map<string, Record<string, unknown> | null>()
	private workspacePackages: IWorkspacePackageEntry[] = []

	constructor(root: string) {
		this.wfs = new WorkspaceFS(root, { trustedRoot: true })
		this.loadWorkspacePackages()
	}

	private loadWorkspacePackages(): void {
		const rootPkg = readPackageJsonAt(this.wfs, 'package.json')
		if (!rootPkg) return

		const registerPkg = (dirRel: string, pkg: Record<string, unknown>) => {
			if (typeof pkg.name !== 'string' || !pkg.name) return
			this.workspacePackages.push({
				name: pkg.name,
				dirRel,
				exports:
					pkg.exports && typeof pkg.exports === 'object' && !Array.isArray(pkg.exports)
						? (pkg.exports as Record<string, unknown>)
						: typeof pkg.exports === 'string'
							? { '.': pkg.exports }
							: undefined,
				imports:
					pkg.imports && typeof pkg.imports === 'object' && !Array.isArray(pkg.imports)
						? (pkg.imports as Record<string, unknown>)
						: undefined,
				main: typeof pkg.main === 'string' ? pkg.main : undefined,
				module: typeof pkg.module === 'string' ? pkg.module : undefined,
				types: typeof pkg.types === 'string' ? pkg.types : undefined
			})
		}

		registerPkg('', rootPkg)
		this.pkgJsonImportsCache.set(
			'',
			rootPkg.imports && typeof rootPkg.imports === 'object' && !Array.isArray(rootPkg.imports)
				? (rootPkg.imports as Record<string, unknown>)
				: null
		)

		const workspacesField = rootPkg.workspaces as unknown
		const rawWorkspaces = Array.isArray(workspacesField)
			? workspacesField
			: workspacesField &&
				  typeof workspacesField === 'object' &&
				  Array.isArray((workspacesField as Record<string, unknown>).packages)
				? ((workspacesField as Record<string, unknown>).packages as unknown[])
				: []

		for (const memberDir of expandWorkspacePkgDirs(this.wfs, rawWorkspaces)) {
			const memberPkg = readPackageJsonAt(this.wfs, `${memberDir}/package.json`)
			if (memberPkg) {
				registerPkg(memberDir, memberPkg)
				this.pkgJsonImportsCache.set(
					memberDir,
					memberPkg.imports && typeof memberPkg.imports === 'object' && !Array.isArray(memberPkg.imports)
						? (memberPkg.imports as Record<string, unknown>)
						: null
				)
			}
		}

		// Sort longest package name first so scoped sub-packages win deterministically
		this.workspacePackages.sort((a, b) => b.name.length - a.name.length || a.name.localeCompare(b.name))
	}

	private loadTsConfigFile(tsConfigRel: string, depth: number = 0, visited: Set<string> = new Set()): IParsedTsConfig | null {
		if (depth > 5 || visited.has(tsConfigRel)) return null
		visited.add(tsConfigRel)

		if (tsConfigRel.includes('node_modules')) return null
		try {
			if (!this.wfs.exists(tsConfigRel)) return null
			const raw = this.wfs.readFile(tsConfigRel, 'utf-8')
			const cleaned = stripJsonCommentsAndTrailingCommas(raw)
			const parsed = safeJsonParse<Record<string, unknown>>(cleaned)
			if (!parsed || typeof parsed !== 'object') return null

			const tsDir = normalizeRelPosix(dirname(tsConfigRel))
			let baseConfig: IParsedTsConfig | null = null
			if (typeof parsed.extends === 'string' && parsed.extends.startsWith('.')) {
				const extRel = joinRelPosix(tsDir, parsed.extends)
				if (extRel) {
					const extCandidate = extRel.endsWith('.json') ? extRel : `${extRel}.json`
					baseConfig = this.loadTsConfigFile(extCandidate, depth + 1, visited)
				}
			}

			const compilerOpts =
				parsed.compilerOptions && typeof parsed.compilerOptions === 'object'
					? (parsed.compilerOptions as Record<string, unknown>)
					: undefined

			let baseDirRel = baseConfig?.baseDirRel ?? tsDir
			if (compilerOpts && typeof compilerOpts.baseUrl === 'string') {
				const resolvedBase = joinRelPosix(tsDir, compilerOpts.baseUrl)
				if (resolvedBase !== undefined) baseDirRel = resolvedBase
			}

			const rules: ITsConfigPathRule[] = baseConfig ? [...baseConfig.rules] : []
			if (compilerOpts?.paths && typeof compilerOpts.paths === 'object' && !Array.isArray(compilerOpts.paths)) {
				const ownBaseDir =
					compilerOpts && typeof compilerOpts.baseUrl === 'string'
						? (joinRelPosix(tsDir, compilerOpts.baseUrl) ?? tsDir)
						: tsDir
				for (const [pattern, rawTargets] of Object.entries(compilerOpts.paths as Record<string, unknown>)) {
					if (!Array.isArray(rawTargets)) continue
					const targets = rawTargets.filter((t): t is string => typeof t === 'string' && t.length > 0)
					if (targets.length === 0) continue
					const existingIdx = rules.findIndex(r => r.pattern === pattern)
					const rule = buildPatternRule(pattern, targets, ownBaseDir)
					if (existingIdx >= 0) rules[existingIdx] = rule
					else rules.push(rule)
				}
			}

			return {
				baseDirRel,
				rules: sortPatternRules(rules)
			}
		} catch {
			return null
		}
	}

	private getTsConfigForDir(dirRel: string): IParsedTsConfig | null {
		if (this.tsConfigCache.has(dirRel)) {
			return this.tsConfigCache.get(dirRel) ?? null
		}
		const tsRel = dirRel ? `${dirRel}/tsconfig.json` : 'tsconfig.json'
		const parsed = this.loadTsConfigFile(tsRel)
		this.tsConfigCache.set(dirRel, parsed)
		return parsed
	}

	private getPkgImportsForDir(dirRel: string): Record<string, unknown> | null {
		if (this.pkgJsonImportsCache.has(dirRel)) {
			return this.pkgJsonImportsCache.get(dirRel) ?? null
		}
		const pkgRel = dirRel ? `${dirRel}/package.json` : 'package.json'
		const pkg = readPackageJsonAt(this.wfs, pkgRel)
		const importsMap =
			pkg?.imports && typeof pkg.imports === 'object' && !Array.isArray(pkg.imports)
				? (pkg.imports as Record<string, unknown>)
				: null
		this.pkgJsonImportsCache.set(dirRel, importsMap)
		return importsMap
	}

	private resolveWithTsConfig(tsConfig: IParsedTsConfig, source: string): string | undefined {
		for (const rule of tsConfig.rules) {
			const matched = matchPattern(source, rule)
			if (matched === null) continue
			for (const rawTarget of rule.targets) {
				const substituted = rule.hasWildcard ? rawTarget.replace('*', matched) : rawTarget
				const resolved = joinRelPosix(rule.baseDirRel, substituted)
				if (resolved) return resolved
			}
		}
		return undefined
	}

	private resolveFromAncestorTsConfigs(normDir: string, source: string): string | undefined {
		let cur = normDir
		while (true) {
			const cfg = this.getTsConfigForDir(cur)
			if (cfg) {
				const resolved = this.resolveWithTsConfig(cfg, source)
				if (resolved) return resolved
			}
			if (!cur) break
			const parent = normalizeRelPosix(dirname(cur))
			if (parent === cur) break
			cur = parent
		}
		return undefined
	}

	private resolveSubpathMap(
		map: Record<string, unknown>,
		subpath: string,
		pkgDirRel: string
	): string | undefined {
		const rules: ITsConfigPathRule[] = []
		for (const [pattern, rawEntry] of Object.entries(map)) {
			const targets = collectExportConditionTargets(rawEntry)
			if (targets.length === 0) continue
			rules.push(buildPatternRule(pattern, targets, pkgDirRel))
		}

		for (const rule of sortPatternRules(rules)) {
			const matched = matchPattern(subpath, rule)
			if (matched === null) continue
			const nonDistFallback: string[] = []
			for (const rawTarget of rule.targets) {
				const substituted = rule.hasWildcard ? rawTarget.replace('*', matched) : rawTarget
				if (!substituted.startsWith('.')) continue
				const resolved = joinRelPosix(pkgDirRel, substituted)
				if (!resolved) continue
				if (!isDistPath(resolved, pkgDirRel)) {
					if (tryResolveExistingFile(this.wfs, resolved)) return resolved
					nonDistFallback.push(resolved)
				} else {
					const mapped = mapDistCandidateToSource(this.wfs, resolved, pkgDirRel)
					if (mapped) return mapped
				}
			}
			if (nonDistFallback.length > 0) return nonDistFallback[0]
		}
		return undefined
	}

	private resolvePackageImports(normDir: string, source: string): string | undefined {
		let cur = normDir
		while (true) {
			const importsMap = this.getPkgImportsForDir(cur)
			if (importsMap) {
				const resolved = this.resolveSubpathMap(importsMap, source, cur)
				if (resolved) return resolved
			}
			if (!cur) break
			const parent = normalizeRelPosix(dirname(cur))
			if (parent === cur) break
			cur = parent
		}
		return undefined
	}

	private resolveWorkspacePackage(source: string): string | undefined {
		for (const pkg of this.workspacePackages) {
			if (source !== pkg.name && !source.startsWith(`${pkg.name}/`)) continue
			const subpath = source === pkg.name ? '.' : `./${source.slice(pkg.name.length + 1)}`

			if (pkg.exports) {
				const expResolved = this.resolveSubpathMap(pkg.exports, subpath, pkg.dirRel)
				if (expResolved) return expResolved
			}

			if (subpath === '.') {
				for (const entry of [pkg.module, pkg.main, pkg.types]) {
					if (!entry) continue
					const resolved = joinRelPosix(pkg.dirRel, entry)
					if (!resolved) continue
					if (!isDistPath(resolved, pkg.dirRel)) return resolved
					const mapped = mapDistCandidateToSource(this.wfs, resolved, pkg.dirRel)
					if (mapped) return mapped
				}
				for (const fallback of ['src/index.ts', 'src/runtime/index.ts', 'services/index.ts', 'index.ts']) {
					const cand = pkg.dirRel ? `${pkg.dirRel}/${fallback}` : fallback
					if (tryResolveExistingFile(this.wfs, cand)) return cand
				}
			} else {
				const relSub = subpath.slice(2)
				for (const prefix of ['src/runtime/', 'src/', 'services/', '']) {
					const cand = pkg.dirRel ? `${pkg.dirRel}/${prefix}${relSub}` : `${prefix}${relSub}`
					const found = tryResolveExistingFile(this.wfs, cand)
					if (found) return found
				}
			}
		}
		return undefined
	}

	public resolve(fileDir: string, source: string): string | undefined {
		const normDir = normalizeRelPosix(fileDir)

		if (source.startsWith('.')) {
			return joinRelPosix(normDir, source)
		}

		// Monorepo Nuxt app roots (apps/<app>/): ~/ and @/ resolve relative to apps/<app>/
		const appMatch = normDir.match(/^(apps\/[^/]+)(?:\/|$)/)
		const isNuxtRootAlias =
			source.startsWith('~/') ||
			source.startsWith('@/') ||
			source.startsWith('~~/') ||
			source.startsWith('@@/')

		if (isNuxtRootAlias) {
			const stripLen = source.startsWith('~~/') || source.startsWith('@@/') ? 3 : 2
			const rest = source.slice(stripLen)
			if (appMatch) {
				const appRoot = appMatch[1]
				const appTsConfig = this.getTsConfigForDir(appRoot)
				if (appTsConfig) {
					const appResolved = this.resolveWithTsConfig(appTsConfig, source)
					if (appResolved) return appResolved
				}
				return joinRelPosix(appRoot, rest)
			}
			const tsResolved = this.resolveFromAncestorTsConfigs(normDir, source)
			if (tsResolved) return tsResolved
			return rest
		}

		const tsResolved = this.resolveFromAncestorTsConfigs(normDir, source)
		if (tsResolved) return tsResolved

		if (source.startsWith('#')) {
			const pkgImportResolved = this.resolvePackageImports(normDir, source)
			if (pkgImportResolved) return pkgImportResolved
		}

		return this.resolveWorkspacePackage(source)
	}
}

interface ICachedResolverEntry {
	resolver: WorkspaceImportResolverImpl
	pkgMtimeMs: number
	tsMtimeMs: number
}

const resolverCache = new Map<string, ICachedResolverEntry>()

function readMtimeSafe(wfs: WorkspaceFS, relPath: string): number {
	try {
		return wfs.exists(relPath) ? wfs.stat(relPath).mtimeMs : -1
	} catch {
		return -1
	}
}

export function getWorkspaceImportResolver(root: string): IWorkspaceImportResolver {
	const absRoot = resolve(root)
	const wfs = new WorkspaceFS(absRoot, { trustedRoot: true })
	const pkgMtimeMs = readMtimeSafe(wfs, 'package.json')
	const tsMtimeMs = readMtimeSafe(wfs, 'tsconfig.json')

	const existing = resolverCache.get(absRoot)
	if (existing && existing.pkgMtimeMs === pkgMtimeMs && existing.tsMtimeMs === tsMtimeMs) {
		return existing.resolver
	}

	const resolver = new WorkspaceImportResolverImpl(absRoot)
	resolverCache.set(absRoot, { resolver, pkgMtimeMs, tsMtimeMs })
	return resolver
}

export function clearImportResolverCache(root?: string): void {
	if (!root) {
		resolverCache.clear()
		return
	}
	resolverCache.delete(resolve(root))
}

/**
 * Resolves an import or re-export specifier using relative paths, Nuxt app roots,
 * tsconfig.json paths, package.json #* imports, and workspace package mappings.
 */
export function resolveImportSourceWithoutRoot(fileDir: string, source: string): string | undefined {
	const normDir = normalizeRelPosix(fileDir)
	if (source.startsWith('.')) {
		return joinRelPosix(normDir, source)
	}
	const isNuxtRootAlias =
		source.startsWith('~/') ||
		source.startsWith('@/') ||
		source.startsWith('~~/') ||
		source.startsWith('@@/')
	if (isNuxtRootAlias) {
		const stripLen = source.startsWith('~~/') || source.startsWith('@@/') ? 3 : 2
		const rest = source.slice(stripLen)
		const appMatch = normDir.match(/^(apps\/[^/]+)(?:\/|$)/)
		if (appMatch) {
			return joinRelPosix(appMatch[1], rest)
		}
		return rest
	}
	return undefined
}
