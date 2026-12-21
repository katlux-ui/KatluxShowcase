/**
 * In-memory bidirectional dependency and cross-stack graph (Katlux-agnostic).
 * Keyed by unique symbol keys (${filePath}#${symbolName}) with automatic bidirectional edges (uses <-> usedBy).
 */

import { basename, dirname, posix } from 'node:path'
import type {
	IGraphNode,
	IGraphCallSiteRef,
	IGraphCallerRef,
	IProjectGraph,
	IFileRecord,
	IProvideInjectFact,
	IStyleDiagnostic,
	IStyleRefLocation,
	IWorkspaceIndex,
	IGraphPatchDelta,
	IGraphPatchResult,
	TConfidence
} from './types.js'
import type { IWorkspaceEnricher } from '../plugin/types.js'
import { linkTestAndBddEdges, linkTestAndBddEdgesForFiles } from './analyzers/testAnalyzer.js'
import { matchApiRoute } from './analyzers/routeAnalyzer.js'
import { extractExternalPackageName, isWorkspaceManifestPath } from './scanner/packageManifest.js'
import {
	collectDeclaredAndNamedPackages,
	computePackageDiagnosticsAndCircularImports,
	ensurePackageHubNode,
	prunePackageRefList,
	pushPackageDeclaration,
	pushPackageUsage,
	resolveTargetFilePath
} from './packageAndCycleAnalysis.js'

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
			if (target) {
				target.usedBy.delete(id)
				pruneCallRefList(target, 'callers', id)
				pruneStyleRefList(target, id)
				prunePackageRefList(target, id)
			}
		}
		for (const sourceId of node.usedBy) {
			const source = this.nodes.get(sourceId)
			if (source) {
				source.uses.delete(id)
				pruneCallRefList(source, 'callSites', id)
				pruneStyleRefList(source, id)
				prunePackageRefList(source, id)
			}
		}
		this.nodes.delete(id)
	}

	public removeEdge(sourceId: string, targetId: string): void {
		const source = this.nodes.get(sourceId)
		if (source) {
			source.uses.delete(targetId)
			pruneCallRefList(source, 'callSites', targetId)
		}
		const target = this.nodes.get(targetId)
		if (target) {
			target.usedBy.delete(sourceId)
			pruneCallRefList(target, 'callers', sourceId)
		}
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

function pruneCallRefList(node: IGraphNode, field: 'callers' | 'callSites', idToRemove: string): void {
	if (!node.metadata) return
	if (field === 'callers' && node.metadata.callers) {
		const next = node.metadata.callers.filter(c => c.sourceId !== idToRemove)
		if (next.length > 0) {
			node.metadata.callers = next
		} else {
			delete node.metadata.callers
		}
	} else if (field === 'callSites' && node.metadata.callSites) {
		const next = node.metadata.callSites.filter(cs => cs.targetId !== idToRemove)
		if (next.length > 0) {
			node.metadata.callSites = next
		} else {
			delete node.metadata.callSites
		}
	}
	if (Object.keys(node.metadata).length === 0) {
		node.metadata = undefined
	}
}

function pruneStyleRefList(node: IGraphNode, fileIdToRemove: string): void {
	if (!node.metadata || !node.metadata.styleKind) return
	if (node.metadata.styleDefinedIn) {
		node.metadata.styleDefinedIn = node.metadata.styleDefinedIn.filter(
			ref => ref.filePath !== fileIdToRemove
		)
	}
	if (node.metadata.styleUsedIn) {
		node.metadata.styleUsedIn = node.metadata.styleUsedIn.filter(
			ref => ref.filePath !== fileIdToRemove
		)
	}
}

function ensureStyleHubNode(
	graph: ProjectGraph,
	hubId: string,
	symbolName: string,
	styleKind: 'token' | 'class' | 'scss-var' | 'scss-mixin'
): IGraphNode {
	let node = graph.getNode(hubId)
	if (!node) {
		const nodeKind =
			styleKind === 'token'
				? 'css-token'
				: styleKind === 'class'
					? 'css-class'
					: styleKind
		graph.addNode({
			id: hubId,
			filePath: hubId,
			symbolName,
			kind: nodeKind,
			confidence: 'resolved',
			uses: new Set(),
			usedBy: new Set(),
			metadata: {
				key: symbolName,
				styleKind,
				styleDefinedIn: [],
				styleUsedIn: []
			}
		})
		node = graph.getNode(hubId)!
	} else {
		const meta = (node.metadata ??= {})
		if (!meta.styleKind) meta.styleKind = styleKind
		if (!meta.key) meta.key = symbolName
		if (!meta.styleDefinedIn) meta.styleDefinedIn = []
		if (!meta.styleUsedIn) meta.styleUsedIn = []
	}
	return node
}

function pushStyleRef(list: IStyleRefLocation[], item: IStyleRefLocation): void {
	const exists = list.some(
		x =>
			x.filePath === item.filePath &&
			x.line === item.line &&
			Boolean(x.scoped) === Boolean(item.scoped) &&
			Boolean(x.isDeepOrGlobal) === Boolean(item.isDeepOrGlobal)
	)
	if (exists) return
	list.push(item)
	list.sort((a, b) => a.filePath.localeCompare(b.filePath) || a.line - b.line)
}

function resolveStyleImportPath(
	fromFile: string,
	source: string,
	files: Map<string, IFileRecord>
): string | undefined {
	if (!source || source.startsWith('http://') || source.startsWith('https://') || source.startsWith('data:')) {
		return undefined
	}
	const normFrom = fromFile.replace(/\\/g, '/')
	const fromDir = posix.dirname(normFrom)
	const cleanSource = source.replace(/\\/g, '/')

	const baseCandidates: string[] = []
	if (cleanSource.startsWith('~/') || cleanSource.startsWith('@/')) {
		const stripped = cleanSource.slice(2)
		baseCandidates.push(stripped, `app/${stripped}`, `src/${stripped}`, `assets/${stripped}`)
	} else {
		const joined = fromDir === '.' ? cleanSource : posix.normalize(posix.join(fromDir, cleanSource))
		baseCandidates.push(joined)
	}

	for (const base of baseCandidates) {
		const dir = posix.dirname(base)
		const name = posix.basename(base)
		const partialName = name.startsWith('_') ? name : `_${name}`
		const partialBase = dir === '.' ? partialName : `${dir}/${partialName}`
		const variants = [
			base,
			`${base}.scss`,
			`${base}.css`,
			partialBase,
			`${partialBase}.scss`,
			`${partialBase}.css`,
			`${base}/index.scss`,
			`${base}/_index.scss`,
			`${base}/index.css`
		]
		for (const v of variants) {
			if (files.has(v)) return v
		}
	}
	return undefined
}

function computeStyleDiagnostics(graph: ProjectGraph): void {
	for (const node of graph.nodes.values()) {
		const meta = node.metadata
		if (!meta?.styleKind) continue
		const name = meta.key || node.symbolName || node.id
		const defined = meta.styleDefinedIn || []
		const used = meta.styleUsedIn || []
		const diagnostics: IStyleDiagnostic[] = []

		if (meta.styleKind === 'token') {
			if (defined.length === 0) {
				for (const u of used) {
					if (u.line < 1) continue
					diagnostics.push({
						kind: 'undefined-token',
						name,
						filePath: u.filePath,
						line: u.line,
						message: `Undefined CSS token "${name}" consumed via var() at ${u.filePath}:L${u.line}`
					})
				}
			}
		} else if (meta.styleKind === 'class') {
			const usedByFiles = new Set(used.map(u => u.filePath))
			for (const d of defined) {
				if (d.scoped === true && !d.isDeepOrGlobal && !usedByFiles.has(d.filePath)) {
					diagnostics.push({
						kind: 'unused-scoped-class',
						name,
						filePath: d.filePath,
						line: d.line,
						message: `Unused scoped CSS class ".${name}" defined at ${d.filePath}:L${d.line} with no template or @extend usage`
					})
				}
			}
		} else if (meta.styleKind === 'scss-var') {
			if (defined.length === 0) {
				for (const u of used) {
					diagnostics.push({
						kind: 'undefined-scss-var',
						name,
						filePath: u.filePath,
						line: u.line,
						message: `Undefined SCSS variable "${name}" referenced at ${u.filePath}:L${u.line}`
					})
				}
			}
		} else if (meta.styleKind === 'scss-mixin') {
			if (defined.length === 0) {
				for (const u of used) {
					diagnostics.push({
						kind: 'undefined-mixin',
						name,
						filePath: u.filePath,
						line: u.line,
						message: `Undefined SCSS mixin "@mixin ${name}" included at ${u.filePath}:L${u.line}`
					})
				}
			}
		}

		if (diagnostics.length > 0) {
			diagnostics.sort((a, b) => a.filePath.localeCompare(b.filePath) || a.line - b.line)
			meta.styleDiagnostics = diagnostics
		} else {
			delete meta.styleDiagnostics
		}
	}
}

interface IAutoImportEntry {
	filePath: string
	scopeRoot: string
	isServerOnly: boolean
}

function getScopeRoot(normPath: string): string {
	const m = normPath.match(/^(apps\/[^/]+\/|packages\/[^/]+\/)/)
	return m ? m[1] : ''
}

function extractAutoImportSymbols(candPath: string, candRec: IFileRecord): {
	symbols: string[]
	scopeRoot: string
	isServerOnly: boolean
} | null {
	if (
		candRec.facts.kind === 'test' ||
		candRec.facts.kind === 'todo' ||
		candRec.facts.kind === 'type-declaration' ||
		candRec.facts.kind === 'locale'
	) {
		return null
	}
	const norm = candPath.replace(/\\/g, '/')
	const isComposableOrStore = /(?:^|\/)(?:composables|stores)\//.test(norm)
	const isUtils = /(?:^|\/)utils\//.test(norm)
	if (!isComposableOrStore && !isUtils) return null

	const typeOnlyNames = new Set<string>()
	const runtimeDeclNames = new Set<string>()
	if (candRec.facts.types) {
		for (const t of candRec.facts.types) {
			if (t.kind === 'interface' || t.kind === 'type') typeOnlyNames.add(t.name)
			else runtimeDeclNames.add(t.name)
		}
	}

	const symbols: string[] = []
	const register = (name: string) => {
		if (!name || name === 'default') return
		if (isComposableOrStore && !isUtils && !/^use[A-Z]/.test(name)) return
		if (!/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(name)) return
		if (typeOnlyNames.has(name) && !runtimeDeclNames.has(name)) return
		if (!symbols.includes(name)) symbols.push(name)
	}

	for (const exp of candRec.exports) {
		register(exp)
	}
	if (candRec.exports.includes('default')) {
		const stem = basename(norm).replace(/\.(ts|mts|js|mjs)$/i, '')
		if (stem && stem !== 'index') {
			register(stem)
		}
	}

	if (symbols.length === 0) return null
	return {
		symbols,
		scopeRoot: getScopeRoot(norm),
		isServerOnly: /(?:^|\/)server\/utils\//.test(norm)
	}
}

function doesAutoImportMatchCaller(entry: IAutoImportEntry, callerRelPath: string): boolean {
	if (entry.filePath === callerRelPath) return false
	const callerNorm = callerRelPath.replace(/\\/g, '/')
	const callerScopeRoot = getScopeRoot(callerNorm)
	if (entry.scopeRoot !== callerScopeRoot) return false
	if (entry.isServerOnly && !/(?:^|\/)server\//.test(callerNorm)) return false
	return true
}

function buildAutoImportMap(files: Map<string, IFileRecord>): Map<string, IAutoImportEntry[]> {
	const autoImportMap = new Map<string, IAutoImportEntry[]>()

	for (const [candPath, candRec] of files.entries()) {
		const info = extractAutoImportSymbols(candPath, candRec)
		if (!info) continue
		for (const name of info.symbols) {
			let list = autoImportMap.get(name)
			if (!list) {
				list = []
				autoImportMap.set(name, list)
			}
			if (!list.some(e => e.filePath === candPath)) {
				list.push({
					filePath: candPath,
					scopeRoot: info.scopeRoot,
					isServerOnly: info.isServerOnly
				})
			}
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

	if (isWorkspaceManifestPath(relPath) && record.facts.packageManifest) {
		const m = record.facts.packageManifest
		const allDeps = [...m.dependencies, ...m.devDependencies, ...m.peerDependencies]
		for (const dep of allDeps) {
			const hub = ensurePackageHubNode(graph, dep.name)
			pushPackageDeclaration(hub.metadata!.packageDeclarations!, {
				manifestPath: relPath,
				...(m.name ? { packageName: m.name } : {}),
				kind: dep.kind,
				versionRange: dep.versionRange,
				...(dep.line !== undefined ? { line: dep.line } : {})
			})
			graph.addEdge(hub.id, relPath, 'resolved')
		}
	}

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

			if (t.kind === 'class' && t.members) {
				for (const m of t.members) {
					if (!m.signature || !m.lineStart || !m.lineEnd) continue
					const methodId = `${relPath}#${t.name}.${m.name}`
					graph.addNode({
						id: methodId,
						filePath: relPath,
						symbolName: `${t.name}.${m.name}`,
						kind: 'method',
						confidence: 'resolved',
						uses: new Set(),
						usedBy: new Set(),
						metadata: {
							lineStart: m.lineStart,
							lineEnd: m.lineEnd,
							signature: m.signature,
							deprecated: m.deprecated
						}
					})
					graph.addEdge(typeId, methodId, 'resolved')
				}
			}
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
			if (alt.tableName && alt.direction !== 'down') {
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
				const matchingRoutes =
					record.facts.routes.length > 1 && q.line
						? record.facts.routes.filter(
								r => r.lineStart !== undefined && r.lineEnd !== undefined && q.line >= r.lineStart && q.line <= r.lineEnd
							)
						: record.facts.routes
				const targetRoutes = matchingRoutes.length > 0 ? matchingRoutes : record.facts.routes
				for (const r of targetRoutes) {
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
					framework: r.framework,
					lineStart: r.lineStart,
					lineEnd: r.lineEnd,
					usesDataFilter: r.usesDataFilter,
					filterImports: r.filterImports,
					contract: r.contract
				}
			})
			graph.addEdge(relPath, routeId, 'resolved')
		}
	}
}

function resolveCanonicalSymbolTarget(
	targetPath: string,
	symbolName: string,
	files: Map<string, IFileRecord>,
	visited: Set<string> = new Set()
): { filePath: string; symbolName: string } {
	const visitKey = `${targetPath}#${symbolName}`
	if (visited.has(visitKey) || visited.size >= 5) {
		return { filePath: targetPath, symbolName }
	}
	visited.add(visitKey)

	const targetRec = files.get(targetPath)
	if (!targetRec) return { filePath: targetPath, symbolName }

	let resolvedSym = symbolName
	if (resolvedSym === 'default') {
		const hasDefault = targetRec.facts.types?.some(t => t.name === 'default')
		if (!hasDefault && targetRec.facts.types) {
			const runtimeDecls = targetRec.facts.types.filter(t => t.kind === 'function' || t.kind === 'class')
			if (runtimeDecls.length === 1) {
				resolvedSym = runtimeDecls[0].name
			} else {
				const stem = basename(targetPath).replace(/\.(ts|mts|js|mjs|vue)$/i, '')
				const stemMatch = runtimeDecls.find(t => t.name === stem)
				if (stemMatch) resolvedSym = stemMatch.name
			}
		}
	}

	const definesLocally = Boolean(
		targetRec.facts.types?.some(t => t.name === resolvedSym) ||
		targetRec.facts.providers?.some(p => p.name === resolvedSym)
	)
	if (definesLocally) {
		return { filePath: targetPath, symbolName: resolvedSym }
	}

	// Follow named or wildcard re-exports through barrel facades
	for (const imp of targetRec.imports) {
		if (!imp.resolvedPath) continue
		const nextFile = resolveTargetFilePath(imp.resolvedPath, files)
		if (!nextFile) continue

		const namedSpec = imp.specifiers.find(s => s.local === resolvedSym)
		if (namedSpec && targetRec.exports.includes(resolvedSym)) {
			return resolveCanonicalSymbolTarget(nextFile, namedSpec.imported, files, visited)
		}

		const starSpec = imp.specifiers.find(s => s.imported === '*' && s.local === '*')
		if (starSpec) {
			const nextRec = files.get(nextFile)
			if (
				nextRec &&
				(nextRec.exports.includes(resolvedSym) || nextRec.facts.types?.some(t => t.name === resolvedSym))
			) {
				return resolveCanonicalSymbolTarget(nextFile, resolvedSym, files, visited)
			}
		}
	}

	return { filePath: targetPath, symbolName: resolvedSym }
}

function pushSortedCallSite(list: IGraphCallSiteRef[], item: IGraphCallSiteRef): void {
	if (list.some(x => x.targetId === item.targetId && x.lineStart === item.lineStart && x.lineEnd === item.lineEnd)) {
		return
	}
	list.push(item)
	list.sort((a, b) => a.targetId.localeCompare(b.targetId) || a.lineStart - b.lineStart || a.lineEnd - b.lineEnd)
}

function pushSortedCaller(list: IGraphCallerRef[], item: IGraphCallerRef): void {
	if (list.some(x => x.sourceId === item.sourceId && x.lineStart === item.lineStart && x.lineEnd === item.lineEnd)) {
		return
	}
	list.push(item)
	list.sort((a, b) => a.sourceId.localeCompare(b.sourceId) || a.lineStart - b.lineStart || a.lineEnd - b.lineEnd)
}

function recordCallSiteEdge(
	graph: ProjectGraph,
	sourceId: string,
	targetId: string,
	lineStart: number,
	lineEnd: number,
	confidence: TConfidence
): void {
	if (!sourceId || !targetId || sourceId === targetId) return
	graph.addEdge(sourceId, targetId, confidence)

	const sourceNode = graph.getNode(sourceId)
	if (sourceNode) {
		const meta = (sourceNode.metadata ??= {})
		const callSites = (meta.callSites ??= [])
		pushSortedCallSite(callSites, { targetId, lineStart, lineEnd })
	}

	const targetNode = graph.getNode(targetId)
	if (targetNode) {
		const meta = (targetNode.metadata ??= {})
		const callers = (meta.callers ??= [])
		pushSortedCaller(callers, { sourceId, lineStart, lineEnd })
	}

	const sourceFile = extractOwnerFile(sourceId)
	const targetFile = extractOwnerFile(targetId)
	if (sourceFile && targetFile && sourceFile !== targetFile) {
		graph.addEdge(sourceFile, targetFile, confidence)
	}
}

interface IIndexedRouteRef {
	path: string
	method?: string
	filePath: string
	lineStart?: number
	lineEnd?: number
	scopeRoot: string
}

function buildRoutesList(files: Map<string, IFileRecord>): IIndexedRouteRef[] {
	const allRoutes: IIndexedRouteRef[] = []
	for (const [filePath, rec] of files.entries()) {
		if (rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue
		if (!rec.facts.routes || rec.facts.routes.length === 0) continue
		const scopeRoot = getScopeRoot(filePath.replace(/\\/g, '/'))
		for (const r of rec.facts.routes) {
			allRoutes.push({
				path: r.path,
				method: r.method,
				filePath,
				lineStart: r.lineStart,
				lineEnd: r.lineEnd,
				scopeRoot
			})
		}
	}
	return allRoutes
}

function emitFileEdges(
	graph: ProjectGraph,
	relPath: string,
	record: IFileRecord,
	files: Map<string, IFileRecord>,
	autoImportMap: Map<string, IAutoImportEntry[]>,
	allRoutes: IIndexedRouteRef[],
	workspaceDeclaredPackages: Set<string> = new Set()
): void {
	const importedByLocal = new Map<string, { targetPath: string; imported: string }>()
	const namespaceByLocal = new Map<string, string>()

	for (const imp of record.imports) {
		const targetPath = imp.resolvedPath ? resolveTargetFilePath(imp.resolvedPath, files) : undefined
		if (targetPath && files.has(targetPath)) {
			graph.addEdge(relPath, targetPath, 'resolved')
			for (const spec of imp.specifiers) {
				const sourceSymbolId = `${relPath}#${spec.local}`
				const targetSymbolId = `${targetPath}#${spec.imported}`
				graph.addEdge(sourceSymbolId, targetSymbolId, 'resolved')
				if (spec.imported === '*' && spec.local !== '*') {
					namespaceByLocal.set(spec.local, targetPath)
				} else if (spec.local !== '*') {
					importedByLocal.set(spec.local, { targetPath, imported: spec.imported })
				}
			}
		}

		if (record.facts.kind !== 'todo' && !isWorkspaceManifestPath(relPath)) {
			const pkgName = extractExternalPackageName(imp.source)
			if (pkgName && (!targetPath || workspaceDeclaredPackages.has(pkgName))) {
				const hub = ensurePackageHubNode(graph, pkgName)
				const specNames = imp.specifiers.map(s => s.imported || s.local)
				pushPackageUsage(hub.metadata!.packageUsedIn!, relPath, specNames, imp.isTypeOnly)
				graph.addEdge(relPath, hub.id, 'resolved')
			}
		}
	}

	if (record.facts.routes && record.facts.routes.length > 0) {
		for (const r of record.facts.routes) {
			const routeId = `${relPath}#route:${r.method || 'ALL'}:${r.path}`
			for (const imp of record.imports) {
				const targetPath = imp.resolvedPath ? resolveTargetFilePath(imp.resolvedPath, files) : undefined
				if (targetPath) {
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

	if (
		record.facts.httpCalls &&
		record.facts.httpCalls.length > 0 &&
		record.facts.kind !== 'test' &&
		record.facts.kind !== 'todo' &&
		allRoutes.length > 0
	) {
		const callerScopeRoot = getScopeRoot(relPath.replace(/\\/g, '/'))
		const scopedRoutes = callerScopeRoot ? allRoutes.filter(r => r.scopeRoot === callerScopeRoot) : allRoutes

		for (const hc of record.facts.httpCalls) {
			let routeMatch =
				scopedRoutes.length > 0 ? matchApiRoute(hc.url, scopedRoutes, hc.method) : {}
			if (!routeMatch.matched && (!routeMatch.candidates || routeMatch.candidates.length === 0)) {
				routeMatch = matchApiRoute(hc.url, allRoutes, hc.method)
			}

			const candidateCallerId = hc.callerName ? `${relPath}#${hc.callerName}` : relPath
			const callerId = graph.getNode(candidateCallerId) ? candidateCallerId : relPath
			const confidence: TConfidence = hc.isDynamic ? 'inferred' : 'resolved'

			if (routeMatch.matched) {
				const allMatched = routeMatch.allMatched || [routeMatch.matched]
				let targetsToLink = allMatched
				if (!hc.method) {
					const defaultGetTargets = allMatched.filter(m => !m.method || m.method.toUpperCase() === 'GET')
					targetsToLink = defaultGetTargets.length > 0 ? defaultGetTargets : [routeMatch.matched]
				}
				for (const m of targetsToLink) {
					const routeId = `${m.filePath}#route:${m.method || 'ALL'}:${m.path}`
					recordCallSiteEdge(graph, callerId, routeId, hc.lineStart, hc.lineEnd, confidence)
				}
			} else if (hc.isDynamic && routeMatch.candidates && routeMatch.candidates.length > 0 && routeMatch.candidates.length <= 5) {
				const candSet = new Set(routeMatch.candidates)
				for (const r of allRoutes) {
					if (!candSet.has(r.filePath)) continue
					if (hc.method && r.method && r.method.toUpperCase() !== hc.method.toUpperCase()) continue
					const routeId = `${r.filePath}#route:${r.method || 'ALL'}:${r.path}`
					recordCallSiteEdge(graph, callerId, routeId, hc.lineStart, hc.lineEnd, 'dynamic')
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

	const styleFact = record.facts.styles
	if (styleFact) {
		const styleImports = new Set<string>(styleFact.importedFiles || [])
		if (record.facts.styleBlocks) {
			for (const sb of record.facts.styleBlocks) {
				for (const imp of sb.importedFiles || []) styleImports.add(imp)
			}
		}
		for (const impSource of styleImports) {
			const targetStylePath = resolveStyleImportPath(relPath, impSource, files)
			if (targetStylePath && targetStylePath !== relPath) {
				graph.addEdge(relPath, targetStylePath, 'resolved')
			}
		}

		const coveredClasses = new Set<string>()
		if (styleFact.definedClasses) {
			for (const loc of styleFact.definedClasses) {
				coveredClasses.add(loc.name)
				const hubId = `class#${loc.name}`
				const hub = ensureStyleHubNode(graph, hubId, loc.name, 'class')
				pushStyleRef(hub.metadata!.styleDefinedIn!, {
					filePath: relPath,
					line: loc.line,
					...(loc.scoped !== undefined ? { scoped: loc.scoped } : {}),
					...(loc.isDeepOrGlobal ? { isDeepOrGlobal: loc.isDeepOrGlobal } : {})
				})
				graph.addEdge(hubId, relPath, 'resolved')
			}
		}
		if (styleFact.usedClasses) {
			for (const loc of styleFact.usedClasses) {
				coveredClasses.add(loc.name)
				const hubId = `class#${loc.name}`
				const hub = ensureStyleHubNode(graph, hubId, loc.name, 'class')
				pushStyleRef(hub.metadata!.styleUsedIn!, { filePath: relPath, line: loc.line })
				graph.addEdge(relPath, hubId, 'resolved')
			}
		}
		if (styleFact.classes) {
			for (const cls of styleFact.classes) {
				if (coveredClasses.has(cls)) continue
				const hubId = `class#${cls}`
				ensureStyleHubNode(graph, hubId, cls, 'class')
				graph.addEdge(relPath, hubId, 'resolved')
			}
		}

		const coveredTokens = new Set<string>()
		if (styleFact.definedTokens) {
			for (const loc of styleFact.definedTokens) {
				coveredTokens.add(loc.name)
				const hubId = `token#${loc.name}`
				const hub = ensureStyleHubNode(graph, hubId, loc.name, 'token')
				pushStyleRef(hub.metadata!.styleDefinedIn!, { filePath: relPath, line: loc.line })
				graph.addEdge(hubId, relPath, 'resolved')
			}
		}
		if (styleFact.usedTokens) {
			for (const loc of styleFact.usedTokens) {
				coveredTokens.add(loc.name)
				const hubId = `token#${loc.name}`
				const hub = ensureStyleHubNode(graph, hubId, loc.name, 'token')
				pushStyleRef(hub.metadata!.styleUsedIn!, { filePath: relPath, line: loc.line })
				graph.addEdge(relPath, hubId, 'resolved')
			}
		}
		if (styleFact.tokens) {
			for (const token of styleFact.tokens) {
				if (coveredTokens.has(token)) continue
				const hubId = `token#${token}`
				const hub = ensureStyleHubNode(graph, hubId, token, 'token')
				pushStyleRef(hub.metadata!.styleUsedIn!, { filePath: relPath, line: 0 })
				graph.addEdge(relPath, hubId, 'resolved')
			}
		}

		if (styleFact.definedScssVars) {
			for (const loc of styleFact.definedScssVars) {
				const hubId = `scss-var#${loc.name}`
				const hub = ensureStyleHubNode(graph, hubId, loc.name, 'scss-var')
				pushStyleRef(hub.metadata!.styleDefinedIn!, { filePath: relPath, line: loc.line })
				graph.addEdge(hubId, relPath, 'resolved')
			}
		}
		if (styleFact.usedScssVars) {
			for (const loc of styleFact.usedScssVars) {
				const hubId = `scss-var#${loc.name}`
				const hub = ensureStyleHubNode(graph, hubId, loc.name, 'scss-var')
				pushStyleRef(hub.metadata!.styleUsedIn!, { filePath: relPath, line: loc.line })
				graph.addEdge(relPath, hubId, 'resolved')
			}
		}

		if (styleFact.definedMixins) {
			for (const loc of styleFact.definedMixins) {
				const hubId = `scss-mixin#${loc.name}`
				const hub = ensureStyleHubNode(graph, hubId, loc.name, 'scss-mixin')
				pushStyleRef(hub.metadata!.styleDefinedIn!, { filePath: relPath, line: loc.line })
				graph.addEdge(hubId, relPath, 'resolved')
			}
		}
		if (styleFact.usedMixins) {
			for (const loc of styleFact.usedMixins) {
				const hubId = `scss-mixin#${loc.name}`
				const hub = ensureStyleHubNode(graph, hubId, loc.name, 'scss-mixin')
				pushStyleRef(hub.metadata!.styleUsedIn!, { filePath: relPath, line: loc.line })
				graph.addEdge(relPath, hubId, 'resolved')
			}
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
			for (const entry of targets) {
				if (!doesAutoImportMatchCaller(entry, relPath)) continue
				graph.addEdge(relPath, entry.filePath, 'inferred')
				graph.addEdge(relPath, `${entry.filePath}#${callName}`, 'inferred')
			}
		}
	}

	if (record.facts.callSites && record.facts.callSites.length > 0) {
		const declaredLocalNames = new Set<string>(record.exports)
		const localCallableNames = new Set<string>()
		const localClassMap = new Map<string, Set<string>>()
		if (record.facts.types) {
			for (const t of record.facts.types) {
				declaredLocalNames.add(t.name)
				if (t.kind === 'function' || t.kind === 'class' || t.kind === 'computed') {
					localCallableNames.add(t.name)
				}
				if (t.kind === 'class') {
					const methodNames = new Set<string>()
					for (const m of t.members || []) {
						if (m.signature) methodNames.add(m.name)
					}
					localClassMap.set(t.name, methodNames)
				}
			}
		}

		for (const cs of record.facts.callSites) {
			const callerId = cs.callerName ? `${relPath}#${cs.callerName}` : relPath

			if (!cs.receiver) {
				const impTarget = importedByLocal.get(cs.callee)
				if (impTarget) {
					const canon = resolveCanonicalSymbolTarget(impTarget.targetPath, impTarget.imported, files)
					recordCallSiteEdge(
						graph,
						callerId,
						`${canon.filePath}#${canon.symbolName}`,
						cs.lineStart,
						cs.lineEnd,
						'resolved'
					)
					continue
				}

				if (localCallableNames.has(cs.callee)) {
					recordCallSiteEdge(
						graph,
						callerId,
						`${relPath}#${cs.callee}`,
						cs.lineStart,
						cs.lineEnd,
						'resolved'
					)
					continue
				}

				if (!declaredLocalNames.has(cs.callee) && !namespaceByLocal.has(cs.callee)) {
					const autoTargets = autoImportMap.get(cs.callee)
					if (autoTargets) {
						for (const entry of autoTargets) {
							if (!doesAutoImportMatchCaller(entry, relPath)) continue
							recordCallSiteEdge(
								graph,
								callerId,
								`${entry.filePath}#${cs.callee}`,
								cs.lineStart,
								cs.lineEnd,
								'inferred'
							)
						}
					}
				}
				continue
			}

			// Member call site: receiver.callee(...)
			if (cs.receiver === 'this') {
				if (cs.callerClass && localClassMap.get(cs.callerClass)?.has(cs.callee)) {
					recordCallSiteEdge(
						graph,
						callerId,
						`${relPath}#${cs.callerClass}.${cs.callee}`,
						cs.lineStart,
						cs.lineEnd,
						'resolved'
					)
				}
				continue
			}

			const nsTargetPath = namespaceByLocal.get(cs.receiver)
			if (nsTargetPath) {
				const canon = resolveCanonicalSymbolTarget(nsTargetPath, cs.callee, files)
				recordCallSiteEdge(
					graph,
					callerId,
					`${canon.filePath}#${canon.symbolName}`,
					cs.lineStart,
					cs.lineEnd,
					'resolved'
				)
				continue
			}

			const className = cs.receiver.startsWith('new:')
				? cs.receiver.slice(4)
				: (record.facts.receiverTypes?.[cs.receiver] ?? cs.receiver)

			if (localClassMap.get(className)?.has(cs.callee)) {
				recordCallSiteEdge(
					graph,
					callerId,
					`${relPath}#${className}.${cs.callee}`,
					cs.lineStart,
					cs.lineEnd,
					'resolved'
				)
				continue
			}

			const impClass = importedByLocal.get(className)
			if (impClass) {
				const canon = resolveCanonicalSymbolTarget(impClass.targetPath, impClass.imported, files)
				const canonRec = files.get(canon.filePath)
				const targetClassFact = canonRec?.facts.types?.find(
					t => t.kind === 'class' && t.name === canon.symbolName
				)
				if (targetClassFact?.members?.some(m => m.signature && m.name === cs.callee)) {
					recordCallSiteEdge(
						graph,
						callerId,
						`${canon.filePath}#${canon.symbolName}.${cs.callee}`,
						cs.lineStart,
						cs.lineEnd,
						'resolved'
					)
				}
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
	const allRoutes = buildRoutesList(files)
	const workspaceDeclaredPackages = collectDeclaredAndNamedPackages(files)

	for (const [relPath, record] of files.entries()) {
		emitFileNodes(graph, relPath, record)
	}

	for (const [relPath, record] of files.entries()) {
		emitFileEdges(graph, relPath, record, files, autoImportMap, allRoutes, workspaceDeclaredPackages)
	}

	linkTestAndBddEdges(files, graph)
	computeStyleDiagnostics(graph)
	computePackageDiagnosticsAndCircularImports(graph, files)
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
	hasStyleSeed: boolean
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
	let hasStyleSeed = false

	for (const f of seedFiles) {
		addImportResolutionVariants(f, importVariants)
		const norm = f.replace(/\\/g, '/')
		if (norm.endsWith('.css') || norm.endsWith('.scss')) {
			hasStyleSeed = true
		}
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
			const autoInfo = extractAutoImportSymbols(f, rec)
			if (autoInfo) {
				for (const sym of autoInfo.symbols) autoImportNames.add(sym)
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
		hasStyleSeed,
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

		if (!matched && signals.autoImportNames.size > 0) {
			if (candRec.facts.autoImportedCalls?.some(call => signals.autoImportNames.has(call))) {
				matched = true
			} else if (
				candRec.facts.callSites?.some(cs => !cs.receiver && signals.autoImportNames.has(cs.callee))
			) {
				matched = true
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

		if (!matched && signals.hasRouteSeed && candRec.facts.httpCalls && candRec.facts.httpCalls.length > 0) {
			matched = true
		}

		if (!matched && signals.hasStyleSeed && candRec.facts.styles) {
			const styleImps = [
				...(candRec.facts.styles.importedFiles || []),
				...(candRec.facts.styleBlocks?.flatMap(b => b.importedFiles || []) || [])
			]
			for (const imp of styleImps) {
				const resolved = resolveStyleImportPath(candPath, imp, files)
				if (resolved && seedFiles.has(resolved)) {
					matched = true
					break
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
	const allRoutes = buildRoutesList(files)
	const workspaceDeclaredPackages = collectDeclaredAndNamedPackages(files)

	for (const relPath of reemitFiles) {
		const rec = files.get(relPath)
		if (rec) emitFileNodes(graph, relPath, rec)
	}

	for (const relPath of reemitFiles) {
		const rec = files.get(relPath)
		if (rec) emitFileEdges(graph, relPath, rec, files, autoImportMap, allRoutes, workspaceDeclaredPackages)
	}

	linkTestAndBddEdgesForFiles(new Set(reemitFiles), files, graph)
	computeStyleDiagnostics(graph)
	computePackageDiagnosticsAndCircularImports(graph, files)
	runGraphEnrichers(graph, files, enrichers, root)

	return {
		mode: 'incremental',
		patchedFiles: reemitFiles,
		removedFiles: Array.from(deletedSet),
		graph
	}
}

