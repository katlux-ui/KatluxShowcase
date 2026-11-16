/**
 * Cross-stack slice collector: direct symbol/file matching, bounded bidirectional BFS,
 * related test discovery, and entity aggregation across architectural layers.
 */

import { basename } from 'node:path'
import {
	getWorkspacePackagePrefixes,
	isWorkspacePackagePath,
	getAppCallers,
	collectRelatedTests
} from './helpers.js'
import type {
	IWorkspaceIndex,
	IComponentUsageFact,
	IProviderFact,
	IRouteFact,
	IDatabaseTableFact,
	IEmbeddedQueryFact,
	ITypeFact
} from '../../introspection/types.js'

export interface ISliceComponentDef {
	file: string
	kind: string
	declaredProps?: string[]
	declaredEmits?: string[]
	declaredSlots?: string[]
	usedBy?: string[]
}

export interface ISliceCollection {
	target: string
	targetLower: string
	matchedFiles: Set<string>
	seedFiles: Set<string>
	cappedHighFanoutCallers: Map<string, string[]>
	matchedClasses: Set<string>
	matchedTasks: Set<string>
	allMatchedTokens: string[]
	sortedRelatedTests: string[]
	finalComponentDefs: ISliceComponentDef[]
	finalProviders: Array<{ file: string; fact: IProviderFact }>
	finalComponents: Array<{ file: string; usage: IComponentUsageFact }>
	finalRoutes: Array<{ file: string; route: IRouteFact }>
	finalTypes: Array<{ file: string; type: ITypeFact }>
	finalSchemas: Array<{ file: string; table: IDatabaseTableFact }>
	finalQueries: Array<{ file: string; query: IEmbeddedQueryFact }>
}

/**
 * Collects matched files, transitive graph dependencies/callers, related tests,
 * and structured facts for `scope: "slice"`.
 */
export function collectSliceData(index: IWorkspaceIndex, target: string): ISliceCollection | null {
	const targetLower = target.trim().toLowerCase()
	const matchedFiles = new Set<string>()
	const directFileMatches = new Set<string>()
	const usageOnlyFiles = new Set<string>()
	const usageOnlyComponents: Array<{ file: string; usage: IComponentUsageFact }> = []
	const matchedTests = new Set<string>()
	const matchedProviders: Array<{ file: string; fact: IProviderFact }> = []
	const matchedComponents: Array<{ file: string; usage: IComponentUsageFact }> = []
	const matchedRoutes: Array<{ file: string; route: IRouteFact }> = []
	const matchedTokens = new Set<string>()
	const matchedClasses = new Set<string>()
	const matchedTasks = new Set<string>()

	// 1. Direct symbol / file matching
	for (const [relPath, record] of index.files.entries()) {
		if (record.facts.kind === 'todo') continue

		const fileMatches = relPath.toLowerCase().includes(targetLower)

		if (record.facts.kind === 'test') {
			const taskMatch = record.facts.todoTasks?.some(t => t.toLowerCase().includes(targetLower))
			if (fileMatches || taskMatch) {
				matchedTests.add(relPath)
			}
			continue
		}

		if (fileMatches) {
			matchedFiles.add(relPath)
			directFileMatches.add(relPath)
		}

		// Match pages & components
		if (record.facts.componentUsages) {
			for (const u of record.facts.componentUsages) {
				if (fileMatches) {
					matchedComponents.push({ file: relPath, usage: u })
					matchedFiles.add(relPath)
				} else if (
					u.name.toLowerCase().includes(targetLower) ||
					u.rawName.toLowerCase().includes(targetLower) ||
					(u.dataProviderBinding && u.dataProviderBinding.toLowerCase().includes(targetLower))
				) {
					usageOnlyComponents.push({ file: relPath, usage: u })
					usageOnlyFiles.add(relPath)
				}
			}
		}

		// Match providers
		if (record.facts.providers) {
			for (const p of record.facts.providers) {
				if (
					fileMatches ||
					p.name.toLowerCase().includes(targetLower) ||
					p.type.toLowerCase().includes(targetLower) ||
					(p.apiUrl?.url && p.apiUrl.url.toLowerCase().includes(targetLower))
				) {
					matchedProviders.push({ file: relPath, fact: p })
					matchedFiles.add(relPath)
				}
			}
		}

		// Match server routes
		if (record.facts.routes) {
			for (const r of record.facts.routes) {
				if (fileMatches || r.path.toLowerCase().includes(targetLower)) {
					matchedRoutes.push({ file: relPath, route: r })
					matchedFiles.add(relPath)
				}
			}
		}

		// Match styles / tokens / classes
		if (record.facts.styles) {
			if (record.facts.styles.tokens) {
				for (const tok of record.facts.styles.tokens) {
					if (tok.toLowerCase().includes(targetLower)) {
						matchedTokens.add(tok)
						matchedFiles.add(relPath)
					}
				}
			}
			if (record.facts.styles.classes) {
				for (const cls of record.facts.styles.classes) {
					if (cls.toLowerCase().includes(targetLower)) {
						matchedClasses.add(cls)
						matchedFiles.add(relPath)
					}
				}
			}
		}

		// Match database schemas & models
		if (record.facts.database?.schemas) {
			for (const s of record.facts.database.schemas) {
				if (
					fileMatches ||
					s.name.toLowerCase().includes(targetLower) ||
					s.columns.some(c => c.name.toLowerCase().includes(targetLower))
				) {
					matchedFiles.add(relPath)
				}
			}
		}

		// Match database alterations
		if (record.facts.database?.alterations) {
			for (const alt of record.facts.database.alterations) {
				if (
					fileMatches ||
					(alt.tableName && alt.tableName.toLowerCase().includes(targetLower)) ||
					(alt.columnName && alt.columnName.toLowerCase().includes(targetLower)) ||
					alt.statement.toLowerCase().includes(targetLower)
				) {
					matchedFiles.add(relPath)
				}
			}
		}

		// Match database embedded queries
		if (record.facts.database?.queries) {
			for (const q of record.facts.database.queries) {
				if (
					fileMatches ||
					q.target.toLowerCase().includes(targetLower) ||
					q.operation.toLowerCase().includes(targetLower)
				) {
					matchedFiles.add(relPath)
				}
			}
		}

		// Match types & classes
		if (record.facts.types) {
			for (const t of record.facts.types) {
				if (
					fileMatches ||
					t.name.toLowerCase().includes(targetLower) ||
					(t.members && t.members.some(m => m.name.toLowerCase().includes(targetLower)))
				) {
					matchedFiles.add(relPath)
				}
			}
		}

		// Match TODO / issue keys
		if (record.facts.todoTasks) {
			for (const t of record.facts.todoTasks) {
				if (t.toLowerCase().includes(targetLower) || fileMatches) {
					matchedTasks.add(t)
				}
			}
		}

		// Match annotations & workarounds
		if (record.facts.annotations) {
			for (const ann of record.facts.annotations) {
				if (
					fileMatches ||
					ann.message.toLowerCase().includes(targetLower) ||
					(ann.taskId && ann.taskId.toLowerCase().includes(targetLower)) ||
					(ann.packageGate && ann.packageGate.packageName.toLowerCase().includes(targetLower))
				) {
					matchedFiles.add(relPath)
					if (ann.taskId) {
						matchedTasks.add(ann.taskId)
					}
				}
			}
		}
	}

	const hasDirectComponentMatch = Array.from(directFileMatches).some(
		f => index.files.get(f)?.facts.kind === 'vue-component'
	)
	if (!(hasDirectComponentMatch && usageOnlyFiles.size > 15)) {
		for (const item of usageOnlyComponents) {
			matchedComponents.push(item)
		}
		for (const f of usageOnlyFiles) {
			matchedFiles.add(f)
		}
	}

	// 2. Transitive graph traversal (bounded cross-stack BFS without sibling fan-out)
	const seedFiles = new Set<string>(matchedFiles)
	const visitedNodes = new Set<string>()
	const queue: Array<{ id: string; depth: number; dir: 'seed' | 'down' | 'up' }> = []
	const workspacePkgPrefixes = getWorkspacePackagePrefixes(index.root)
	const targetIsInWorkspacePkg =
		targetLower.startsWith('packages/') ||
		Array.from(seedFiles).some(f => isWorkspacePackagePath(f, workspacePkgPrefixes))
	const isBlockedWorkspacePkg = (filePath: string): boolean =>
		!targetIsInWorkspacePkg && isWorkspacePackagePath(filePath, workspacePkgPrefixes)
	const cappedHighFanoutCallers = new Map<string, string[]>()
	const MAX_SLICE_DEPTH = 4

	// Initialize queue with all node IDs belonging to matched files or matching symbols
	for (const [nodeId, node] of index.graph.nodes.entries()) {
		if (node.kind === 'todo' || node.kind === 'test' || nodeId.startsWith('todo#')) continue
		const [filePath, symbolName] = nodeId.split('#')
		const fileRec = index.files.get(filePath)
		if (fileRec && (fileRec.facts.kind === 'todo' || fileRec.facts.kind === 'test')) continue
		if (isBlockedWorkspacePkg(filePath)) continue

		if (
			matchedFiles.has(filePath) ||
			(symbolName && symbolName.toLowerCase().includes(targetLower)) ||
			nodeId.toLowerCase().includes(targetLower) ||
			nodeId.toLowerCase() === `db#${targetLower}` ||
			nodeId.toLowerCase() === `type#${targetLower}` ||
			nodeId.toLowerCase() === `token#${targetLower}` ||
			nodeId.toLowerCase() === `class#${targetLower}` ||
			(node.metadata?.columns && node.metadata.columns.some((c: any) => c.name.toLowerCase().includes(targetLower))) ||
			(node.metadata?.alterations && node.metadata.alterations.some((a: any) => (a.columnName && a.columnName.toLowerCase().includes(targetLower)) || a.statement.toLowerCase().includes(targetLower)))
		) {
			queue.push({ id: nodeId, depth: 0, dir: 'seed' })
			visitedNodes.add(nodeId)
			if (fileRec) {
				matchedFiles.add(filePath)
				seedFiles.add(filePath)
			}
		}
	}

	while (queue.length > 0) {
		const { id: currentId, depth, dir } = queue.shift()!
		if (depth >= MAX_SLICE_DEPTH) continue
		const node = index.graph.getNode(currentId)
		if (!node || node.kind === 'todo' || node.kind === 'test' || currentId.startsWith('todo#')) continue

		// Downward uses: traverse from seeds, downward chains, or 1-hop from upward backend/composable nodes
		const allowDownward =
			dir === 'seed' ||
			dir === 'down' ||
			(dir === 'up' && node.kind !== 'vue-page' && node.kind !== 'vue-component')

		if (allowDownward) {
			for (const targetId of node.uses) {
				if (!visitedNodes.has(targetId)) {
					const [depFile] = targetId.split('#')
					const depRec = index.files.get(depFile)
					if (depRec?.facts.kind === 'todo' || targetId.startsWith('todo#')) {
						continue
					}
					if (depRec?.facts.kind === 'test') {
						matchedTests.add(depFile)
						continue
					}
					// Avoid pulling monorepo workspace library implementation files into app feature slices
					if (isBlockedWorkspacePkg(depFile)) {
						continue
					}
					visitedNodes.add(targetId)
					const nextDepth = dir === 'up' ? MAX_SLICE_DEPTH - 1 : depth + 1
					queue.push({ id: targetId, depth: nextDepth, dir: 'down' })
					if (depRec) {
						matchedFiles.add(depFile)
					}
				}
			}
		}

		// Upward usedBy: traverse upward from seeds, upward chains, or db#* entity hubs
		if (dir === 'seed' || dir === 'up' || currentId.startsWith('db#')) {
			const appCallerIds: string[] = []
			for (const callerId of node.usedBy) {
				const [callerFile] = callerId.split('#')
				const callerRec = index.files.get(callerFile)
				if (callerRec?.facts.kind === 'test') {
					matchedTests.add(callerFile)
					continue
				}
				if (callerRec?.facts.kind === 'todo' || callerId.startsWith('todo#')) {
					continue
				}
				appCallerIds.push(callerId)
			}

			const appCallerFiles = Array.from(
				new Set(appCallerIds.map(id => id.split('#')[0]).filter(f => index.files.has(f)))
			).sort()
			const isHighFanout = appCallerFiles.length > 15 || node.usedBy.size > 15
			if (isHighFanout && index.files.has(currentId)) {
				cappedHighFanoutCallers.set(currentId, appCallerFiles)
			}

			const isSharedPrimitive =
				currentId.startsWith('katlux#') ||
				currentId.startsWith('token#') ||
				currentId.startsWith('class#')
			const shouldTraverseUpward = !isHighFanout && (!isSharedPrimitive || currentId.toLowerCase().includes(targetLower))

			if (shouldTraverseUpward) {
				for (const callerId of appCallerIds) {
					if (!visitedNodes.has(callerId)) {
						const [callerFile] = callerId.split('#')
						if (isBlockedWorkspacePkg(callerFile)) {
							continue
						}
						visitedNodes.add(callerId)
						queue.push({ id: callerId, depth: depth + 1, dir: 'up' })
						if (index.files.has(callerFile)) {
							matchedFiles.add(callerFile)
						}
					}
				}
			}
		}
	}

	// Collect sibling and importing test files for matched/seed files
	collectRelatedTests(index, seedFiles, matchedFiles, matchedTests)

	// Match task markdown files that reference matched files or target (never bare directory names)
	for (const [filePath, rec] of index.files.entries()) {
		if (rec.facts.kind === 'todo') {
			const fileBase = basename(filePath).toLowerCase()
			let isLinked = targetLower.length >= 2 && fileBase.includes(targetLower)
			if (!isLinked && rec.facts.referencedFiles) {
				for (const mf of matchedFiles) {
					if (
						rec.facts.referencedFiles.some(
							ref => mf === ref || (ref.includes('/') && mf.endsWith(`/${ref}`))
						)
					) {
						isLinked = true
						break
					}
				}
			}
			if (isLinked) {
				matchedTasks.add(filePath)
			}
		}
	}

	// If no matched files found
	if (matchedFiles.size === 0 && matchedTasks.size === 0 && matchedTests.size === 0) {
		return null
	}

	// Prioritize seedFiles first so targeted components/files are never drowned by callers
	const orderedMatchedFiles = Array.from(matchedFiles).sort((a, b) => {
		const aSeed = seedFiles.has(a) ? 0 : 1
		const bSeed = seedFiles.has(b) ? 0 : 1
		return aSeed - bSeed || a.localeCompare(b)
	})

	// Collect final matched entities across ordered matched files
	const finalComponentDefs: ISliceComponentDef[] = []
	const finalProviders: Array<{ file: string; fact: IProviderFact }> = []
	const finalComponents: Array<{ file: string; usage: IComponentUsageFact }> = []
	const finalRoutes: Array<{ file: string; route: IRouteFact }> = []
	const finalTypes: Array<{ file: string; type: ITypeFact }> = []
	const finalSchemas: Array<{ file: string; table: IDatabaseTableFact }> = []
	const finalQueries: Array<{ file: string; query: IEmbeddedQueryFact }> = []
	const finalTokens = new Set<string>()

	for (const f of orderedMatchedFiles) {
		const rec = index.files.get(f)
		if (!rec || rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue

		if (rec.facts.kind === 'vue-component' || rec.facts.kind === 'vue-page') {
			const hasDefs = Boolean(
				rec.facts.declaredProps?.length ||
				rec.facts.declaredEmits?.length ||
				rec.facts.declaredSlots?.length
			)
			const cappedCallers = cappedHighFanoutCallers.get(f)
			const allAppCallers = cappedCallers || (rec.facts.kind === 'vue-component' ? getAppCallers(index, f) : [])
			if (hasDefs || (seedFiles.has(f) && rec.facts.kind === 'vue-component') || allAppCallers.length > 15) {
				finalComponentDefs.push({
					file: f,
					kind: rec.facts.kind,
					declaredProps: rec.facts.declaredProps,
					declaredEmits: rec.facts.declaredEmits,
					declaredSlots: rec.facts.declaredSlots,
					usedBy: allAppCallers.length > 0 ? allAppCallers : undefined
				})
			}
		}

		if (rec.facts.providers) {
			for (const p of rec.facts.providers) finalProviders.push({ file: f, fact: p })
		}
		if (rec.facts.componentUsages) {
			for (const u of rec.facts.componentUsages) finalComponents.push({ file: f, usage: u })
		}
		if (rec.facts.routes) {
			for (const r of rec.facts.routes) finalRoutes.push({ file: f, route: r })
		}
		if (rec.facts.types) {
			const fileStem = basename(f).replace(/\.[^.]+$/, '').toLowerCase()
			const isExactFileTarget =
				f.toLowerCase() === targetLower ||
				basename(f).toLowerCase() === targetLower ||
				(rec.facts.kind === 'vue-component' && fileStem === targetLower)
			for (const t of rec.facts.types) {
				const nameMatches = t.name.toLowerCase().includes(targetLower)
				if (t.kind !== 'function' || nameMatches || isExactFileTarget || !f.endsWith('.vue')) {
					finalTypes.push({ file: f, type: t })
				}
			}
		}
		if (rec.facts.database?.schemas) {
			for (const s of rec.facts.database.schemas) finalSchemas.push({ file: f, table: s })
		}
		if (rec.facts.database?.queries) {
			for (const q of rec.facts.database.queries) finalQueries.push({ file: f, query: q })
		}
		if (rec.facts.styles?.tokens) {
			for (const tok of rec.facts.styles.tokens) finalTokens.add(tok)
		}
		if (rec.facts.todoTasks) {
			for (const t of rec.facts.todoTasks) matchedTasks.add(t)
		}
	}

	return {
		target,
		targetLower,
		matchedFiles,
		seedFiles,
		cappedHighFanoutCallers,
		matchedClasses,
		matchedTasks,
		allMatchedTokens: Array.from(new Set([...matchedTokens, ...finalTokens])).sort(),
		sortedRelatedTests: Array.from(matchedTests).sort(),
		finalComponentDefs,
		finalProviders,
		finalComponents,
		finalRoutes,
		finalTypes,
		finalSchemas,
		finalQueries
	}
}

