/**
 * In-memory bidirectional dependency and cross-stack graph.
 * Keyed by unique symbol keys (${filePath}#${symbolName}) with automatic bidirectional edges (uses <-> usedBy).
 */

import type { IGraphNode, IProjectGraph, IFileRecord, TConfidence, IRouteFact } from './types.js'
import { matchApiRoute } from './analyzers/routeAnalyzer.js'

export class ProjectGraph implements IProjectGraph {
	public nodes = new Map<string, IGraphNode>()

	public addNode(node: IGraphNode): void {
		if (this.nodes.has(node.id)) {
			const existing = this.nodes.get(node.id)!
			// Merge uses and usedBy sets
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

/**
 * Builds the bidirectional cross-stack graph from the Layer 1 file records.
 */
export function buildProjectGraph(files: Map<string, IFileRecord>): IProjectGraph {
	const graph = new ProjectGraph()

	// 1. First pass: Register all files and their declared symbols as nodes
	for (const [relPath, record] of files.entries()) {
		// File node
		graph.addNode({
			id: relPath,
			filePath: relPath,
			kind: record.facts.kind,
			confidence: 'resolved',
			uses: new Set(),
			usedBy: new Set()
		})

		// Exported symbol nodes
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

		// Explicit types declared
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
				// Generic symbol lookup node
				graph.addEdge(`type#${t.name}`, typeId, 'resolved')
			}
		}

		// Database schemas and models declared (ORM, Prisma, SQL, NoSQL)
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

		// Database alterations from SQL migrations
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

		// Seed data counts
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

		// Embedded SQL & NoSQL queries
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

		// Providers declared
		if (record.facts.providers) {
			for (const p of record.facts.providers) {
				const providerId = `${relPath}#${p.name}`
				graph.addNode({
					id: providerId,
					filePath: relPath,
					symbolName: p.name,
					kind: 'provider',
					confidence: 'resolved',
					uses: new Set(),
					usedBy: new Set(),
					metadata: { type: p.type, options: p.options, lineStart: p.lineStart, lineEnd: p.lineEnd }
				})
				graph.addEdge(relPath, providerId, 'resolved')
			}
		}

		// Server routes declared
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

	// Collect all declared server routes for API route matching
	const allRoutes: Array<{ path: string; method?: string; filePath: string; lineStart?: number; lineEnd?: number }> = []
	for (const [relPath, record] of files.entries()) {
		if (record.facts.routes) {
			for (const r of record.facts.routes) {
				allRoutes.push({
					path: r.path,
					method: r.method,
					filePath: relPath,
					lineStart: r.lineStart,
					lineEnd: r.lineEnd
				})
			}
		}
	}

	// 2. Second pass: Wire up import edges, provider routes, component usages, tokens, and todo tasks
	for (const [relPath, record] of files.entries()) {
		// Import dependencies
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
					// File -> File edge
					graph.addEdge(relPath, targetPath, 'resolved')

					// Symbol -> Symbol edges
					for (const spec of imp.specifiers) {
						const sourceSymbolId = `${relPath}#${spec.local}`
						const targetSymbolId = `${targetPath}#${spec.imported}`
						graph.addEdge(sourceSymbolId, targetSymbolId, 'resolved')
					}
				}
			}
		}

		// Provider -> API Route linking
		if (record.facts.providers) {
			for (const p of record.facts.providers) {
				const providerId = `${relPath}#${p.name}`
				if (p.apiUrl?.url) {
					const routeMatch = matchApiRoute(p.apiUrl.url, allRoutes)
					if (routeMatch.matched) {
						p.apiUrl.confidence = 'resolved'
						p.apiUrl.routeFilePath = routeMatch.matched.filePath
						p.apiUrl.routeLineStart = routeMatch.matched.lineStart
						p.apiUrl.routeLineEnd = routeMatch.matched.lineEnd
						if (routeMatch.allMatched && routeMatch.allMatched.length > 1) {
							p.apiUrl.candidates = routeMatch.allMatched.map(m => m.filePath)
						}
						for (const m of routeMatch.allMatched || [routeMatch.matched]) {
							const routeId = `${m.filePath}#route:${m.method || 'ALL'}:${m.path}`
							graph.addEdge(providerId, routeId, 'resolved')
							// File-level edge between provider file and route file
							graph.addEdge(relPath, m.filePath, 'resolved')
						}
					} else if (routeMatch.candidates && routeMatch.candidates.length > 0) {
						p.apiUrl.confidence = 'dynamic'
						p.apiUrl.candidates = routeMatch.candidates
					}
				}

				// Provider generic type linking: new CAPIFlatServerDataProvider<IOrderRow>()
				if (p.genericType) {
					graph.addEdge(providerId, `type#${p.genericType}`, 'resolved')
					graph.addEdge(relPath, `type#${p.genericType}`, 'resolved')
					for (const [candFile, candRec] of files.entries()) {
						const matchingType = candRec.facts.types?.find(t => t.name === p.genericType)
						if (matchingType) {
							matchingType.isKatluxConnected = true
							if (!matchingType.connectedReasons) matchingType.connectedReasons = []
							matchingType.connectedReasons.push(`Provider generic in ${relPath}`)
							graph.addEdge(providerId, `${candFile}#${p.genericType}`, 'resolved')
							graph.addEdge(relPath, candFile, 'resolved')
							break
						}
					}
				}
			}
		}

		// Server Route -> Database Schema & Service Class linking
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
								const svcType = targetRec?.facts.types?.find(t => t.name === spec.imported)
								if (svcType) {
									svcType.isKatluxConnected = true
									if (!svcType.connectedReasons) svcType.connectedReasons = []
									svcType.connectedReasons.push(`Service imported by route ${relPath}`)
								}
							}
						}
					}
				}
			}
		}

		// Katlux K* component bindings & usages
		if (record.facts.katluxComponents) {
			for (const kComp of record.facts.katluxComponents) {
				const targetId = `katlux#${kComp}`
				graph.addEdge(relPath, targetId, 'resolved')
			}
			for (const imp of record.imports) {
				if (imp.resolvedPath) {
					let targetPath = imp.resolvedPath
					for (const ext of ['', '.ts', '.js', '.mjs']) {
						if (files.has(`${targetPath}${ext}`)) {
							targetPath = `${targetPath}${ext}`
							break
						}
					}
					const targetRec = files.get(targetPath)
					if (targetRec?.facts.types) {
						for (const t of targetRec.facts.types) {
							if (imp.specifiers.some(s => s.imported === t.name)) {
								t.isKatluxConnected = true
								if (!t.connectedReasons) t.connectedReasons = []
								t.connectedReasons.push(`Imported by ${relPath} using ${record.facts.katluxComponents?.join(', ')}`)
							}
						}
					}
				}
			}
		}

		// Detailed component usages (props, slots, events, dataProvider bindings)
		if (record.facts.componentUsages) {
			for (const usage of record.facts.componentUsages) {
				if (usage.isKatlux) {
					graph.addEdge(relPath, `katlux#${usage.name}`, 'resolved')
				} else {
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

				// DataProvider binding from component attribute
				if (usage.dataProviderBinding) {
					const bindingName = usage.dataProviderBinding
					let boundProviderId = `${relPath}#${bindingName}`

					// Check if provider is declared in same file
					const inSameFile = record.facts.providers?.some(p => p.name === bindingName)
					if (inSameFile) {
						graph.addEdge(relPath, boundProviderId, 'resolved')
					} else {
						// Check if imported from another file
						let imported = false
						for (const imp of record.imports) {
							const spec = imp.specifiers.find(s => s.local === bindingName)
							if (spec && imp.resolvedPath) {
								let resolvedFile = imp.resolvedPath
								for (const ext of ['', '.ts', '.js', '.mjs', '.vue']) {
									if (files.has(`${resolvedFile}${ext}`)) {
										resolvedFile = `${resolvedFile}${ext}`
										break
									}
								}
								boundProviderId = `${resolvedFile}#${spec.imported}`
								graph.addEdge(relPath, boundProviderId, 'resolved')
								graph.addEdge(relPath, resolvedFile, 'resolved')
								imported = true
								break
							}
						}

						// If auto-imported composable matched by name
						if (!imported) {
							for (const cand of files.keys()) {
								if (cand.endsWith(`/${bindingName}.ts`) || cand.endsWith(`/${bindingName}.js`)) {
									graph.addEdge(relPath, cand, 'inferred')
									break
								}
							}
						}
					}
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

		// CSS Classes
		if (record.facts.styles?.classes) {
			for (const cls of record.facts.styles.classes) {
				graph.addEdge(relPath, `class#${cls}`, 'resolved')
			}
		}

		// CSS Tokens
		if (record.facts.styles?.tokens) {
			for (const token of record.facts.styles.tokens) {
				graph.addEdge(relPath, `token#${token}`, 'resolved')
			}
		}

		// Linked TODO tasks
		if (record.facts.todoTasks) {
			for (const taskId of record.facts.todoTasks) {
				graph.addEdge(relPath, `todo#${taskId}`, 'resolved')
			}
		}

		// Task/todo file references to code files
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
	}

	return graph
}
