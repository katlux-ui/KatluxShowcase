/**
 * In-memory bidirectional dependency and cross-stack graph (Katlux-agnostic).
 * Keyed by unique symbol keys (${filePath}#${symbolName}) with automatic bidirectional edges (uses <-> usedBy).
 */

import { basename, dirname } from 'node:path'
import type {
	IGraphNode,
	IProjectGraph,
	IFileRecord,
	IProvideInjectFact,
	IWorkspaceIndex,
	IGraphPatchDelta,
	IGraphPatchResult,
	TConfidence
} from './types.js'
import type { IWorkspaceEnricher } from '../plugin/types.js'
import { linkTestAndBddEdges, linkTestAndBddEdgesForFiles } from './analyzers/testAnalyzer.js'

export class ProjectGraph implements IProjectGraph {
	public nodes = new Map<string, IGraphNode>()

	public addNode(node: IGraphNode): void {
		if (this.nodes.has(node.id)) {
			const existing = this.nodes.get(node.id)!
			if (existing.kind === 'unknown' && node.kind !== 'unknown') {
				existing.kind = node.kind
				existing.filePath = node.filePath
				if (node.symbolName !== undefined) existing.symbolName = node.symbolName
				if (node.confidence !== undefined) existing.confidence = node.confidence
			}
			for (const u of node.uses) existing.uses.add(u)
			for (const ub of node.usedBy) existing.usedBy.add(ub)
			if (node.metadata) {
				const prevAlts = existing.metadata?.alterations || []
				const nextAlts = node.metadata.alterations || []
				const prevSeeds = existing.metadata?.seedInsertsCount || 0
				const nextSeeds = node.metadata.seedInsertsCount || 0
				existing.metadata = {
					...(existing.metadata || {}),
					...node.metadata,
					...(prevAlts.length || nextAlts.length ? { alterations: [...prevAlts, ...nextAlts] } : {}),
					...(prevSeeds || nextSeeds ? { seedInsertsCount: prevSeeds + nextSeeds } : {})
				}
			}
			return
		}
		this.nodes.set(node.id, {
			id: node.id,
			filePath: node.filePath,
			symbolName: node.symbolName,
			kind: node.kind,
			confidence: node.confidence ?? 'resolved',
			uses: new Set(node.uses),
			usedBy: new Set(node.usedBy),
			metadata: node.metadata ? { ...node.metadata } : undefined
		})
	}

	public addEdge(sourceId: string, targetId: string, confidence: TConfidence = 'resolved'): void {
		if (!sourceId || !targetId || sourceId === targetId) return

		let sourceNode = this.nodes.get(sourceId)
		if (!sourceNode) {
			const [filePath, symbolName] = sourceId.split('#')
			sourceNode = {
				id: sourceId,
				filePath,
				symbolName,
				kind: 'unknown',
				confidence,
				uses: new Set(),
				usedBy: new Set()
			}
			this.nodes.set(sourceId, sourceNode)
		}

		let targetNode = this.nodes.get(targetId)
		if (!targetNode) {
			const [filePath, symbolName] = targetId.split('#')
			targetNode = {
				id: targetId,
				filePath,
				symbolName,
				kind: 'unknown',
				confidence,
				uses: new Set(),
				usedBy: new Set()
			}
			this.nodes.set(targetId, targetNode)
		}

		sourceNode.uses.add(targetId)
		targetNode.usedBy.add(sourceId)
	}

	public removeNode(id: string): void {
		const node = this.nodes.get(id)
		if (!node) return
		for (const targetId of node.uses) {
			const target = this.nodes.get(targetId)
			if (target) target.usedBy.delete(id)
		}
		for (const sourceId of node.usedBy) {
			const source = this.nodes.get(sourceId)
			if (source) source.uses.delete(id)
		}
		this.nodes.delete(id)
	}

	public removeEdge(sourceId: string, targetId: string): void {
		const source = this.nodes.get(sourceId)
		if (source) source.uses.delete(targetId)
		const target = this.nodes.get(targetId)
		if (target) target.usedBy.delete(sourceId)
	}

	public getNode(id: string): IGraphNode | undefined {
		return this.nodes.get(id)
	}

	public findNodesBySymbol(symbolName: string): IGraphNode[] {
		const results: IGraphNode[] = []
		for (const node of this.nodes.values()) {
			if (node.symbolName === symbolName) {
				results.push(node)
			}
		}
		return results
	}

	public findNodesByFile(filePath: string): IGraphNode[] {
		const results: IGraphNode[] = []
		for (const node of this.nodes.values()) {
			if (node.filePath === filePath) {
				results.push(node)
			}
		}
		return results
	}
}

function resolveInjectionKeyName(record: IFileRecord, fact: IProvideInjectFact): string {
	if (!fact.isSymbol) return fact.key
	for (const imp of record.imports) {
		const spec = imp.specifiers.find(s => s.local === fact.key)
		if (spec && spec.imported !== 'default' && spec.imported !== '*') {
			return spec.imported
		}
	}
	return fact.key
}

function ensureProvideHubNode(graph: ProjectGraph, hubId: string, key: string, isSymbol?: boolean): IGraphNode {
	let node = graph.getNode(hubId)
	if (!node) {
		graph.addNode({
			id: hubId,
			filePath: hubId,
			symbolName: key,
			kind: 'provide-key',
			confidence: isSymbol ? 'resolved' : 'inferred',
			uses: new Set(),
			usedBy: new Set(),
			metadata: {
				key,
				provides: [] as Array<{ filePath: string; line: number }>,
				injects: [] as Array<{ filePath: string; line: number }>
			}
		})
		node = graph.getNode(hubId)!
	}
	return node
}

function buildAutoImportMap(files: Map<string, IFileRecord>): Map<string, string[]> {
	const autoImportMap = new Map<string, string[]>()

	for (const [candPath, candRec] of files.entries()) {
		if (
			candRec.facts.kind === 'test' ||
			candRec.facts.kind === 'todo' ||
			candRec.facts.kind === 'type-declaration' ||
			candRec.facts.kind === 'locale'
		) {
			continue
		}
		const norm = candPath.replace(/\\/g, '/')
		if (!/(?:^|\/)(?:composables|stores)\//.test(norm)) continue

		const registerAutoImport = (name: string) => {
			if (!/^use[A-Z]/.test(name)) return
			let list = autoImportMap.get(name)
			if (!list) {
				list = []
				autoImportMap.set(name, list)
			}
			if (!list.includes(candPath)) list.push(candPath)
		}

		for (const exp of candRec.exports) {
			registerAutoImport(exp)
		}
		if (candRec.exports.includes('default')) {
			const stem = basename(norm).replace(/\.(ts|js|mjs)$/i, '')
			registerAutoImport(stem)
		}
	}

	return autoImportMap
}

function emitFileNodes(graph: ProjectGraph, relPath: string, record: IFileRecord): void {
	graph.addNode({
		id: relPath,
		filePath: relPath,
		kind: record.facts.kind,
		confidence: 'resolved',
		uses: new Set(),
		usedBy: new Set()
	})

	for (const exp of record.exports) {
		const symbolId = `${relPath}#${exp}`
		graph.addNode({
			id: symbolId,
			filePath: relPath,
			symbolName: exp,
			kind: 'exported-symbol',
			confidence: 'resolved',
			uses: new Set(),
			usedBy: new Set()
		})
		graph.addEdge(relPath, symbolId, 'resolved')
	}

	if (record.facts.types) {
		for (const t of record.facts.types) {
			const typeId = `${relPath}#${t.name}`
			graph.addNode({
				id: typeId,
				filePath: relPath,
				symbolName: t.name,
				kind: t.kind,
				confidence: 'resolved',
				uses: new Set(),
				usedBy: new Set(),
				metadata: {
					lineStart: t.lineStart,
					lineEnd: t.lineEnd,
					deprecated: t.deprecated,
					signature: t.signature,
					members: t.members,
					isKatluxConnected: t.isKatluxConnected
				}
			})
			graph.addEdge(relPath, typeId, 'resolved')
			graph.addEdge(`type#${t.name}`, typeId, 'resolved')
		}
	}

	if (record.facts.database?.schemas) {
		for (const s of record.facts.database.schemas) {
			const dbId = `db#${s.name}`
			graph.addNode({
				id: dbId,
				filePath: relPath,
				symbolName: s.name,
				kind: s.kind === 'collection' ? 'database-collection' : s.kind === 'view' ? 'database-view' : 'database-table',
				confidence: 'resolved',
				uses: new Set(),
				usedBy: new Set(),
				metadata: {
					source: s.source,
					columns: s.columns,
					lineStart: s.lineStart,
					lineEnd: s.lineEnd,
					alterations: s.alterations || [],
					seedInsertsCount: s.seedInsertsCount || 0
				}
			})
			graph.addEdge(relPath, dbId, 'resolved')
			graph.addEdge(dbId, relPath, 'resolved')
		}
	}

	if (record.facts.database?.alterations) {
		for (const alt of record.facts.database.alterations) {
			if (alt.tableName) {
				const dbId = `db#${alt.tableName}`
				graph.addEdge(relPath, dbId, 'resolved')
				graph.addEdge(dbId, relPath, 'resolved')
				const dbNode = graph.getNode(dbId)
				if (dbNode) {
					if (!dbNode.metadata) dbNode.metadata = {}
					if (!dbNode.metadata.alterations) dbNode.metadata.alterations = []
					dbNode.metadata.alterations.push(alt)
				}
			}
		}
	}

	if (record.facts.database?.seedInserts) {
		for (const [tableName, count] of Object.entries(record.facts.database.seedInserts)) {
			const dbId = `db#${tableName}`
			graph.addEdge(relPath, dbId, 'resolved')
			graph.addEdge(dbId, relPath, 'resolved')
			const dbNode = graph.getNode(dbId)
			if (dbNode) {
				if (!dbNode.metadata) dbNode.metadata = {}
				dbNode.metadata.seedInsertsCount = (dbNode.metadata.seedInsertsCount || 0) + count
			}
		}
	}

	if (record.facts.database?.queries) {
		for (const q of record.facts.database.queries) {
			const dbId = `db#${q.target}`
			graph.addEdge(relPath, dbId, q.confidence)
			if (record.facts.routes) {
				for (const r of record.facts.routes) {
					const routeId = `${relPath}#route:${r.method || 'ALL'}:${r.path}`
					graph.addEdge(routeId, dbId, q.confidence)
				}
			}
		}
	}

	if (record.facts.routes) {
		for (const r of record.facts.routes) {
			const routeId = `${relPath}#route:${r.method || 'ALL'}:${r.path}`
			graph.addNode({
				id: routeId,
				filePath: relPath,
				kind: 'server-route',
				confidence: 'resolved',
				uses: new Set(),
				usedBy: new Set(),
				metadata: {
					path: r.path,
					method: r.method,
					lineStart: r.lineStart,
					lineEnd: r.lineEnd,
					usesDataFilter: r.usesDataFilter,
					filterImports: r.filterImports
				}
			})
			graph.addEdge(relPath, routeId, 'resolved')
		}
	}
}

function emitFileEdges(
	graph: ProjectGraph,
	relPath: string,
	record: IFileRecord,
	files: Map<string, IFileRecord>,
	autoImportMap: Map<string, string[]>
): void {
	for (const imp of record.imports) {
		let targetPath = imp.resolvedPath
		if (targetPath) {
			if (!files.has(targetPath)) {
				if (targetPath.endsWith('.js') && files.has(`${targetPath.slice(0, -3)}.ts`)) {
					targetPath = `${targetPath.slice(0, -3)}.ts`
				} else if (targetPath.endsWith('.mjs') && files.has(`${targetPath.slice(0, -4)}.mts`)) {
					targetPath = `${targetPath.slice(0, -4)}.mts`
				} else {
					for (const ext of ['.ts', '.js', '.mjs', '.vue', '/index.ts', '/index.js', '/index.vue']) {
						if (files.has(`${targetPath}${ext}`)) {
							targetPath = `${targetPath}${ext}`
							break
						}
					}
				}
			}
			if (files.has(targetPath)) {
				graph.addEdge(relPath, targetPath, 'resolved')
				for (const spec of imp.specifiers) {
					const sourceSymbolId = `${relPath}#${spec.local}`
					const targetSymbolId = `${targetPath}#${spec.imported}`
					graph.addEdge(sourceSymbolId, targetSymbolId, 'resolved')
				}
			}
		}
	}

	if (record.facts.routes && record.facts.routes.length > 0) {
		for (const r of record.facts.routes) {
			const routeId = `${relPath}#route:${r.method || 'ALL'}:${r.path}`
			for (const imp of record.imports) {
				let targetPath = imp.resolvedPath
				if (targetPath) {
					for (const ext of ['', '.ts', '.js', '.mjs']) {
						if (files.has(`${targetPath}${ext}`)) {
							targetPath = `${targetPath}${ext}`
							break
						}
					}
					const targetRec = files.get(targetPath)
					if (targetRec?.facts.database?.schemas) {
						for (const s of targetRec.facts.database.schemas) {
							graph.addEdge(routeId, `db#${s.name}`, 'resolved')
							graph.addEdge(relPath, `db#${s.name}`, 'resolved')
						}
					}
					if (targetRec?.facts.database?.queries) {
						for (const q of targetRec.facts.database.queries) {
							graph.addEdge(routeId, `db#${q.target}`, q.confidence)
							graph.addEdge(relPath, `db#${q.target}`, q.confidence)
						}
					}
					if (targetRec?.facts.database?.alterations) {
						for (const a of targetRec.facts.database.alterations) {
							if (a.tableName) {
								graph.addEdge(routeId, `db#${a.tableName}`, 'resolved')
								graph.addEdge(relPath, `db#${a.tableName}`, 'resolved')
							}
						}
					}
					for (const spec of imp.specifiers) {
						if (spec.imported.endsWith('Service') || spec.imported.endsWith('Repository')) {
							graph.addEdge(routeId, `${targetPath}#${spec.imported}`, 'resolved')
							graph.addEdge(routeId, `class#${spec.imported}`, 'resolved')
						}
					}
				}
			}
		}
	}

	if (record.facts.componentUsages) {
		for (const usage of record.facts.componentUsages) {
			if (usage.isKatlux) continue
			let candidateFound = false
			for (const [candidatePath, candidateRec] of files.entries()) {
				if (candidateRec.facts.kind === 'test') continue
				if (candidatePath === `${usage.name}.vue` || candidatePath.endsWith(`/${usage.name}.vue`)) {
					graph.addEdge(relPath, candidatePath, 'resolved')
					candidateFound = true
					break
				}
			}
			if (!candidateFound) {
				graph.addEdge(relPath, `component#${usage.name}`, 'dynamic')
			}
		}
	} else if (record.facts.components) {
		for (const comp of record.facts.components) {
			let candidateFound = false
			for (const [candidatePath, candidateRec] of files.entries()) {
				if (candidateRec.facts.kind === 'test') continue
				if (candidatePath === `${comp}.vue` || candidatePath.endsWith(`/${comp}.vue`)) {
					graph.addEdge(relPath, candidatePath, 'inferred')
					candidateFound = true
					break
				}
			}
			if (!candidateFound) {
				graph.addEdge(relPath, `component#${comp}`, 'dynamic')
			}
		}
	}

	if (record.facts.styles?.classes) {
		for (const cls of record.facts.styles.classes) {
			graph.addEdge(relPath, `class#${cls}`, 'resolved')
		}
	}

	if (record.facts.styles?.tokens) {
		for (const token of record.facts.styles.tokens) {
			graph.addEdge(relPath, `token#${token}`, 'resolved')
		}
	}

	if (record.facts.todoTasks) {
		for (const taskId of record.facts.todoTasks) {
			graph.addEdge(relPath, `todo#${taskId}`, 'resolved')
		}
	}

	if (record.facts.kind === 'todo' && record.facts.referencedFiles) {
		for (const ref of record.facts.referencedFiles) {
			if (!ref.includes('/')) continue
			for (const [candPath, candRec] of files.entries()) {
				if (candRec.facts.kind === 'test' || candRec.facts.kind === 'todo') continue
				if (candPath === ref || candPath.endsWith(`/${ref}`)) {
					graph.addEdge(relPath, candPath, 'resolved')
					break
				}
			}
		}
	}

	if (record.facts.autoImportedCalls) {
		for (const callName of record.facts.autoImportedCalls) {
			const targets = autoImportMap.get(callName)
			if (!targets || targets.length === 0) continue
			for (const targetFile of targets) {
				if (targetFile === relPath) continue
				graph.addEdge(relPath, targetFile, 'inferred')
				graph.addEdge(relPath, `${targetFile}#${callName}`, 'inferred')
			}
		}
	}

	if (record.facts.provides) {
		for (const p of record.facts.provides) {
			const key = resolveInjectionKeyName(record, p)
			const hubId = `provide#${key}`
			const hub = ensureProvideHubNode(graph, hubId, key, p.isSymbol)
			const hubMeta = (hub.metadata ??= {})
			const providesList = (hubMeta.provides ??= [])
			providesList.push({ filePath: relPath, line: p.line })
			graph.addEdge(hubId, relPath, p.isSymbol ? 'resolved' : 'inferred')
		}
	}

	if (record.facts.injects) {
		for (const inj of record.facts.injects) {
			const key = resolveInjectionKeyName(record, inj)
			const hubId = `provide#${key}`
			const hub = ensureProvideHubNode(graph, hubId, key, inj.isSymbol)
			const hubMeta = (hub.metadata ??= {})
			const injectsList = (hubMeta.injects ??= [])
			injectsList.push({ filePath: relPath, line: inj.line })
			graph.addEdge(relPath, hubId, inj.isSymbol ? 'resolved' : 'inferred')
		}
	}
}

function runGraphEnrichers(
	graph: IProjectGraph,
	files: Map<string, IFileRecord>,
	enrichers: IWorkspaceEnricher[],
	root: string
): void {
	if (enrichers.length === 0) return
	const stubIndex: IWorkspaceIndex = {
		root,
		files,
		graph,
		externalTypes: new Map(),
		packageVersions: new Map(),
		stats: {
			coldMs: 0,
			warmMs: 0,
			lastSyncedAt: 0,
			syncCount: 0,
			filesIndexed: files.size,
			cached: 0,
			reparsed: 0,
			deleted: 0,
			skipped: {
				gitignore: 0,
				denylist: 0,
				binary: 0,
				oversized: 0,
				extensions: { vue: 0, tsJs: 0, scssCss: 0, sqlPrisma: 0, todoMd: 0, other: 0 }
			},
			memory: { filesBytes: 0, graphBytes: 0, externalTypesBytes: 0, heapUsed: 0, heapTotal: 0, rss: 0 }
		}
	}
	for (const enricher of enrichers) {
		enricher.enrichGraph?.(stubIndex)
	}
}

/**
 * Builds the bidirectional cross-stack graph from Layer 1 file records.
 */
export function buildProjectGraph(
	files: Map<string, IFileRecord>,
	enrichers: IWorkspaceEnricher[] = [],
	root: string = ''
): IProjectGraph {
	const graph = new ProjectGraph()
	const autoImportMap = buildAutoImportMap(files)

	for (const [relPath, record] of files.entries()) {
		emitFileNodes(graph, relPath, record)
	}

	for (const [relPath, record] of files.entries()) {
		emitFileEdges(graph, relPath, record, files, autoImportMap)
	}

	linkTestAndBddEdges(files, graph)
	runGraphEnrichers(graph, files, enrichers, root)

	return graph
}

function addImportResolutionVariants(filePath: string, variants: Set<string>): void {
	variants.add(filePath)
	const stripped = filePath.replace(/\.(?:ts|mts|js|mjs|vue)$/i, '')
	variants.add(stripped)
	if (filePath.endsWith('.ts')) variants.add(`${filePath.slice(0, -3)}.js`)
	if (filePath.endsWith('.mts')) variants.add(`${filePath.slice(0, -4)}.mjs`)
	if (/\/index\.(?:ts|js|vue)$/i.test(filePath)) {
		variants.add(filePath.replace(/\/index\.(?:ts|js|vue)$/i, ''))
	}
}

function extractOwnerFile(nodeId: string): string {
	const hashIdx = nodeId.indexOf('#')
	return hashIdx === -1 ? nodeId : nodeId.slice(0, hashIdx)
}

function collectSeedSignals(
	seedFiles: Set<string>,
	files: Map<string, IFileRecord>,
	graph: ProjectGraph
): {
	importVariants: Set<string>
	autoImportNames: Set<string>
	vueStems: Set<string>
	routeUrls: Set<string>
	hasStepDefSeed: boolean
	hasRouteSeed: boolean
	hasTypeSeed: boolean
	providerFileStems: Set<string>
} {
	const importVariants = new Set<string>()
	const autoImportNames = new Set<string>()
	const vueStems = new Set<string>()
	const routeUrls = new Set<string>()
	const providerFileStems = new Set<string>()
	let hasStepDefSeed = false
	let hasRouteSeed = false
	let hasTypeSeed = false

	for (const f of seedFiles) {
		addImportResolutionVariants(f, importVariants)
		const norm = f.replace(/\\/g, '/')
		if (norm.endsWith('.vue')) {
			vueStems.add(basename(norm, '.vue'))
		}
		if (/\.(?:ts|js)$/i.test(norm)) {
			providerFileStems.add(basename(norm).replace(/\.(?:ts|js)$/i, ''))
		}
		if (/\.(?:steps)\.(?:ts|js|mjs)$/i.test(norm)) {
			hasStepDefSeed = true
		}

		const rec = files.get(f)
		if (rec) {
			if (/(?:^|\/)(?:composables|stores)\//.test(norm)) {
				for (const exp of rec.exports) {
					if (/^use[A-Z]/.test(exp)) autoImportNames.add(exp)
				}
				if (rec.exports.includes('default')) {
					const stem = basename(norm).replace(/\.(ts|js|mjs)$/i, '')
					if (/^use[A-Z]/.test(stem)) autoImportNames.add(stem)
				}
			}
			if (rec.facts.kind === 'vue-page') {
				const pagePath = norm
					.replace(/^.*\/pages\//, '/')
					.replace(/^pages\//, '/')
					.replace(/\/index\.vue$/i, '')
					.replace(/\.vue$/i, '') || '/'
				routeUrls.add(pagePath)
			}
			if (rec.facts.routes && rec.facts.routes.length > 0) {
				hasRouteSeed = true
				for (const r of rec.facts.routes) {
					routeUrls.add(r.path)
				}
			}
			if (rec.facts.types && rec.facts.types.length > 0) {
				hasTypeSeed = true
			}
			if (rec.facts.test?.stepDefinitions && rec.facts.test.stepDefinitions.length > 0) {
				hasStepDefSeed = true
			}
		} else {
			// Deleted seed file: inspect existing graph nodes before removal
			for (const n of graph.findNodesByFile(f)) {
				if (n.kind === 'bdd-step-def') hasStepDefSeed = true
				if (n.kind === 'server-route') hasRouteSeed = true
				if (n.kind === 'interface' || n.kind === 'type' || n.kind === 'class' || n.kind === 'enum') {
					hasTypeSeed = true
				}
			}
		}
	}

	return {
		importVariants,
		autoImportNames,
		vueStems,
		routeUrls,
		hasStepDefSeed,
		hasRouteSeed,
		hasTypeSeed,
		providerFileStems
	}
}

/**
 * Incrementally patches an existing ProjectGraph for modified, renamed, and deleted files.
 * Falls back to a full rebuild only when the delta affects a large fraction of the workspace.
 */
export function patchProjectGraph(
	graph: IProjectGraph,
	files: Map<string, IFileRecord>,
	delta: IGraphPatchDelta,
	enrichers: IWorkspaceEnricher[] = [],
	root: string = ''
): IGraphPatchResult {
	const changedSet = new Set<string>(delta.changedFiles || [])
	const deletedSet = new Set<string>(delta.deletedFiles || [])
	for (const ren of delta.renamedFiles || []) {
		deletedSet.add(ren.from)
		changedSet.add(ren.to)
	}

	if (changedSet.size === 0 && deletedSet.size === 0) {
		return {
			mode: 'incremental',
			patchedFiles: [],
			removedFiles: [],
			graph
		}
	}

	if (!(graph instanceof ProjectGraph)) {
		const rebuilt = buildProjectGraph(files, enrichers, root)
		return {
			mode: 'full-rebuild',
			patchedFiles: Array.from(files.keys()),
			removedFiles: Array.from(deletedSet),
			graph: rebuilt
		}
	}

	const seedFiles = new Set<string>([...changedSet, ...deletedSet])
	const affected = new Set<string>(seedFiles)
	const touchedDbHubs = new Set<string>()
	const touchedProvideHubs = new Set<string>()

	const recordHubNeighbors = (hubId: string) => {
		const hub = graph.getNode(hubId)
		if (!hub) return
		for (const id of hub.usedBy) {
			const owner = extractOwnerFile(id)
			if (files.has(owner)) affected.add(owner)
		}
		for (const id of hub.uses) {
			const owner = extractOwnerFile(id)
			if (files.has(owner)) affected.add(owner)
		}
	}

	// 1. Collect direct dependents and shared hub participants via existing graph edges
	for (const seed of seedFiles) {
		for (const node of graph.findNodesByFile(seed)) {
			if (node.id.startsWith('db#')) {
				touchedDbHubs.add(node.id)
				recordHubNeighbors(node.id)
				continue
			}
			for (const callerId of node.usedBy) {
				if (callerId.startsWith('provide#')) {
					touchedProvideHubs.add(callerId)
					recordHubNeighbors(callerId)
				} else if (callerId.startsWith('db#')) {
					touchedDbHubs.add(callerId)
					recordHubNeighbors(callerId)
				} else {
					const callerFile = extractOwnerFile(callerId)
					if (files.has(callerFile)) affected.add(callerFile)
				}
			}
			for (const targetId of node.uses) {
				if (targetId.startsWith('db#')) {
					touchedDbHubs.add(targetId)
					recordHubNeighbors(targetId)
				} else if (targetId.startsWith('provide#')) {
					touchedProvideHubs.add(targetId)
					recordHubNeighbors(targetId)
				}
			}
		}

		if (seed.endsWith('.vue')) {
			const stem = basename(seed, '.vue')
			recordHubNeighbors(`component#${stem}`)
		}
	}

	// 2. Collect forward-reference files in RAM that could newly link to created/modified seeds
	const signals = collectSeedSignals(seedFiles, files, graph)
	const seedDirStems = Array.from(seedFiles).map(f => ({
		dir: dirname(f),
		stem: basename(f).replace(/\.(?:vue|ts|js|mjs)$/i, '').toLowerCase()
	}))

	for (const [candPath, candRec] of files.entries()) {
		if (affected.has(candPath)) continue

		let matched = false
		for (const imp of candRec.imports) {
			if (imp.resolvedPath && signals.importVariants.has(imp.resolvedPath)) {
				matched = true
				break
			}
		}

		if (!matched && signals.autoImportNames.size > 0 && candRec.facts.autoImportedCalls) {
			for (const call of candRec.facts.autoImportedCalls) {
				if (signals.autoImportNames.has(call)) {
					matched = true
					break
				}
			}
		}

		if (!matched && candRec.facts.kind === 'todo' && candRec.facts.referencedFiles) {
			for (const ref of candRec.facts.referencedFiles) {
				if (!ref.includes('/')) continue
				for (const seed of seedFiles) {
					if (seed === ref || seed.endsWith(`/${ref}`)) {
						matched = true
						break
					}
				}
				if (matched) break
			}
		}

		if (!matched && candRec.facts.kind === 'test' && candRec.facts.test) {
			const tf = candRec.facts.test
			if (signals.hasStepDefSeed && tf.feature) {
				matched = true
			} else if (tf.mountedComponents?.some(c => signals.vueStems.has(c))) {
				matched = true
			} else if (tf.visitedRoutes?.some(r => signals.routeUrls.has(r.split('?')[0].replace(/\/+$/, '') || '/'))) {
				matched = true
			} else if (tf.testKind === 'unit' || tf.testKind === 'e2e') {
				const candDir = dirname(candPath)
				const candStem = basename(candPath).replace(/\.(?:spec|test)\.(?:ts|js|mjs)$/i, '').toLowerCase()
				if (candStem && candStem !== basename(candPath).toLowerCase()) {
					for (const s of seedDirStems) {
						const isSibling =
							s.dir === candDir ||
							candDir === `${s.dir}/__tests__` ||
							(s.dir === '.' && candDir === '__tests__')
						if (isSibling && (s.stem === candStem || candStem.startsWith(`${s.stem}.`))) {
							matched = true
							break
						}
					}
				}
			}
		}

		if (!matched && enrichers.length > 0) {
			if (candRec.facts.providers) {
				for (const p of candRec.facts.providers) {
					if ((signals.hasRouteSeed && p.apiUrl?.url) || (signals.hasTypeSeed && p.genericType)) {
						matched = true
						break
					}
				}
			}
			if (!matched && candRec.facts.componentUsages && signals.providerFileStems.size > 0) {
				for (const u of candRec.facts.componentUsages) {
					if (u.dataProviderBinding && signals.providerFileStems.has(u.dataProviderBinding)) {
						matched = true
						break
					}
				}
			}
		}

		if (matched) {
			affected.add(candPath)
		}
	}

	// 3. Fallback to full rebuild when delta impacts a large fraction of the workspace
	const incrementalLimit = Math.max(50, Math.floor(files.size * 0.5))
	if (files.size > 0 && affected.size > incrementalLimit) {
		const rebuilt = buildProjectGraph(files, enrichers, root)
		return {
			mode: 'full-rebuild',
			patchedFiles: Array.from(files.keys()),
			removedFiles: Array.from(deletedSet),
			graph: rebuilt
		}
	}

	// Ensure any db#* or provide#* hubs touched by newly added affected files are also reset cleanly
	for (const f of affected) {
		for (const node of graph.findNodesByFile(f)) {
			if (node.id.startsWith('db#')) touchedDbHubs.add(node.id)
			for (const u of node.uses) {
				if (u.startsWith('db#')) touchedDbHubs.add(u)
				if (u.startsWith('provide#')) touchedProvideHubs.add(u)
			}
			for (const ub of node.usedBy) {
				if (ub.startsWith('db#')) touchedDbHubs.add(ub)
				if (ub.startsWith('provide#')) touchedProvideHubs.add(ub)
			}
		}
	}

	for (const dbId of touchedDbHubs) {
		recordHubNeighbors(dbId)
		graph.removeNode(dbId)
	}
	for (const provideId of touchedProvideHubs) {
		recordHubNeighbors(provideId)
		graph.removeNode(provideId)
	}

	// 4. Remove all nodes owned by affected/deleted files
	for (const f of affected) {
		for (const node of graph.findNodesByFile(f)) {
			if (!node.id.startsWith('db#')) {
				graph.removeNode(node.id)
			}
		}
		if (graph.getNode(f)) {
			graph.removeNode(f)
		}
	}

	// Prune orphaned non-file nodes (e.g. class#*, token#*, component#*, unknown symbol placeholders)
	for (const [nodeId, node] of Array.from(graph.nodes.entries())) {
		if (!files.has(nodeId) && node.uses.size === 0 && node.usedBy.size === 0) {
			graph.nodes.delete(nodeId)
		}
	}

	// 5. Re-emit affected surviving files in deterministic `files` Map order
	const reemitFiles = Array.from(files.keys()).filter(f => affected.has(f))
	const autoImportMap = buildAutoImportMap(files)

	for (const relPath of reemitFiles) {
		const rec = files.get(relPath)
		if (rec) emitFileNodes(graph, relPath, rec)
	}

	for (const relPath of reemitFiles) {
		const rec = files.get(relPath)
		if (rec) emitFileEdges(graph, relPath, rec, files, autoImportMap)
	}

	linkTestAndBddEdgesForFiles(new Set(reemitFiles), files, graph)
	runGraphEnrichers(graph, files, enrichers, root)

	return {
		mode: 'incremental',
		patchedFiles: reemitFiles,
		removedFiles: Array.from(deletedSet),
		graph
	}
}

