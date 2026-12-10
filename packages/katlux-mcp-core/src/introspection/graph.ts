/**
 * In-memory bidirectional dependency and cross-stack graph (Katlux-agnostic).
 * Keyed by unique symbol keys (${filePath}#${symbolName}) with automatic bidirectional edges (uses <-> usedBy).
 */

import { basename } from 'node:path'
import type { IGraphNode, IProjectGraph, IFileRecord, IProvideInjectFact, IWorkspaceIndex, TConfidence } from './types.js'
import type { IWorkspaceEnricher } from '../plugin/types.js'
import { linkTestAndBddEdges } from './analyzers/testAnalyzer.js'

export class ProjectGraph implements IProjectGraph {
	public nodes = new Map<string, IGraphNode>()

	public addNode(node: IGraphNode): void {
		if (this.nodes.has(node.id)) {
			const existing = this.nodes.get(node.id)!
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

/**
 * Builds the bidirectional cross-stack graph from Layer 1 file records.
 */
export function buildProjectGraph(
	files: Map<string, IFileRecord>,
	enrichers: IWorkspaceEnricher[] = [],
	root: string = ''
): IProjectGraph {
	const graph = new ProjectGraph()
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

	for (const [relPath, record] of files.entries()) {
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

	for (const [relPath, record] of files.entries()) {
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

	linkTestAndBddEdges(files, graph)

	if (enrichers.length > 0) {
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

	return graph
}

