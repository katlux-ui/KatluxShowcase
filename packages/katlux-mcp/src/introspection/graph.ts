/**
 * In-memory bidirectional dependency and cross-stack graph.
 * Keyed by unique symbol keys (${filePath}#${symbolName}) with automatic bidirectional edges (uses <-> usedBy).
 */

import type { IGraphNode, IProjectGraph, IFileRecord, TConfidence } from './types.js'

export class ProjectGraph implements IProjectGraph {
	public nodes = new Map<string, IGraphNode>()

	public addNode(node: IGraphNode): void {
		if (this.nodes.has(node.id)) {
			const existing = this.nodes.get(node.id)!
			// Merge uses and usedBy sets
			for (const u of node.uses) existing.uses.add(u)
			for (const ub of node.usedBy) existing.usedBy.add(ub)
			if (node.metadata) {
				existing.metadata = { ...(existing.metadata || {}), ...node.metadata }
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
					metadata: { lineStart: t.lineStart, lineEnd: t.lineEnd, deprecated: t.deprecated }
				})
				graph.addEdge(relPath, typeId, 'resolved')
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
					metadata: { path: r.path, method: r.method, lineStart: r.lineStart, lineEnd: r.lineEnd }
				})
				graph.addEdge(relPath, routeId, 'resolved')
			}
		}
	}

	// 2. Second pass: Wire up import edges, component usages, tokens, and todo tasks
	for (const [relPath, record] of files.entries()) {
		// Import dependencies
		for (const imp of record.imports) {
			let targetPath = imp.resolvedPath
			if (targetPath) {
				if (!files.has(targetPath)) {
					for (const ext of ['.ts', '.js', '.mjs', '.vue', '/index.ts', '/index.js', '/index.vue']) {
						if (files.has(`${targetPath}${ext}`)) {
							targetPath = `${targetPath}${ext}`
							break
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

		// Katlux K* component bindings
		if (record.facts.katluxComponents) {
			for (const kComp of record.facts.katluxComponents) {
				const targetId = `katlux#${kComp}`
				graph.addEdge(relPath, targetId, 'resolved')
			}
		}

		// Custom components
		if (record.facts.components) {
			for (const comp of record.facts.components) {
				// Search candidate files matching component name
				let candidateFound = false
				for (const candidatePath of files.keys()) {
					if (candidatePath.endsWith(`/${comp}.vue`)) {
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
	}

	return graph
}
