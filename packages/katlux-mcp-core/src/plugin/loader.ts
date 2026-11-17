import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { IActivePluginInfo, IMcpHostContext, IMcpPlugin, IWorkspaceEnricher } from './types.js'

const KNOWN_PLUGIN_PACKAGES = ['@katlux/mcp-helper', '@katlux/mcp-workflow'] as const

function resolvePackageEntry(pkgDir: string): string | null {
	const pkgJsonPath = join(pkgDir, 'package.json')
	if (!existsSync(pkgJsonPath)) return null

	try {
		const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
		const candidates: string[] = []
		const exportDot = pkg.exports?.['.']
		if (typeof exportDot === 'string') candidates.push(exportDot)
		else if (exportDot?.import) candidates.push(exportDot.import)
		if (typeof pkg.main === 'string') candidates.push(pkg.main)
		candidates.push('./dist/index.mjs', './src/index.ts')

		for (const rel of candidates) {
			const full = resolve(pkgDir, rel)
			if (existsSync(full)) return full
		}
	} catch {
		return null
	}
	return null
}

function collectPluginCandidateDirs(root: string): Array<{ packageName: string; dir: string }> {
	const found = new Map<string, string>()

	// 1. Installed plugins under <root>/node_modules/@katlux/mcp-*
	const nmKatluxDir = resolve(root, 'node_modules', '@katlux')
	if (existsSync(nmKatluxDir)) {
		try {
			for (const entry of readdirSync(nmKatluxDir, { withFileTypes: true })) {
				if (!entry.isDirectory() && !entry.isSymbolicLink()) continue
				if (entry.name.startsWith('mcp-') && entry.name !== 'mcp-core') {
					const pkgName = `@katlux/${entry.name}`
					found.set(pkgName, join(nmKatluxDir, entry.name))
				}
			}
		} catch {
			// ignore
		}
	}

	// Also check explicit known plugins via direct node_modules path
	for (const pkgName of KNOWN_PLUGIN_PACKAGES) {
		if (!found.has(pkgName)) {
			const direct = resolve(root, 'node_modules', pkgName)
			if (existsSync(join(direct, 'package.json'))) {
				found.set(pkgName, direct)
			}
		}
	}

	// 2. Monorepo workspace packages inside <root>/packages/katlux-mcp-*
	const rootPkgPath = resolve(root, 'package.json')
	let hasWorkspaces = false
	if (existsSync(rootPkgPath)) {
		try {
			const rootPkg = JSON.parse(readFileSync(rootPkgPath, 'utf-8'))
			hasWorkspaces = Boolean(rootPkg.workspaces)
		} catch {
			// ignore
		}
	}

	if (hasWorkspaces) {
		const packagesDir = resolve(root, 'packages')
		if (existsSync(packagesDir)) {
			try {
				for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
					if (!entry.isDirectory()) continue
					if (!entry.name.startsWith('katlux-mcp-') || entry.name === 'katlux-mcp-core') continue
					const pkgDir = join(packagesDir, entry.name)
					const pkgJsonPath = join(pkgDir, 'package.json')
					if (!existsSync(pkgJsonPath)) continue
					try {
						const parsed = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
						if (parsed.name && !found.has(parsed.name)) {
							found.set(parsed.name, pkgDir)
						}
					} catch {
						// ignore
					}
				}
			} catch {
				// ignore
			}
		}
	}

	return Array.from(found.entries()).map(([packageName, dir]) => ({ packageName, dir }))
}

/**
 * Discovers and instantiates installed `@katlux/mcp-*` plugins for the given workspace root.
 * Strictly confined to `root` (`node_modules` or `root/packages` in a monorepo).
 */
export async function discoverWorkspacePlugins(root: string): Promise<IMcpPlugin[]> {
	const candidates = collectPluginCandidateDirs(root)
	const plugins: IMcpPlugin[] = []

	for (const { dir } of candidates) {
		const entry = resolvePackageEntry(dir)
		if (!entry) continue

		try {
			const mod = await import(pathToFileURL(entry).href)
			const factory = mod.createPlugin || mod.default
			if (typeof factory === 'function') {
				const plugin = factory() as IMcpPlugin
				if (plugin && plugin.id && plugin.name) {
					plugins.push(plugin)
				}
			} else if (mod.plugin && typeof mod.plugin === 'object') {
				plugins.push(mod.plugin as IMcpPlugin)
			}
		} catch {
			// Skip plugins that cannot be imported in current runtime (e.g. unbuilt TS without loader)
		}
	}

	return plugins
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

