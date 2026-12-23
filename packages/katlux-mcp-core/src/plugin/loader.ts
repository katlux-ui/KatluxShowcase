import { existsSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { assertNotUncPath, isDescendantOf, isUncPath, toCanonical } from '../utils/pathConfinement.js'
import type { IActivePluginInfo, IMcpHostContext, IMcpPlugin, IWorkspaceEnricher } from '@katlux/mcp-core/types'

const KNOWN_PLUGIN_PACKAGES = ['@katlux/mcp-helper', '@katlux/mcp-workflow'] as const
const SERVER_PACKAGE_NAME = '@katlux/mcp-core'

function getDefaultServerPackageRoot(): string | null {
	try {
		let current = dirname(fileURLToPath(import.meta.url))
		for (let depth = 0; depth < 5; depth++) {
			const pkgJsonPath = join(current, 'package.json')
			if (existsSync(pkgJsonPath)) {
				try {
					const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
					if (pkg?.name === SERVER_PACKAGE_NAME) {
						return toCanonical(current)
					}
				} catch {
					// keep walking up
				}
			}
			const parent = dirname(current)
			if (parent === current) break
			current = parent
		}
	} catch {
		return null
	}
	return null
}

function collectExportDotCandidates(exportDot: unknown): string[] {
	if (typeof exportDot === 'string') return [exportDot]
	if (!exportDot || typeof exportDot !== 'object') return []
	const record = exportDot as Record<string, unknown>
	const out: string[] = []
	if (typeof record.import === 'string') {
		out.push(record.import)
	} else if (record.import && typeof record.import === 'object') {
		const nested = record.import as Record<string, unknown>
		if (typeof nested.default === 'string') out.push(nested.default)
	}
	if (typeof record.default === 'string') {
		out.push(record.default)
	}
	return out
}

/**
 * Resolves a package's entry file strictly confined inside `pkgDir`.
 * Rejects UNC paths, absolute entry overrides, `..` traversal, and symlinks escaping `pkgDir`.
 */
export function resolvePackageEntry(pkgDir: string, expectedPackageName?: string): string | null {
	if (!pkgDir || isUncPath(pkgDir)) return null

	let canonicalPkgDir: string
	try {
		if (!existsSync(pkgDir)) return null
		canonicalPkgDir = toCanonical(pkgDir)
		if (!statSync(canonicalPkgDir).isDirectory()) return null
	} catch {
		return null
	}

	const pkgJsonPath = join(canonicalPkgDir, 'package.json')
	if (!existsSync(pkgJsonPath)) return null

	try {
		const canonicalPkgJson = toCanonical(pkgJsonPath)
		if (!isDescendantOf(canonicalPkgDir, canonicalPkgJson)) return null
		if (!statSync(canonicalPkgJson).isFile()) return null

		const pkg = JSON.parse(readFileSync(canonicalPkgJson, 'utf-8'))
		if (expectedPackageName && pkg?.name !== expectedPackageName) {
			return null
		}

		const candidates: string[] = [
			...collectExportDotCandidates(pkg?.exports?.['.'])
		]
		if (typeof pkg?.main === 'string') candidates.push(pkg.main)
		candidates.push('./dist/index.mjs', './src/index.ts')

		for (const rel of candidates) {
			if (typeof rel !== 'string' || !rel.trim()) continue
			if (isUncPath(rel) || isAbsolute(rel)) continue
			const full = resolve(canonicalPkgDir, rel)
			if (!isDescendantOf(canonicalPkgDir, full)) continue
			if (!existsSync(full)) continue
			const canonicalFull = toCanonical(full)
			if (!isDescendantOf(canonicalPkgDir, canonicalFull)) continue
			if (!statSync(canonicalFull).isFile()) continue
			return canonicalFull
		}
	} catch {
		return null
	}
	return null
}

function isInNodeModulesKatluxScope(pkgRoot: string): boolean {
	const scopeDir = dirname(pkgRoot)
	const nmDir = dirname(scopeDir)
	return basename(scopeDir) === '@katlux' && basename(nmDir) === 'node_modules'
}

/**
 * Collects allowlisted `@katlux/mcp-*` plugin directories exclusively from the server's own installation.
 * Never inspects the user's working directory (`cwd`) or workspace `packages/`.
 */
function collectServerInstalledPluginDirs(serverPackageRoot?: string): Array<{ packageName: string; dir: string }> {
	let pkgRoot: string | null = null
	if (serverPackageRoot) {
		try {
			assertNotUncPath(serverPackageRoot)
			pkgRoot = toCanonical(serverPackageRoot)
		} catch {
			return []
		}
	} else {
		pkgRoot = getDefaultServerPackageRoot()
	}

	if (!pkgRoot || !existsSync(pkgRoot)) return []

	const found = new Map<string, string>()
	const hasSiblingScope = isInNodeModulesKatluxScope(pkgRoot)
	const siblingScopeDir = hasSiblingScope ? dirname(pkgRoot) : null

	for (const pkgName of KNOWN_PLUGIN_PACKAGES) {
		// 1. Nested inside @katlux/mcp-core's own node_modules
		const nestedDir = join(pkgRoot, 'node_modules', pkgName)
		if (existsSync(join(nestedDir, 'package.json'))) {
			found.set(pkgName, nestedDir)
			continue
		}

		// 2. Sibling co-installed in the exact same node_modules/@katlux scope as @katlux/mcp-core
		if (siblingScopeDir) {
			const shortName = pkgName.slice('@katlux/'.length)
			const siblingDir = join(siblingScopeDir, shortName)
			if (existsSync(join(siblingDir, 'package.json'))) {
				found.set(pkgName, siblingDir)
			}
		}
	}

	return Array.from(found.entries()).map(([packageName, dir]) => ({ packageName, dir }))
}

async function importPluginFromEntry(entryPath: string): Promise<IMcpPlugin | null> {
	const fileUrl = pathToFileURL(entryPath).href
	let mod: Record<string, unknown>
	try {
		mod = (await import(/* @vite-ignore */ fileUrl)) as Record<string, unknown>
	} catch (err) {
		if (process.env.VITEST) {
			const req = createRequire(import.meta.url)
			mod = req(entryPath) as Record<string, unknown>
		} else {
			throw err
		}
	}
	const factory = mod.createPlugin || mod.default
	if (typeof factory === 'function') {
		const plugin = factory() as IMcpPlugin
		if (plugin && typeof plugin === 'object' && plugin.id && plugin.name) {
			return plugin
		}
	} else if (mod.plugin && typeof mod.plugin === 'object') {
		const plugin = mod.plugin as IMcpPlugin
		if (plugin.id && plugin.name) {
			return plugin
		}
	}
	return null
}

export interface IDiscoverInstalledPluginsOptions {
	/** Optional override for `@katlux/mcp-core`'s installation root (primarily for testing). */
	serverPackageRoot?: string
}

/**
 * Discovers and instantiates allowlisted `@katlux/mcp-*` plugins exclusively from
 * the MCP server's own installation directory.
 * Never scans the working directory's `node_modules` or workspace `packages/`.
 */
export async function discoverInstalledPlugins(
	options: IDiscoverInstalledPluginsOptions = {}
): Promise<IMcpPlugin[]> {
	const candidates = collectServerInstalledPluginDirs(options.serverPackageRoot)
	const plugins: IMcpPlugin[] = []
	const seenEntries = new Set<string>()

	for (const { packageName, dir } of candidates) {
		const entry = resolvePackageEntry(dir, packageName)
		if (!entry || seenEntries.has(entry)) continue
		seenEntries.add(entry)

		try {
			const plugin = await importPluginFromEntry(entry)
			if (plugin) {
				plugins.push(plugin)
			}
		} catch {
			// Skip plugins that cannot be imported in current runtime (e.g. unbuilt TS without loader)
		}
	}

	return plugins
}

/**
 * @deprecated Automatic workspace/repository plugin scanning has been removed for security.
 * The workspace `root` argument is ignored; only allowlisted plugins from the server's own installation are loaded.
 */
export async function discoverWorkspacePlugins(_root?: string): Promise<IMcpPlugin[]> {
	return discoverInstalledPlugins()
}

/**
 * Parses explicit `--plugin <specifier>` and `--plugin=<specifier>` CLI arguments.
 * Stops parsing flags after `--`.
 */
export function parsePluginCliArgs(argv: string[]): string[] {
	const specifiers: string[] = []
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]
		if (arg === '--') break
		if (arg === '--plugin') {
			const next = argv[i + 1]
			if (!next || !next.trim() || next.startsWith('--')) {
				throw new Error('Missing value for --plugin CLI flag.')
			}
			specifiers.push(next.trim())
			i++
		} else if (arg.startsWith('--plugin=')) {
			const value = arg.slice('--plugin='.length).trim()
			if (!value) {
				throw new Error('Missing value for --plugin CLI flag.')
			}
			specifiers.push(value)
		}
	}
	return specifiers
}

export interface ILoadExplicitPluginsOptions {
	/** Base directory for resolving explicit relative filesystem paths passed via `--plugin`. */
	baseDir?: string
	/** Optional override for `@katlux/mcp-core`'s installation root for resolving bare package names. */
	serverPackageRoot?: string
}

function isExplicitFilesystemPath(specifier: string): boolean {
	return (
		isAbsolute(specifier) ||
		specifier === '.' ||
		specifier === '..' ||
		specifier.startsWith('./') ||
		specifier.startsWith('../') ||
		specifier.startsWith('.\\') ||
		specifier.startsWith('..\\')
	)
}

function resolvePackageFromServerInstall(specifier: string, serverPackageRoot?: string): string | null {
	let pkgRoot: string | null = null
	if (serverPackageRoot) {
		try {
			assertNotUncPath(serverPackageRoot)
			pkgRoot = toCanonical(serverPackageRoot)
		} catch {
			return null
		}
	} else {
		pkgRoot = getDefaultServerPackageRoot()
	}

	if (!pkgRoot || !existsSync(pkgRoot)) return null

	// 1. Nested inside @katlux/mcp-core's own node_modules
	const nestedDir = join(pkgRoot, 'node_modules', specifier)
	if (existsSync(join(nestedDir, 'package.json'))) {
		const entry = resolvePackageEntry(nestedDir, specifier)
		if (entry) return entry
	}

	// 2. Sibling inside the server's own node_modules/@katlux scope
	if (specifier.startsWith('@katlux/') && isInNodeModulesKatluxScope(pkgRoot)) {
		const siblingDir = join(dirname(pkgRoot), specifier.slice('@katlux/'.length))
		if (existsSync(join(siblingDir, 'package.json'))) {
			const entry = resolvePackageEntry(siblingDir, specifier)
			if (entry) return entry
		}
	}

	// 3. Node module resolution anchored strictly to the server's own package.json (never cwd)
	const serverPkgJson = join(pkgRoot, 'package.json')
	if (existsSync(serverPkgJson)) {
		try {
			const req = createRequire(serverPkgJson)
			try {
				const resolvedPkgJson = req.resolve(`${specifier}/package.json`)
				const entry = resolvePackageEntry(dirname(resolvedPkgJson), specifier)
				if (entry) return entry
			} catch {
				// Package may define strict "exports" without "./package.json"; resolve "." and locate its package root
				const resolvedMain = req.resolve(specifier)
				let cur = dirname(resolvedMain)
				for (let depth = 0; depth < 6; depth++) {
					const candidatePkgJson = join(cur, 'package.json')
					if (existsSync(candidatePkgJson)) {
						const entry = resolvePackageEntry(cur, specifier)
						if (entry) return entry
					}
					const parent = dirname(cur)
					if (parent === cur) break
					cur = parent
				}
			}
		} catch {
			// not resolvable via server package.json
		}
	}

	return null
}

function resolveExplicitPluginEntry(specifier: string, options: ILoadExplicitPluginsOptions = {}): string {
	const trimmed = specifier.trim()
	if (!trimmed) {
		throw new Error('Explicit plugin specifier must not be empty.')
	}
	assertNotUncPath(trimmed)

	const baseDir = options.baseDir || process.cwd()

	const resolveAsPath = (pathSpec: string): string => {
		const candidate = isAbsolute(pathSpec) ? resolve(pathSpec) : resolve(baseDir, pathSpec)
		assertNotUncPath(candidate)
		if (!existsSync(candidate)) {
			throw new Error(`Explicit plugin path does not exist: ${pathSpec}`)
		}
		const canonical = toCanonical(candidate)
		const stat = statSync(canonical)
		if (stat.isDirectory()) {
			const entry = resolvePackageEntry(canonical)
			if (!entry) {
				throw new Error(`Explicit plugin directory has no valid confined entry point: ${pathSpec}`)
			}
			return entry
		}
		if (stat.isFile()) {
			return canonical
		}
		throw new Error(`Explicit plugin path must be a file or package directory: ${pathSpec}`)
	}

	if (isExplicitFilesystemPath(trimmed)) {
		return resolveAsPath(trimmed)
	}

	// Bare package name: resolve strictly from server installation first (never untrusted cwd/node_modules)
	const pkgEntry = resolvePackageFromServerInstall(trimmed, options.serverPackageRoot)
	if (pkgEntry) return pkgEntry

	// Allow unprefixed relative filesystem paths (e.g. packages/katlux-mcp-helper) only if explicitly passed on CLI
	if (!trimmed.startsWith('@')) {
		const candidate = resolve(baseDir, trimmed)
		assertNotUncPath(candidate)
		if (existsSync(candidate)) {
			return resolveAsPath(trimmed)
		}
	}

	throw new Error(`Explicit plugin "${trimmed}" could not be resolved from the server installation or path.`)
}

/**
 * Loads plugins explicitly requested by the user/operator (e.g. via `--plugin` CLI flag).
 */
export async function loadExplicitPlugins(
	specifiers: string[],
	options: ILoadExplicitPluginsOptions = {}
): Promise<IMcpPlugin[]> {
	const plugins: IMcpPlugin[] = []
	const seenEntries = new Set<string>()

	for (const specifier of specifiers) {
		const entry = resolveExplicitPluginEntry(specifier, options)
		if (seenEntries.has(entry)) continue
		seenEntries.add(entry)

		const plugin = await importPluginFromEntry(entry)
		if (!plugin) {
			throw new Error(`Explicit plugin "${specifier}" did not export a valid IMcpPlugin.`)
		}
		plugins.push(plugin)
	}

	return plugins
}

export interface ILoadServerPluginsOptions {
	pluginSpecifiers?: string[]
	baseDir?: string
	serverPackageRoot?: string
	disableAutoDiscovery?: boolean
}

/**
 * Loads plugins from the server's own installation (unless `disableAutoDiscovery` is set)
 * plus any explicitly specified `--plugin` entries, deduplicated by plugin ID.
 */
export async function loadServerPlugins(options: ILoadServerPluginsOptions = {}): Promise<IMcpPlugin[]> {
	const combined: IMcpPlugin[] = []

	if (!options.disableAutoDiscovery) {
		combined.push(...(await discoverInstalledPlugins({ serverPackageRoot: options.serverPackageRoot })))
	}

	if (options.pluginSpecifiers && options.pluginSpecifiers.length > 0) {
		combined.push(
			...(await loadExplicitPlugins(options.pluginSpecifiers, {
				baseDir: options.baseDir,
				serverPackageRoot: options.serverPackageRoot
			}))
		)
	}

	const seenIds = new Set<string>()
	const deduped: IMcpPlugin[] = []
	for (const plugin of combined) {
		if (!plugin || !plugin.id || seenIds.has(plugin.id)) continue
		seenIds.add(plugin.id)
		deduped.push(plugin)
	}
	return deduped
}

export interface IResolvedPluginsState {
	plugins: IMcpPlugin[]
	activePlugins: IMcpPlugin[]
	activeEnrichers: IWorkspaceEnricher[]
	pluginInfos: IActivePluginInfo[]
}

/**
 * Evaluates workspace activation predicates for discovered/provided plugins and builds
 * structured metadata for Core's server instructions, tool registration, and `overview` output.
 */
export function resolvePluginStates(
	plugins: IMcpPlugin[],
	root: string,
	hostContextFactory: (infos: IActivePluginInfo[]) => IMcpHostContext
): IResolvedPluginsState {
	const seenIds = new Set<string>()
	const deduped: IMcpPlugin[] = []
	for (const p of plugins) {
		if (!p || !p.id || seenIds.has(p.id)) continue
		seenIds.add(p.id)
		deduped.push(p)
	}

	const activePlugins: IMcpPlugin[] = []
	const activeEnrichers: IWorkspaceEnricher[] = []
	const pluginInfos: IActivePluginInfo[] = []

	// Build preliminary info list for getTools(ctx)
	for (const p of deduped) {
		const isActive = p.isActiveForWorkspace ? p.isActiveForWorkspace(root) : true
		const preliminaryCtx = hostContextFactory(pluginInfos)
		const tools = isActive && p.getTools ? p.getTools(preliminaryCtx).map(t => t.name) : []
		const scopes = isActive && p.enricher?.contributedScopes ? [...p.enricher.contributedScopes] : undefined
		const guidance = isActive && p.getGuidance ? p.getGuidance(root) : undefined

		pluginInfos.push({
			id: p.id,
			packageName: p.name,
			version: p.version,
			active: isActive,
			...(isActive ? {} : { statusReason: 'disabled for workspace (no matching project dependencies detected)' }),
			tools,
			...(scopes && scopes.length > 0 ? { scopes } : {}),
			...(guidance && guidance.length > 0 ? { guidance } : {})
		})

		if (isActive) {
			activePlugins.push(p)
			if (p.enricher && (!p.enricher.isActiveForWorkspace || p.enricher.isActiveForWorkspace(root))) {
				activeEnrichers.push(p.enricher)
			}
		}
	}

	return {
		plugins: deduped,
		activePlugins,
		activeEnrichers,
		pluginInfos
	}
}

