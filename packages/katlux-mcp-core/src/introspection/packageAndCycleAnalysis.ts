/**
 * Package dependency usage linking, missing/unused dependency diagnostics,
 * circular file import detection (Tarjan SCC), and workspace package summary builder.
 */

import { dirname } from 'node:path'
import { extractExternalPackageName, isWorkspaceManifestPath } from './scanner/packageManifest.js'
import type {
	ICircularImportChain,
	IFileRecord,
	IGraphNode,
	IPackageDeclarationLocation,
	IPackageDiagnostic,
	IPackageManifestFact,
	IPackageUsageLocation,
	IProjectGraph,
	IWorkspacePackageManifestSummary,
	IWorkspacePackageSummary
} from '@katlux/mcp-core/types'

const MAX_CIRCULAR_CHAINS = 50
const MAX_SCC_NODES_FOR_ENUM = 200

export function resolveTargetFilePath(resolvedPath: string, files: Map<string, IFileRecord>): string | undefined {
	if (!resolvedPath) return undefined
	if (files.has(resolvedPath)) return resolvedPath
	if (resolvedPath.endsWith('.js') && files.has(`${resolvedPath.slice(0, -3)}.ts`)) {
		return `${resolvedPath.slice(0, -3)}.ts`
	}
	if (resolvedPath.endsWith('.mjs') && files.has(`${resolvedPath.slice(0, -4)}.mts`)) {
		return `${resolvedPath.slice(0, -4)}.mts`
	}
	for (const ext of ['.ts', '.mts', '.js', '.mjs', '.vue', '/index.ts', '/index.mts', '/index.js', '/index.vue']) {
		if (files.has(`${resolvedPath}${ext}`)) {
			return `${resolvedPath}${ext}`
		}
	}
	return undefined
}

export function collectDeclaredAndNamedPackages(files: Map<string, IFileRecord>): Set<string> {
	const pkgNames = new Set<string>()
	for (const [relPath, rec] of files.entries()) {
		if (!isWorkspaceManifestPath(relPath) || !rec.facts.packageManifest) continue
		const m = rec.facts.packageManifest
		if (m.name) pkgNames.add(m.name)
		for (const dep of m.dependencies) pkgNames.add(dep.name)
		for (const dep of m.devDependencies) pkgNames.add(dep.name)
		for (const dep of m.peerDependencies) pkgNames.add(dep.name)
	}
	return pkgNames
}

export function ensurePackageHubNode(graph: IProjectGraph, packageName: string): IGraphNode {
	const hubId = `pkg#${packageName}`
	let node = graph.getNode(hubId)
	if (!node) {
		graph.addNode({
			id: hubId,
			filePath: hubId,
			symbolName: packageName,
			kind: 'npm-package',
			confidence: 'resolved',
			uses: new Set(),
			usedBy: new Set(),
			metadata: {
				packageName,
				packageDeclarations: [],
				packageUsedIn: []
			}
		})
		node = graph.getNode(hubId)!
	} else {
		const meta = (node.metadata ??= {})
		if (!meta.packageName) meta.packageName = packageName
		if (!meta.packageDeclarations) meta.packageDeclarations = []
		if (!meta.packageUsedIn) meta.packageUsedIn = []
	}
	return node
}

export function pushPackageDeclaration(
	list: IPackageDeclarationLocation[],
	item: IPackageDeclarationLocation
): void {
	const idx = list.findIndex(
		d => d.manifestPath === item.manifestPath && d.kind === item.kind
	)
	if (idx !== -1) {
		list[idx] = item
	} else {
		list.push(item)
	}
	list.sort((a, b) => a.manifestPath.localeCompare(b.manifestPath) || a.kind.localeCompare(b.kind))
}

export function pushPackageUsage(
	list: IPackageUsageLocation[],
	filePath: string,
	specifiers: string[],
	isTypeOnly?: boolean
): void {
	const existing = list.find(u => u.filePath === filePath)
	if (existing) {
		const merged = new Set([...existing.specifiers, ...specifiers.filter(Boolean)])
		existing.specifiers = Array.from(merged).sort()
		if (existing.isTypeOnly && !isTypeOnly) {
			existing.isTypeOnly = false
		}
		return
	}
	list.push({
		filePath,
		specifiers: Array.from(new Set(specifiers.filter(Boolean))).sort(),
		...(isTypeOnly ? { isTypeOnly: true } : {})
	})
	list.sort((a, b) => a.filePath.localeCompare(b.filePath))
}

export function prunePackageRefList(node: IGraphNode, fileIdToRemove: string): void {
	if (!node.metadata || node.kind !== 'npm-package') return
	if (node.metadata.packageDeclarations) {
		const next = node.metadata.packageDeclarations.filter(d => d.manifestPath !== fileIdToRemove)
		if (next.length > 0) {
			node.metadata.packageDeclarations = next
		} else {
			node.metadata.packageDeclarations = []
		}
	}
	if (node.metadata.packageUsedIn) {
		const next = node.metadata.packageUsedIn.filter(u => u.filePath !== fileIdToRemove)
		if (next.length > 0) {
			node.metadata.packageUsedIn = next
		} else {
			node.metadata.packageUsedIn = []
		}
	}
}

interface IManifestScopeEntry {
	dir: string
	manifestPath: string
	manifest: IPackageManifestFact
	declaredNames: Set<string>
}

function buildManifestScopes(files: Map<string, IFileRecord>): {
	byDir: Map<string, IManifestScopeEntry>
	rootEntry: IManifestScopeEntry | undefined
} {
	const byDir = new Map<string, IManifestScopeEntry>()
	for (const [relPath, rec] of files.entries()) {
		if (!isWorkspaceManifestPath(relPath) || !rec.facts.packageManifest) continue
		const norm = relPath.replace(/\\/g, '/')
		const dir = norm === 'package.json' ? '' : dirname(norm)
		const m = rec.facts.packageManifest
		const declaredNames = new Set<string>()
		for (const d of m.dependencies) declaredNames.add(d.name)
		for (const d of m.devDependencies) declaredNames.add(d.name)
		for (const d of m.peerDependencies) declaredNames.add(d.name)
		byDir.set(dir, { dir, manifestPath: norm, manifest: m, declaredNames })
	}
	return { byDir, rootEntry: byDir.get('') }
}

function findOwningManifest(
	relPath: string,
	byDir: Map<string, IManifestScopeEntry>,
	rootEntry: IManifestScopeEntry | undefined
): IManifestScopeEntry | undefined {
	let dir = dirname(relPath.replace(/\\/g, '/'))
	if (dir === '.') dir = ''
	while (true) {
		const match = byDir.get(dir)
		if (match) return match
		if (!dir) break
		const parent = dirname(dir)
		dir = parent === '.' || parent === dir ? '' : parent
	}
	return rootEntry
}

function resolveTypesRuntimeCounterpart(typesPkgName: string): string {
	const suffix = typesPkgName.slice('@types/'.length)
	if (suffix.includes('__')) {
		const [scope, name] = suffix.split('__', 2)
		return `@${scope}/${name}`
	}
	return suffix
}

function canonicalizeCycle(nodes: string[]): string[] {
	if (nodes.length === 0) return []
	let minIdx = 0
	for (let i = 1; i < nodes.length; i++) {
		if (nodes[i].localeCompare(nodes[minIdx]) < 0) {
			minIdx = i
		}
	}
	const rotated = [...nodes.slice(minIdx), ...nodes.slice(0, minIdx)]
	return [...rotated, rotated[0]]
}

function findShortestCycleFrom(
	start: string,
	sccSet: Set<string>,
	adj: Map<string, string[]>
): string[] | null {
	const queue: string[] = []
	const prev = new Map<string, string>()
	const visited = new Set<string>()

	for (const next of adj.get(start) || []) {
		if (!sccSet.has(next)) continue
		if (next === start) return [start, start]
		visited.add(next)
		prev.set(next, start)
		queue.push(next)
	}

	let head = 0
	while (head < queue.length) {
		const cur = queue[head++]
		for (const next of adj.get(cur) || []) {
			if (!sccSet.has(next)) continue
			if (next === start) {
				const path: string[] = []
				let step: string | undefined = cur
				while (step && step !== start) {
					path.push(step)
					step = prev.get(step)
				}
				path.push(start)
				path.reverse()
				return canonicalizeCycle(path)
			}
			if (!visited.has(next)) {
				visited.add(next)
				prev.set(next, cur)
				queue.push(next)
			}
		}
	}

	return null
}

/**
 * Detects circular runtime file import chains using iterative Tarjan SCC
 * followed by bounded shortest-cycle extraction. Type-only imports are excluded.
 */
export function detectCircularFileImports(files: Map<string, IFileRecord>): ICircularImportChain[] {
	const adj = new Map<string, string[]>()

	for (const [relPath, rec] of files.entries()) {
		if (rec.facts.kind === 'todo' || rec.facts.kind === 'config') continue
		const targets = new Set<string>()
		for (const imp of rec.imports) {
			if (imp.isTypeOnly) continue
			if (!imp.resolvedPath) continue
			const targetPath = resolveTargetFilePath(imp.resolvedPath, files)
			if (!targetPath || !files.has(targetPath)) continue
			const targetRec = files.get(targetPath)
			if (targetRec && (targetRec.facts.kind === 'todo' || targetRec.facts.kind === 'config')) continue
			targets.add(targetPath)
		}
		if (targets.size > 0) {
			adj.set(relPath, Array.from(targets).sort())
		}
	}

	const allNodes = Array.from(adj.keys()).sort()
	const indices = new Map<string, number>()
	const lowlink = new Map<string, number>()
	const onStack = new Set<string>()
	const tarjanStack: string[] = []
	const sccs: string[][] = []
	let indexCounter = 0

	for (const startNode of allNodes) {
		if (indices.has(startNode)) continue
		const callStack: Array<{ node: string; neighborIdx: number }> = []
		indices.set(startNode, indexCounter)
		lowlink.set(startNode, indexCounter)
		indexCounter++
		tarjanStack.push(startNode)
		onStack.add(startNode)
		callStack.push({ node: startNode, neighborIdx: 0 })

		while (callStack.length > 0) {
			const frame = callStack[callStack.length - 1]
			const neighbors = adj.get(frame.node) || []
			if (frame.neighborIdx < neighbors.length) {
				const next = neighbors[frame.neighborIdx++]
				if (!adj.has(next)) continue
				if (!indices.has(next)) {
					indices.set(next, indexCounter)
					lowlink.set(next, indexCounter)
					indexCounter++
					tarjanStack.push(next)
					onStack.add(next)
					callStack.push({ node: next, neighborIdx: 0 })
				} else if (onStack.has(next)) {
					lowlink.set(frame.node, Math.min(lowlink.get(frame.node)!, indices.get(next)!))
				}
			} else {
				callStack.pop()
				if (callStack.length > 0) {
					const parent = callStack[callStack.length - 1].node
					lowlink.set(parent, Math.min(lowlink.get(parent)!, lowlink.get(frame.node)!))
				}
				if (lowlink.get(frame.node) === indices.get(frame.node)) {
					const scc: string[] = []
					while (tarjanStack.length > 0) {
						const w = tarjanStack.pop()!
						onStack.delete(w)
						scc.push(w)
						if (w === frame.node) break
					}
					sccs.push(scc)
				}
			}
		}
	}

	const seenCycleKeys = new Set<string>()
	const chains: ICircularImportChain[] = []

	for (const scc of sccs) {
		if (chains.length >= MAX_CIRCULAR_CHAINS) break
		scc.sort()
		if (scc.length === 1) {
			const only = scc[0]
			if ((adj.get(only) || []).includes(only)) {
				const cycle = [only, only]
				const key = cycle.join(' -> ')
				if (!seenCycleKeys.has(key)) {
					seenCycleKeys.add(key)
					chains.push({ files: cycle, message: `Circular import chain: ${key}` })
				}
			}
			continue
		}

		const sccSet = new Set(scc)
		const seeds = scc.slice(0, MAX_SCC_NODES_FOR_ENUM)
		for (const u of seeds) {
			if (chains.length >= MAX_CIRCULAR_CHAINS) break
			const cycle = findShortestCycleFrom(u, sccSet, adj)
			if (!cycle) continue
			const key = cycle.join(' -> ')
			if (!seenCycleKeys.has(key)) {
				seenCycleKeys.add(key)
				chains.push({ files: cycle, message: `Circular import chain: ${key}` })
			}
		}
	}

	chains.sort((a, b) => a.files.join(' -> ').localeCompare(b.files.join(' -> ')))
	return chains
}

/**
 * Computes missing/unused package diagnostics on all pkg#* nodes and attaches
 * circular import chains onto participating file nodes in ProjectGraph.
 */
export function computePackageDiagnosticsAndCircularImports(
	graph: IProjectGraph,
	files: Map<string, IFileRecord>
): ICircularImportChain[] {
	const { byDir, rootEntry } = buildManifestScopes(files)
	const hasAnyManifest = byDir.size > 0

	// Track which packages each manifest scope actually imports
	const usedInScope = new Map<string, Set<string>>()
	const allImportedPackages = new Set<string>()
	const diagnosticsByPkg = new Map<string, IPackageDiagnostic[]>()

	const pushPkgDiag = (pkgName: string, diag: IPackageDiagnostic) => {
		let list = diagnosticsByPkg.get(pkgName)
		if (!list) {
			list = []
			diagnosticsByPkg.set(pkgName, list)
		}
		list.push(diag)
	}

	// Collect all external package usages from files and check missing-dependency
	for (const [relPath, rec] of files.entries()) {
		if (rec.facts.kind === 'todo' || isWorkspaceManifestPath(relPath)) continue
		const owner = findOwningManifest(relPath, byDir, rootEntry)
		const seenFilePkgs = new Set<string>()

		for (const imp of rec.imports) {
			const pkgName = extractExternalPackageName(imp.source)
			if (!pkgName) continue
			const resolvedFile = imp.resolvedPath ? resolveTargetFilePath(imp.resolvedPath, files) : undefined
			// Skip internal tsconfig/alias paths that aren't declared npm/workspace packages
			if (resolvedFile && (!owner?.declaredNames.has(pkgName) && !rootEntry?.declaredNames.has(pkgName))) {
				const isWorkspacePkgName = Array.from(byDir.values()).some(e => e.manifest.name === pkgName)
				if (!isWorkspacePkgName) continue
			}
			if (seenFilePkgs.has(pkgName)) continue
			seenFilePkgs.add(pkgName)
			allImportedPackages.add(pkgName)

			if (owner) {
				let set = usedInScope.get(owner.manifestPath)
				if (!set) {
					set = new Set()
					usedInScope.set(owner.manifestPath, set)
				}
				set.add(pkgName)
			}
			if (rootEntry && owner?.manifestPath !== rootEntry.manifestPath) {
				let rootSet = usedInScope.get(rootEntry.manifestPath)
				if (!rootSet) {
					rootSet = new Set()
					usedInScope.set(rootEntry.manifestPath, rootSet)
				}
				rootSet.add(pkgName)
			}

			if (hasAnyManifest) {
				const declaredInOwner = Boolean(owner?.declaredNames.has(pkgName))
				const declaredInRoot = Boolean(rootEntry?.declaredNames.has(pkgName))
				if (!declaredInOwner && !declaredInRoot) {
					const targetManifest = owner ? owner.manifestPath : 'package.json'
					pushPkgDiag(pkgName, {
						kind: 'missing-dependency',
						packageName: pkgName,
						manifestPath: targetManifest,
						filePath: relPath,
						message: `Package "${pkgName}" imported in ${relPath} is missing from ${targetManifest}`
					})
				}
			}
		}
	}

	// Check declared dependencies with zero workspace imports
	for (const entry of byDir.values()) {
		const usedSet = usedInScope.get(entry.manifestPath) ?? new Set<string>()
		const allDeclared = [
			...entry.manifest.dependencies,
			...entry.manifest.devDependencies,
			...entry.manifest.peerDependencies
		]
		for (const dep of allDeclared) {
			if (usedSet.has(dep.name)) continue
			if (dep.name.startsWith('@types/')) {
				const counterpart = resolveTypesRuntimeCounterpart(dep.name)
				if (counterpart === 'node' || usedSet.has(counterpart) || allImportedPackages.has(counterpart)) {
					continue
				}
			}
			pushPkgDiag(dep.name, {
				kind: 'unused-dependency',
				packageName: dep.name,
				manifestPath: entry.manifestPath,
				...(dep.line !== undefined ? { line: dep.line } : {}),
				depKind: dep.kind,
				message: `Declared ${dep.kind} "${dep.name}" in ${entry.manifestPath}${dep.line ? `:L${dep.line}` : ''} has zero workspace imports`
			})
		}
	}

	// Sync packageDiagnostics onto pkg#* graph nodes
	for (const node of graph.nodes.values()) {
		if (node.kind !== 'npm-package') continue
		const pkgName = node.metadata?.packageName || node.symbolName || node.id.replace(/^pkg#/, '')
		const diags = diagnosticsByPkg.get(pkgName)
		const meta = (node.metadata ??= {})
		if (diags && diags.length > 0) {
			diags.sort(
				(a, b) =>
					a.kind.localeCompare(b.kind) ||
					(a.manifestPath || '').localeCompare(b.manifestPath || '') ||
					(a.filePath || '').localeCompare(b.filePath || '')
			)
			meta.packageDiagnostics = diags
		} else {
			delete meta.packageDiagnostics
		}
	}

	// Detect circular file imports and attach to participating file nodes
	for (const node of graph.nodes.values()) {
		if (node.metadata?.circularImportChains) {
			delete node.metadata.circularImportChains
		}
	}

	const circularImports = detectCircularFileImports(files)
	for (const chain of circularImports) {
		const seenFiles = new Set(chain.files)
		for (const f of seenFiles) {
			const fileNode = graph.getNode(f)
			if (!fileNode) continue
			const meta = (fileNode.metadata ??= {})
			const list = (meta.circularImportChains ??= [])
			list.push(chain)
		}
	}

	return circularImports
}

/**
 * Builds the workspace-level summary of package.json manifests, scripts,
 * dependency diagnostics, and circular import chains.
 */
export function buildWorkspacePackageSummary(
	files: Map<string, IFileRecord>,
	graph: IProjectGraph
): IWorkspacePackageSummary {
	const manifests: IWorkspacePackageManifestSummary[] = []
	const scripts: Array<{ name: string; command: string; line?: number; manifestPath: string }> = []

	for (const relPath of Array.from(files.keys()).sort()) {
		if (!isWorkspaceManifestPath(relPath)) continue
		const rec = files.get(relPath)
		const m = rec?.facts.packageManifest
		if (!m) continue
		const depCount = m.dependencies.length + m.devDependencies.length + m.peerDependencies.length
		manifests.push({
			manifestPath: relPath,
			...(m.name ? { name: m.name } : {}),
			...(m.version ? { version: m.version } : {}),
			scripts: m.scripts,
			dependencyCount: depCount
		})
		for (const sc of m.scripts) {
			scripts.push({ ...sc, manifestPath: relPath })
		}
	}

	const missingDependencies: IPackageDiagnostic[] = []
	const unusedDependencies: IPackageDiagnostic[] = []
	const circularMap = new Map<string, ICircularImportChain>()

	for (const node of graph.nodes.values()) {
		if (node.kind === 'npm-package' && node.metadata?.packageDiagnostics) {
			for (const d of node.metadata.packageDiagnostics) {
				if (d.kind === 'missing-dependency') missingDependencies.push(d)
				else if (d.kind === 'unused-dependency') unusedDependencies.push(d)
			}
		}
		if (node.metadata?.circularImportChains) {
			for (const c of node.metadata.circularImportChains) {
				circularMap.set(c.files.join(' -> '), c)
			}
		}
	}

	const sortDiag = (a: IPackageDiagnostic, b: IPackageDiagnostic) =>
		a.packageName.localeCompare(b.packageName) ||
		(a.manifestPath || '').localeCompare(b.manifestPath || '') ||
		(a.filePath || '').localeCompare(b.filePath || '')

	missingDependencies.sort(sortDiag)
	unusedDependencies.sort(sortDiag)

	const circularImports = Array.from(circularMap.values()).sort((a, b) =>
		a.files.join(' -> ').localeCompare(b.files.join(' -> '))
	)

	return {
		manifests,
		scripts,
		missingDependencies,
		unusedDependencies,
		circularImports
	}
}
