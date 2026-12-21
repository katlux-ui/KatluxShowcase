/**
 * Cross-stack slice collector: direct symbol/file matching, bounded bidirectional BFS,
 * related test discovery, and entity aggregation across architectural layers.
 */

import { basename } from 'node:path'
import {
	getWorkspacePackagePrefixes,
	getAppCallers,
	collectRelatedTests
} from './helpers.js'
import { flattenTestBlocks } from '../../introspection/analyzers/testAnalyzer.js'
import { matchApiRoute } from '../../introspection/analyzers/routeAnalyzer.js'
import { computeWorkingTreeDiff } from '../../introspection/git/semanticDiff.js'
import { isWorkspaceManifestPath } from '../../introspection/scanner/packageManifest.js'
import type {
	IWorkspaceIndex,
	IComponentUsageFact,
	IProviderFact,
	IRouteFact,
	IDatabaseTableFact,
	IEmbeddedQueryFact,
	ITypeFact,
	IWorkspaceI18nLocation,
	IStyleRefLocation,
	IStyleDiagnostic,
	ICircularImportChain,
	IPackageDeclarationLocation,
	IPackageDependencyFact,
	IPackageDiagnostic,
	IPackageScriptFact,
	IPackageUsageLocation,
	TTestKind,
	TTestRunner
} from '../../introspection/types.js'

export interface ISliceStyleEntry {
	kind: 'token' | 'class' | 'scss-var' | 'scss-mixin'
	name: string
	definedIn: IStyleRefLocation[]
	usedIn: IStyleRefLocation[]
	diagnostics?: IStyleDiagnostic[]
}

export interface ISliceComponentDef {
	file: string
	kind: string
	declaredProps?: string[]
	declaredEmits?: string[]
	declaredSlots?: string[]
	templateRange?: [number, number]
	scriptRange?: [number, number]
	scriptIsSetup?: boolean
	styleRanges?: Array<[number, number]>
	usedBy?: string[]
}

export interface ISliceProvideInject {
	key: string
	provides: Array<{ filePath: string; line: number }>
	injects: Array<{ filePath: string; line: number }>
}

export interface ISliceI18nEntry {
	file: string
	line: number
	key: string
	status: 'resolved' | 'dynamic' | 'missing' | 'partial'
	locations?: IWorkspaceI18nLocation[]
	missingLocales?: string[]
}

export interface ISliceLocaleDefinition {
	key: string
	locations: IWorkspaceI18nLocation[]
}

export interface IRelatedTestDetail {
	filePath: string
	testKind: TTestKind
	runner: TTestRunner
	blocks?: Array<{ kind: string; title: string; lineStart: number; lineEnd: number }>
	scenarios?: Array<{
		kind: string
		title: string
		lineStart: number
		lineEnd: number
		tags: string[]
		steps: Array<{
			keyword: string
			text: string
			line: number
			matchedDefinition?: { filePath: string; lineStart: number; lineEnd: number }
		}>
	}>
	stepDefinitions?: Array<{ keyword: string; pattern: string; lineStart: number; lineEnd: number }>
}

export interface IUntestedModifiedSymbol {
	filePath: string
	name: string
	kind: string
	change: string
	lineStart?: number
	lineEnd?: number
}

export interface ISliceTypeEntry {
	file: string
	type: ITypeFact
	usedBy?: string[]
	memberUsedBy?: Record<string, string[]>
}

export interface ISliceRouteEntry {
	file: string
	route: IRouteFact
	usedBy?: string[]
	tables?: string[]
}

export interface ISlicePackageManifestEntry {
	manifestPath: string
	name?: string
	version?: string
	scripts: IPackageScriptFact[]
	dependencies: IPackageDependencyFact[]
	devDependencies: IPackageDependencyFact[]
	peerDependencies: IPackageDependencyFact[]
}

export interface ISlicePackageDepEntry {
	packageName: string
	declarations: IPackageDeclarationLocation[]
	usedIn: IPackageUsageLocation[]
	diagnostics?: IPackageDiagnostic[]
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
	relatedTestDetails: IRelatedTestDetail[]
	untestedModifiedSymbols: IUntestedModifiedSymbol[]
	finalComponentDefs: ISliceComponentDef[]
	finalProviders: Array<{ file: string; fact: IProviderFact }>
	finalComponents: Array<{ file: string; usage: IComponentUsageFact }>
	finalRoutes: ISliceRouteEntry[]
	finalTypes: ISliceTypeEntry[]
	finalSchemas: Array<{ file: string; table: IDatabaseTableFact }>
	finalQueries: Array<{ file: string; query: IEmbeddedQueryFact }>
	finalAutoImports: Array<{ file: string; calls: string[] }>
	finalProvideInjects: ISliceProvideInject[]
	finalI18nCalls: ISliceI18nEntry[]
	finalLocaleKeys: ISliceLocaleDefinition[]
	finalStyleEntries: ISliceStyleEntry[]
	finalPackageManifests: ISlicePackageManifestEntry[]
	finalPackageDeps: ISlicePackageDepEntry[]
	finalCircularImports: ICircularImportChain[]
}

function collectNodeUsedBy(
	index: IWorkspaceIndex,
	nodeId: string,
	ownerFile: string,
	isBlockedWorkspacePkg: (filePath: string) => boolean,
	includeImportOnlyRefs: boolean = false,
	preserveSymbolInFallback: boolean = false
): string[] {
	const node = index.graph.getNode(nodeId)
	if (!node) return []

	const entries: string[] = []
	const callSiteFiles = new Set<string>()
	const seenEntries = new Set<string>()
	const callers = node.metadata?.callers || []

	for (const c of callers) {
		const callerFile = c.sourceId.split('#')[0]
		if (c.sourceId === nodeId || isBlockedWorkspacePkg(callerFile)) continue
		const callerRec = index.files.get(callerFile)
		if (callerRec && (callerRec.facts.kind === 'test' || callerRec.facts.kind === 'todo')) continue
		callSiteFiles.add(callerFile)
		const entry = `${c.sourceId} [L${c.lineStart}-L${c.lineEnd}]`
		if (!seenEntries.has(entry)) {
			seenEntries.add(entry)
			entries.push(entry)
		}
	}

	if (includeImportOnlyRefs) {
		for (const callerId of Array.from(node.usedBy).sort()) {
			const callerFile = callerId.split('#')[0]
			if (!callerFile || callerFile === ownerFile) continue
			if (callerId.startsWith('type#') || callerId.startsWith('todo#') || callerId.startsWith('db#')) continue
			if (isBlockedWorkspacePkg(callerFile)) continue
			const callerRec = index.files.get(callerFile)
			if (!callerRec || callerRec.facts.kind === 'test' || callerRec.facts.kind === 'todo') continue
			if (callSiteFiles.has(callerFile)) continue
			callSiteFiles.add(callerFile)
			const entry = preserveSymbolInFallback && callerId.includes('#') ? callerId : callerFile
			if (!seenEntries.has(entry)) {
				seenEntries.add(entry)
				entries.push(entry)
			}
		}
	}

	return entries
}

function collectSymbolUsedBy(
	index: IWorkspaceIndex,
	file: string,
	symbolName: string,
	isBlockedWorkspacePkg: (filePath: string) => boolean,
	includeImportOnlyRefs: boolean = false
): string[] {
	return collectNodeUsedBy(index, `${file}#${symbolName}`, file, isBlockedWorkspacePkg, includeImportOnlyRefs)
}

function collectRouteTables(index: IWorkspaceIndex, file: string, route: IRouteFact): string[] {
	const routeId = `${file}#route:${route.method || 'ALL'}:${route.path}`
	const node = index.graph.getNode(routeId)
	if (!node) return []
	const tables: string[] = []
	for (const depId of node.uses) {
		if (depId.startsWith('db#')) {
			tables.push(depId.slice(3))
		}
	}
	return Array.from(new Set(tables)).sort()
}

export function collectSliceData(index: IWorkspaceIndex, target: string): ISliceCollection | null {
	const targetLower = target.trim().toLowerCase()
	const classTargetLower = targetLower.startsWith('.') ? targetLower.slice(1) : targetLower
	const mixinTargetLower = targetLower.startsWith('@mixin ')
		? targetLower.slice(7).trim()
		: targetLower.startsWith('@include ')
			? targetLower.slice(9).trim()
			: targetLower
	const isStyleSymbolQuery =
		targetLower.startsWith('--') ||
		targetLower.startsWith('.') ||
		targetLower.startsWith('$') ||
		targetLower.startsWith('@mixin ') ||
		targetLower.startsWith('@include ')
	const isCircularQuery =
		targetLower === 'circular' ||
		targetLower === 'circular-imports' ||
		targetLower === 'cycles' ||
		targetLower === 'cycle'
	const isUnusedQuery =
		targetLower === 'unused' ||
		targetLower === 'unused-dependencies' ||
		targetLower === 'unused-deps'
	const isMissingQuery =
		targetLower === 'missing' ||
		targetLower === 'missing-dependencies' ||
		targetLower === 'missing-deps'
	const isAllDepsQuery =
		targetLower === 'dependencies' ||
		targetLower === 'package.json' ||
		targetLower.endsWith('/package.json')
	const isScriptsQuery = targetLower === 'scripts' || targetLower === 'npm-scripts'
	const finalPackageManifests: ISlicePackageManifestEntry[] = []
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
	const i18nMatchedFiles = new Set<string>()

	for (const [relPath, record] of index.files.entries()) {
		if (record.facts.kind === 'todo') continue

		const fileMatches = relPath.toLowerCase().includes(targetLower)

		if (record.facts.kind === 'test') {
			const taskMatch = record.facts.todoTasks?.some(t => t.toLowerCase().includes(targetLower))
			const tf = record.facts.test
			const mountedMatch = tf?.mountedComponents?.some(c => c.toLowerCase().includes(targetLower))
			const routeMatch = tf?.visitedRoutes?.some(r => r.toLowerCase().includes(targetLower))
			const blockMatch = tf?.blocks
				? flattenTestBlocks(tf.blocks).some(b => b.title.toLowerCase().includes(targetLower))
				: false
			const bddMatch = tf?.feature
				? tf.feature.title.toLowerCase().includes(targetLower) ||
				tf.feature.scenarios.some(
					sc =>
						sc.title.toLowerCase().includes(targetLower) ||
						sc.steps.some(st => st.text.toLowerCase().includes(targetLower))
				)
				: false
			const stepDefMatch = tf?.stepDefinitions?.some(
				d =>
					d.pattern.toLowerCase().includes(targetLower) ||
					d.referencedComponents?.some(c => c.toLowerCase().includes(targetLower)) ||
					d.referencedRoutes?.some(r => r.toLowerCase().includes(targetLower))
			)
			if (fileMatches || taskMatch || mountedMatch || routeMatch || blockMatch || bddMatch || stepDefMatch) {
				matchedTests.add(relPath)
			}
			continue
		}

		if (fileMatches) {
			matchedFiles.add(relPath)
			directFileMatches.add(relPath)
		}

		if (isWorkspaceManifestPath(relPath) && record.facts.packageManifest) {
			const pm = record.facts.packageManifest
			const scriptMatch =
				(isScriptsQuery && pm.scripts.length > 0) ||
				pm.scripts.some(
					s => s.name.toLowerCase().includes(targetLower) || s.command.toLowerCase().includes(targetLower)
				)
			const nameMatch = Boolean(pm.name && pm.name.toLowerCase().includes(targetLower))
			if (fileMatches || scriptMatch || nameMatch) {
				matchedFiles.add(relPath)
				directFileMatches.add(relPath)
				finalPackageManifests.push({
					manifestPath: relPath,
					...(pm.name ? { name: pm.name } : {}),
					...(pm.version ? { version: pm.version } : {}),
					scripts: pm.scripts,
					dependencies: pm.dependencies,
					devDependencies: pm.devDependencies,
					peerDependencies: pm.peerDependencies
				})
			}
		}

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

		if (record.facts.routes) {
			for (const r of record.facts.routes) {
				const pathMatch = r.path.toLowerCase().includes(targetLower)
				const paramRouteMatch =
					!pathMatch &&
					target.trim().startsWith('/') &&
					Boolean(matchApiRoute(target.trim(), [{ path: r.path, method: r.method, filePath: relPath }]).matched)
				if (fileMatches || pathMatch || paramRouteMatch) {
					matchedRoutes.push({ file: relPath, route: r })
					matchedFiles.add(relPath)
				}
			}
		}

		if (record.facts.styles) {
			const st = record.facts.styles
			if (st.tokens) {
				for (const tok of st.tokens) {
					if (tok.toLowerCase().includes(targetLower)) {
						matchedTokens.add(tok)
						matchedFiles.add(relPath)
					}
				}
			}
			if (st.definedTokens) {
				for (const tok of st.definedTokens) {
					if (tok.name.toLowerCase().includes(targetLower)) {
						matchedTokens.add(tok.name)
						matchedFiles.add(relPath)
					}
				}
			}
			if (st.usedTokens) {
				for (const tok of st.usedTokens) {
					if (tok.name.toLowerCase().includes(targetLower)) {
						matchedTokens.add(tok.name)
						matchedFiles.add(relPath)
					}
				}
			}
			if (classTargetLower.length > 0 && st.classes) {
				for (const cls of st.classes) {
					if (cls.toLowerCase().includes(classTargetLower)) {
						matchedClasses.add(cls)
						matchedFiles.add(relPath)
					}
				}
			}
			if (classTargetLower.length > 0 && st.definedClasses) {
				for (const cls of st.definedClasses) {
					if (cls.name.toLowerCase().includes(classTargetLower)) {
						matchedClasses.add(cls.name)
						matchedFiles.add(relPath)
					}
				}
			}
			if (classTargetLower.length > 0 && st.usedClasses) {
				for (const cls of st.usedClasses) {
					if (cls.name.toLowerCase().includes(classTargetLower)) {
						matchedClasses.add(cls.name)
						matchedFiles.add(relPath)
					}
				}
			}
			if (st.definedScssVars) {
				for (const v of st.definedScssVars) {
					if (v.name.toLowerCase().includes(targetLower)) {
						matchedFiles.add(relPath)
					}
				}
			}
			if (st.usedScssVars) {
				for (const v of st.usedScssVars) {
					if (v.name.toLowerCase().includes(targetLower)) {
						matchedFiles.add(relPath)
					}
				}
			}
			if (mixinTargetLower.length > 0 && st.definedMixins) {
				for (const m of st.definedMixins) {
					if (m.name.toLowerCase().includes(mixinTargetLower)) {
						matchedFiles.add(relPath)
					}
				}
			}
			if (mixinTargetLower.length > 0 && st.usedMixins) {
				for (const m of st.usedMixins) {
					if (m.name.toLowerCase().includes(mixinTargetLower)) {
						matchedFiles.add(relPath)
					}
				}
			}
		}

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

		if (record.facts.todoTasks) {
			for (const t of record.facts.todoTasks) {
				if (t.toLowerCase().includes(targetLower) || fileMatches) {
					matchedTasks.add(t)
				}
			}
		}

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

		if (record.facts.autoImportedCalls?.some(c => c.toLowerCase().includes(targetLower))) {
			matchedFiles.add(relPath)
		}

		if (
			record.facts.provides?.some(p => p.key.toLowerCase().includes(targetLower)) ||
			record.facts.injects?.some(inj => inj.key.toLowerCase().includes(targetLower))
		) {
			matchedFiles.add(relPath)
		}

		if (record.facts.i18nCalls?.some(c => c.key.toLowerCase().includes(targetLower))) {
			i18nMatchedFiles.add(relPath)
		}

		if (record.facts.localeKeys?.some(lk => lk.key.toLowerCase().includes(targetLower))) {
			i18nMatchedFiles.add(relPath)
		}
	}

	if (directFileMatches.size === 0) {
		for (const f of i18nMatchedFiles) matchedFiles.add(f)
	} else {
		for (const f of i18nMatchedFiles) {
			const kind = index.files.get(f)?.facts.kind
			if (kind !== 'vue-page' && kind !== 'vue-component') {
				matchedFiles.add(f)
			}
		}
	}

	const hasDirectComponentMatch = Array.from(directFileMatches).some(
		f => index.files.get(f)?.facts.kind === 'vue-component'
	)
	if (!(hasDirectComponentMatch && usageOnlyFiles.size > 15)) {
		for (const item of usageOnlyComponents) matchedComponents.push(item)
		for (const f of usageOnlyFiles) matchedFiles.add(f)
	}

	const seedFiles = new Set<string>(matchedFiles)
	const visitedNodes = new Set<string>()
	const queue: Array<{ id: string; depth: number; dir: 'seed' | 'down' | 'up' }> = []
	const workspacePkgPrefixes = getWorkspacePackagePrefixes(index.root)
	const getPkgPrefix = (filePath: string): string | null => {
		const lower = filePath.toLowerCase()
		for (const prefix of workspacePkgPrefixes) {
			if (lower.startsWith(prefix.toLowerCase())) {
				if (prefix === 'packages/') {
					const parts = filePath.split('/')
					return parts.length >= 2 && parts[1] ? `${parts[0]}/${parts[1]}/` : prefix
				}
				return prefix
			}
		}
		return null
	}
	const allowedPkgPrefixes = new Set<string>()
	const targetPkgPrefix = getPkgPrefix(targetLower)
	if (targetPkgPrefix) allowedPkgPrefixes.add(targetPkgPrefix.toLowerCase())
	for (const f of seedFiles) {
		const seedPkgPrefix = getPkgPrefix(f)
		if (seedPkgPrefix) allowedPkgPrefixes.add(seedPkgPrefix.toLowerCase())
	}
	const isBlockedWorkspacePkg = (filePath: string): boolean => {
		if (allowedPkgPrefixes.has('packages/')) return false
		const pkgPrefix = getPkgPrefix(filePath)
		return pkgPrefix !== null && !allowedPkgPrefixes.has(pkgPrefix.toLowerCase())
	}
	const cappedHighFanoutCallers = new Map<string, string[]>()
	const MAX_SLICE_DEPTH = 2
	const isBarrelFile = (filePath: string): boolean => /^index\.(ts|mts|cts|js|mjs|cjs|tsx|jsx)$/i.test(basename(filePath))

	for (const [nodeId, node] of index.graph.nodes.entries()) {
		if (node.kind === 'todo' || node.kind === 'test' || nodeId.startsWith('todo#')) continue
		const [filePath, symbolName] = nodeId.split('#')
		const fileRec = index.files.get(filePath)
		if (fileRec && (fileRec.facts.kind === 'todo' || fileRec.facts.kind === 'test')) continue
		if (isBlockedWorkspacePkg(filePath)) continue

		const styleMeta = node.metadata?.styleKind ? node.metadata : undefined
		const styleKeyLower = styleMeta?.key?.toLowerCase() || ''
		const matchesStyleSeed = Boolean(
			styleMeta &&
			(
				nodeId.toLowerCase() === `token#${targetLower}` ||
				(classTargetLower.length > 0 && nodeId.toLowerCase() === `class#${classTargetLower}`) ||
				nodeId.toLowerCase() === `scss-var#${targetLower}` ||
				(mixinTargetLower.length > 0 && nodeId.toLowerCase() === `scss-mixin#${mixinTargetLower}`) ||
				(styleMeta.styleKind === 'token' && targetLower.length >= 2 && styleKeyLower.includes(targetLower)) ||
				(styleMeta.styleKind === 'class' && classTargetLower.length >= 2 && styleKeyLower.includes(classTargetLower)) ||
				(styleMeta.styleKind === 'scss-var' && targetLower.length >= 2 && styleKeyLower.includes(targetLower)) ||
				(styleMeta.styleKind === 'scss-mixin' && mixinTargetLower.length >= 2 && styleKeyLower.includes(mixinTargetLower))
			)
		)

		if (
			matchedFiles.has(filePath) ||
			(symbolName && symbolName.toLowerCase().includes(targetLower)) ||
			nodeId.toLowerCase().includes(targetLower) ||
			nodeId.toLowerCase() === `db#${targetLower}` ||
			nodeId.toLowerCase() === `type#${targetLower}` ||
			matchesStyleSeed ||
			(node.kind === 'server-route' && matchedRoutes.some(mr => mr.file === filePath && mr.route.path === node.metadata?.path && mr.route.method === node.metadata?.method)) ||
			(node.metadata?.columns && node.metadata.columns.some((c) => c.name.toLowerCase().includes(targetLower))) ||
			(node.metadata?.alterations && node.metadata.alterations.some((a) => (a.columnName && a.columnName.toLowerCase().includes(targetLower)) || a.statement.toLowerCase().includes(targetLower)))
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
		const [currentFile] = currentId.split('#')
		if (currentFile && isBarrelFile(currentFile) && !directFileMatches.has(currentFile)) continue

		const isSharedPrimitive =
			currentId.startsWith('katlux#') ||
			currentId.startsWith('token#') ||
			currentId.startsWith('class#') ||
			currentId.startsWith('scss-var#') ||
			currentId.startsWith('scss-mixin#') ||
			currentId.startsWith('pkg#')
		const matchesSharedTarget =
			currentId.toLowerCase().includes(targetLower) ||
			(currentId.startsWith('class#') && classTargetLower.length > 0 && currentId.toLowerCase().includes(classTargetLower)) ||
			(currentId.startsWith('scss-mixin#') && mixinTargetLower.length > 0 && currentId.toLowerCase().includes(mixinTargetLower))

		const allowDownward =
			(!isSharedPrimitive || matchesSharedTarget) &&
			(dir === 'seed' ||
				dir === 'down' ||
				(dir === 'up' && node.kind !== 'vue-page' && node.kind !== 'vue-component'))

		if (allowDownward) {
			for (const targetId of node.uses) {
				if (!visitedNodes.has(targetId)) {
					const [depFile] = targetId.split('#')
					const depRec = index.files.get(depFile)
					if (depRec?.facts.kind === 'todo' || targetId.startsWith('todo#')) continue
					if (depRec?.facts.kind === 'test') {
						matchedTests.add(depFile)
						continue
					}
					if (isBlockedWorkspacePkg(depFile)) continue
					visitedNodes.add(targetId)
					const nextDepth = dir === 'up' ? MAX_SLICE_DEPTH - 1 : depth + 1
					queue.push({ id: targetId, depth: nextDepth, dir: 'down' })
					if (depRec) matchedFiles.add(depFile)
				}
			}
		}

		if (dir === 'seed' || dir === 'up' || currentId.startsWith('db#')) {
			const appCallerIds: string[] = []
			const allowTestCallerLink =
				Boolean(currentFile) &&
				seedFiles.has(currentFile) &&
				(!isBarrelFile(currentFile) || directFileMatches.has(currentFile))
			for (const callerId of node.usedBy) {
				const [callerFile] = callerId.split('#')
				const callerRec = index.files.get(callerFile)
				if (callerRec?.facts.kind === 'test') {
					if (allowTestCallerLink) matchedTests.add(callerFile)
					continue
				}
				if (callerRec?.facts.kind === 'todo' || callerId.startsWith('todo#')) continue
				appCallerIds.push(callerId)
			}

			const appCallerFiles = Array.from(
				new Set(appCallerIds.map(id => id.split('#')[0]).filter(f => index.files.has(f)))
			).sort()
			const isHighFanout = appCallerFiles.length > 15 || node.usedBy.size > 15
			if (isHighFanout && index.files.has(currentId)) {
				cappedHighFanoutCallers.set(currentId, appCallerFiles)
			}

			const shouldTraverseUpward = !isHighFanout && (!isSharedPrimitive || matchesSharedTarget)

			if (shouldTraverseUpward) {
				for (const callerId of appCallerIds) {
					if (!visitedNodes.has(callerId)) {
						const [callerFile] = callerId.split('#')
						if (isBlockedWorkspacePkg(callerFile)) continue
						visitedNodes.add(callerId)
						queue.push({ id: callerId, depth: depth + 1, dir: 'up' })
						if (index.files.has(callerFile)) matchedFiles.add(callerFile)
					}
				}
			}
		}
	}

	collectRelatedTests(index, seedFiles, matchedFiles, matchedTests, {
		directFileMatches,
		targetLower
	})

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
			if (isLinked) matchedTasks.add(filePath)
		}
	}

	const finalPackageDeps: ISlicePackageDepEntry[] = []
	for (const node of index.graph.nodes.values()) {
		if (node.kind !== 'npm-package' || !node.metadata) continue
		const packageName = node.metadata.packageName || node.symbolName || node.id.replace(/^pkg#/, '')
		const pkgLower = packageName.toLowerCase()
		const declarations = node.metadata.packageDeclarations || []
		const usedIn = node.metadata.packageUsedIn || []
		const diagnostics = node.metadata.packageDiagnostics

		const nameMatch = targetLower.length >= 2 && pkgLower.includes(targetLower)
		const unusedMatch = isUnusedQuery && Boolean(diagnostics?.some(d => d.kind === 'unused-dependency'))
		const missingMatch = isMissingQuery && Boolean(diagnostics?.some(d => d.kind === 'missing-dependency'))
		const manifestMatch =
			isAllDepsQuery &&
			(targetLower === 'package.json' ||
				targetLower === 'dependencies' ||
				declarations.some(
					d =>
						d.manifestPath.toLowerCase() === targetLower ||
						d.manifestPath.toLowerCase().endsWith(`/${targetLower}`)
				))

		if (!nameMatch && !unusedMatch && !missingMatch && !manifestMatch) continue

		finalPackageDeps.push({
			packageName,
			declarations,
			usedIn,
			...(diagnostics && diagnostics.length > 0 ? { diagnostics } : {})
		})
		for (const decl of declarations) {
			matchedFiles.add(decl.manifestPath)
		}
		for (const u of usedIn) {
			const uRec = index.files.get(u.filePath)
			if (uRec?.facts.kind === 'test') {
				matchedTests.add(u.filePath)
			} else {
				matchedFiles.add(u.filePath)
			}
		}
	}

	finalPackageManifests.sort((a, b) => a.manifestPath.localeCompare(b.manifestPath))
	finalPackageDeps.sort((a, b) => {
		const aExact = a.packageName.toLowerCase() === targetLower ? 0 : 1
		const bExact = b.packageName.toLowerCase() === targetLower ? 0 : 1
		if (aExact !== bExact) return aExact - bExact
		const aDiag = (a.diagnostics?.length || 0) > 0 ? 0 : 1
		const bDiag = (b.diagnostics?.length || 0) > 0 ? 0 : 1
		if (aDiag !== bDiag) return aDiag - bDiag
		return a.packageName.localeCompare(b.packageName)
	})

	const circularMap = new Map<string, ICircularImportChain>()
	for (const node of index.graph.nodes.values()) {
		if (!node.metadata?.circularImportChains) continue
		for (const chain of node.metadata.circularImportChains) {
			circularMap.set(chain.files.join(' -> '), chain)
		}
	}
	if (index.packageSummary?.circularImports) {
		for (const chain of index.packageSummary.circularImports) {
			circularMap.set(chain.files.join(' -> '), chain)
		}
	}

	const finalCircularImports: ICircularImportChain[] = []
	for (const chain of circularMap.values()) {
		if (
			isCircularQuery ||
			chain.files.some(f => matchedFiles.has(f) || f.toLowerCase().includes(targetLower))
		) {
			finalCircularImports.push(chain)
			if (isCircularQuery) {
				for (const f of chain.files) matchedFiles.add(f)
			}
		}
	}
	finalCircularImports.sort((a, b) => a.files.join(' -> ').localeCompare(b.files.join(' -> ')))

	if (
		matchedFiles.size === 0 &&
		matchedTasks.size === 0 &&
		matchedTests.size === 0 &&
		finalPackageManifests.length === 0 &&
		finalPackageDeps.length === 0 &&
		finalCircularImports.length === 0
	) {
		return null
	}

	const rankMatchedFile = (f: string): number => {
		const lower = f.toLowerCase()
		const baseLower = basename(f).toLowerCase()
		const stemLower = baseLower.replace(/\.[^.]+$/, '')
		const barrel = isBarrelFile(f)
		if (lower === targetLower || (!barrel && (baseLower === targetLower || stemLower === targetLower))) {
			return 0
		}
		if (directFileMatches.has(f) && !barrel) return 1
		if (seedFiles.has(f) && !barrel) {
			const rec = index.files.get(f)
			const definesTargetSymbol = Boolean(
				rec?.facts.types?.some(t => t.name.toLowerCase().includes(targetLower)) ||
				rec?.facts.providers?.some(p => p.name.toLowerCase().includes(targetLower)) ||
				rec?.facts.routes?.some(r => r.path.toLowerCase().includes(targetLower))
			)
			return definesTargetSymbol ? 2 : 3
		}
		if (directFileMatches.has(f)) return 4
		if (!barrel) return 5
		return 6
	}

	const orderedMatchedFiles = Array.from(matchedFiles).sort((a, b) => {
		return rankMatchedFile(a) - rankMatchedFile(b) || a.localeCompare(b)
	})

	const finalComponentDefs: ISliceComponentDef[] = []
	const finalProviders: Array<{ file: string; fact: IProviderFact }> = []
	const finalComponents: Array<{ file: string; usage: IComponentUsageFact }> = []
	const finalRoutes: ISliceRouteEntry[] = []
	const finalTypes: ISliceTypeEntry[] = []
	const finalSchemas: Array<{ file: string; table: IDatabaseTableFact }> = []
	const finalQueries: Array<{ file: string; query: IEmbeddedQueryFact }> = []
	const finalTokens = new Set<string>()

	const onlyNonVueDirectFiles =
		directFileMatches.size > 0 &&
		Array.from(directFileMatches).every(df => !df.toLowerCase().endsWith('.vue')) &&
		usageOnlyComponents.length === 0

	for (const f of orderedMatchedFiles) {
		const rec = index.files.get(f)
		if (!rec || rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue

		if (rec.facts.kind === 'vue-component' || rec.facts.kind === 'vue-page') {
			const skipNonSeedCompDef =
				onlyNonVueDirectFiles && rec.facts.kind === 'vue-component' && !seedFiles.has(f)
			const fileStem = basename(f).replace(/\.[^.]+$/, '').toLowerCase()
			const isExplicitVueTarget =
				f.toLowerCase() === targetLower ||
				basename(f).toLowerCase() === targetLower ||
				(target.includes('/') && f.toLowerCase().includes(targetLower)) ||
				(rec.facts.kind === 'vue-component' && (fileStem === targetLower || directFileMatches.has(f)))
			const hasDefs = Boolean(
				rec.facts.declaredProps?.length ||
				rec.facts.declaredEmits?.length ||
				rec.facts.declaredSlots?.length
			)
			const hasSections = Boolean(
				rec.facts.templateRange ||
				rec.facts.scriptRange ||
				(rec.facts.styleRanges && rec.facts.styleRanges.length > 0)
			)
			const cappedCallers = cappedHighFanoutCallers.get(f)
			const allAppCallers = cappedCallers || (rec.facts.kind === 'vue-component' ? getAppCallers(index, f) : [])
			if (
				!skipNonSeedCompDef &&
				(hasDefs || (seedFiles.has(f) && (rec.facts.kind === 'vue-component' || (isExplicitVueTarget && hasSections))) || allAppCallers.length > 15)
			) {
				finalComponentDefs.push({
					file: f,
					kind: rec.facts.kind,
					declaredProps: rec.facts.declaredProps,
					declaredEmits: rec.facts.declaredEmits,
					declaredSlots: rec.facts.declaredSlots,
					...(isExplicitVueTarget && hasSections
						? {
							templateRange: rec.facts.templateRange,
							scriptRange: rec.facts.scriptRange,
							scriptIsSetup: rec.facts.scriptIsSetup,
							styleRanges: rec.facts.styleRanges
						}
						: {}),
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
			const fileMatched = directFileMatches.has(f) || f.toLowerCase().includes(targetLower)
			const routesToShow =
				!fileMatched && rec.facts.routes.length > 1
					? rec.facts.routes.filter(
						r =>
							r.path.toLowerCase().includes(targetLower) ||
							(target.trim().startsWith('/') &&
								Boolean(matchApiRoute(target.trim(), [{ path: r.path, method: r.method, filePath: f }]).matched))
					)
					: rec.facts.routes
			const effectiveRoutes = routesToShow.length > 0 ? routesToShow : rec.facts.routes
			for (const r of effectiveRoutes) {
				const routeId = `${f}#route:${r.method || 'ALL'}:${r.path}`
				const usedBy = collectNodeUsedBy(index, routeId, f, isBlockedWorkspacePkg, true, true)
				const tables = collectRouteTables(index, f, r)
				finalRoutes.push({
					file: f,
					route: r,
					...(usedBy.length > 0 ? { usedBy } : {}),
					...(tables.length > 0 ? { tables } : {})
				})
			}
		}
		if (rec.facts.types) {
			const fileStem = basename(f).replace(/\.[^.]+$/, '').toLowerCase()
			const isExactFileTarget =
				f.toLowerCase() === targetLower ||
				basename(f).toLowerCase() === targetLower ||
				(rec.facts.kind === 'vue-component' && fileStem === targetLower)
			for (const t of rec.facts.types) {
				const nameMatches = t.name.toLowerCase().includes(targetLower)
				const isLocalVueReactive = t.kind === 'function' || t.kind === 'computed' || t.kind === 'watch'
				if (!isLocalVueReactive || nameMatches || isExactFileTarget || !f.endsWith('.vue')) {
					const isCallableKind = t.kind === 'function' || t.kind === 'class' || t.kind === 'computed'
					const usedBy = isCallableKind
						? collectSymbolUsedBy(index, f, t.name, isBlockedWorkspacePkg, nameMatches)
						: []
					let memberUsedBy: Record<string, string[]> | undefined
					if (t.kind === 'class' && t.members) {
						for (const m of t.members) {
							if (!m.signature) continue
							const mUsedBy = collectSymbolUsedBy(index, f, `${t.name}.${m.name}`, isBlockedWorkspacePkg, false)
							if (mUsedBy.length > 0) {
								if (!memberUsedBy) memberUsedBy = {}
								memberUsedBy[m.name] = mUsedBy
							}
						}
					}
					finalTypes.push({
						file: f,
						type: t,
						...(usedBy.length > 0 ? { usedBy } : {}),
						...(memberUsedBy ? { memberUsedBy } : {})
					})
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

	const fileOrderIndex = new Map(orderedMatchedFiles.map((f, idx) => [f, idx]))
	finalTypes.sort((a, b) => {
		const scoreType = (entry: { file: string; type: ITypeFact }): number => {
			const nameLower = entry.type.name.toLowerCase()
			const barrel = isBarrelFile(entry.file)
			if (nameLower === targetLower && !barrel) return 0
			if (nameLower === targetLower) return 1
			if (directFileMatches.has(entry.file) && nameLower.includes(targetLower)) return 2
			if (nameLower.includes(targetLower) && !barrel) return 3
			if (directFileMatches.has(entry.file) && !barrel) return 4
			if (entry.type.members?.some(m => m.name.toLowerCase().includes(targetLower))) return 5
			if (seedFiles.has(entry.file) && !barrel) return 6
			if (directFileMatches.has(entry.file)) return 7
			if (!barrel) return 8
			return 9
		}
		return (
			scoreType(a) - scoreType(b) ||
			(fileOrderIndex.get(a.file) ?? 9999) - (fileOrderIndex.get(b.file) ?? 9999) ||
			(a.type.lineStart ?? 0) - (b.type.lineStart ?? 0)
		)
	})

	const sortedRelatedTests = Array.from(matchedTests).sort()
	const relatedTestDetails: IRelatedTestDetail[] = []

	for (const testPath of sortedRelatedTests) {
		const testRec = index.files.get(testPath)
		const tf = testRec?.facts.test
		if (!tf) continue

		const detail: IRelatedTestDetail = {
			filePath: testPath,
			testKind: tf.testKind,
			runner: tf.runner
		}

		if (tf.blocks && tf.blocks.length > 0) {
			const flat = flattenTestBlocks(tf.blocks)
			const matching = flat.filter(b => b.title.toLowerCase().includes(targetLower))
			const selected = (matching.length > 0 ? matching : flat).slice(0, 4)
			detail.blocks = selected.map(b => ({
				kind: b.kind,
				title: b.title,
				lineStart: b.lineStart,
				lineEnd: b.lineEnd
			}))
		}

		if (tf.feature && tf.feature.scenarios.length > 0) {
			const matchingScenarios = tf.feature.scenarios.filter(
				sc =>
					sc.title.toLowerCase().includes(targetLower) ||
					sc.steps.some(st => st.text.toLowerCase().includes(targetLower))
			)
			const selectedScenarios = (matchingScenarios.length > 0 ? matchingScenarios : tf.feature.scenarios).slice(0, 3)
			detail.scenarios = selectedScenarios.map(sc => ({
				kind: sc.kind,
				title: sc.title,
				lineStart: sc.lineStart,
				lineEnd: sc.lineEnd,
				tags: sc.tags,
				steps: sc.steps.slice(0, 6).map(st => ({
					keyword: st.keyword,
					text: st.text,
					line: st.line,
					...(st.matchedDefinition
						? {
							matchedDefinition: {
								filePath: st.matchedDefinition.filePath,
								lineStart: st.matchedDefinition.lineStart,
								lineEnd: st.matchedDefinition.lineEnd
							}
						}
						: {})
				}))
			}))
		}

		if (tf.stepDefinitions && tf.stepDefinitions.length > 0) {
			const matchingDefs = tf.stepDefinitions.filter(
				d =>
					d.pattern.toLowerCase().includes(targetLower) ||
					d.referencedComponents?.some(c => c.toLowerCase().includes(targetLower)) ||
					d.referencedRoutes?.some(r => r.toLowerCase().includes(targetLower))
			)
			const selectedDefs = (matchingDefs.length > 0 ? matchingDefs : tf.stepDefinitions).slice(0, 4)
			detail.stepDefinitions = selectedDefs.map(d => ({
				keyword: d.keyword,
				pattern: d.pattern,
				lineStart: d.lineStart,
				lineEnd: d.lineEnd
			}))
		}

		relatedTestDetails.push(detail)
	}

	// Flag modified symbols on matched source files that have 0 linked tests
	const untestedModifiedSymbols: IUntestedModifiedSymbol[] = []
	const filesNeedingCoverageCheck = Array.from(matchedFiles).filter(f => {
		const rec = index.files.get(f)
		if (!rec || rec.facts.kind === 'test' || rec.facts.kind === 'todo' || rec.facts.kind === 'config') return false
		const linked = index.testSummary?.coverageBySource.get(f) || []
		return linked.length === 0
	})
	if (filesNeedingCoverageCheck.length > 0) {
		const workingDiff = computeWorkingTreeDiff(index, 'working')
		if (workingDiff.available) {
			const checkSet = new Set(filesNeedingCoverageCheck)
			for (const df of workingDiff.files) {
				if (!checkSet.has(df.path)) continue
				for (const sym of df.symbols) {
					untestedModifiedSymbols.push({
						filePath: df.path,
						name: sym.name,
						kind: sym.kind,
						change: sym.change,
						lineStart: sym.lineStart,
						lineEnd: sym.lineEnd
					})
				}
			}
		}
	}

	const finalAutoImports: Array<{ file: string; calls: string[] }> = []
	const finalProvideInjects: ISliceProvideInject[] = []
	const finalI18nCalls: ISliceI18nEntry[] = []
	const finalLocaleKeys: ISliceLocaleDefinition[] = []

	for (const f of orderedMatchedFiles) {
		const rec = index.files.get(f)
		if (!rec || rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue

		if (seedFiles.has(f) || directFileMatches.has(f)) {
			const fileNode = index.graph.getNode(f)
			const candidateNames = new Set<string>(rec.facts.autoImportedCalls || [])
			if (rec.facts.callSites) {
				const importedOrDeclared = new Set<string>(rec.exports)
				for (const imp of rec.imports) {
					for (const spec of imp.specifiers) importedOrDeclared.add(spec.local)
				}
				if (rec.facts.types) {
					for (const t of rec.facts.types) importedOrDeclared.add(t.name)
				}
				for (const cs of rec.facts.callSites) {
					if (!cs.receiver && !importedOrDeclared.has(cs.callee)) {
						candidateNames.add(cs.callee)
					}
				}
			}
			if (candidateNames.size > 0) {
				const usedNodes = new Set<string>(fileNode ? Array.from(fileNode.uses) : [])
				for (const n of index.graph.findNodesByFile(f)) {
					for (const u of n.uses) usedNodes.add(u)
				}
				const resolvedCalls = Array.from(candidateNames).filter(callName =>
					Array.from(usedNodes).some(u => u.endsWith(`#${callName}`) || u === `katlux#${callName}`)
				)
				if (resolvedCalls.length > 0) {
					finalAutoImports.push({ file: f, calls: resolvedCalls })
				}
			}
		}

		if ((seedFiles.has(f) || directFileMatches.has(f)) && rec.facts.i18nCalls?.length) {
			const locales = index.i18nSummary?.locales || []
			if (locales.length > 0) {
				for (const call of rec.facts.i18nCalls) {
					if (call.isDynamic) {
						finalI18nCalls.push({
							file: f,
							line: call.line,
							key: call.key,
							status: 'dynamic'
						})
						continue
					}
					const locs = index.i18nSummary?.keys.get(call.key) || []
					if (locs.length === 0) {
						finalI18nCalls.push({
							file: f,
							line: call.line,
							key: call.key,
							status: 'missing',
							missingLocales: locales
						})
					} else {
						const defined = new Set(locs.map(l => l.locale))
						const missingLocales = locales.filter(loc => !defined.has(loc))
						finalI18nCalls.push({
							file: f,
							line: call.line,
							key: call.key,
							status: missingLocales.length > 0 ? 'partial' : 'resolved',
							locations: locs,
							missingLocales: missingLocales.length > 0 ? missingLocales : undefined
						})
					}
				}
			}
		}
	}

	for (const node of index.graph.nodes.values()) {
		if (node.kind !== 'provide-key' || !node.metadata) continue
		const provides: Array<{ filePath: string; line: number }> = node.metadata.provides || []
		const injects: Array<{ filePath: string; line: number }> = node.metadata.injects || []
		const keyMatches = String(node.metadata.key || '').toLowerCase().includes(targetLower)
		const fileInSlice =
			provides.some(p => matchedFiles.has(p.filePath)) ||
			injects.some(inj => matchedFiles.has(inj.filePath))
		if (keyMatches || fileInSlice) {
			finalProvideInjects.push({
				key: String(node.metadata.key),
				provides,
				injects
			})
		}
	}
	finalProvideInjects.sort((a, b) => a.key.localeCompare(b.key))

	if (index.i18nSummary) {
		const alreadyShownKeys = new Set(finalI18nCalls.map(c => c.key))
		for (const [key, locs] of index.i18nSummary.keys.entries()) {
			if (alreadyShownKeys.has(key)) continue
			const keyMatches = key.toLowerCase().includes(targetLower)
			const fileMatches = locs.some(l => directFileMatches.has(l.filePath))
			if (keyMatches || fileMatches) {
				finalLocaleKeys.push({ key, locations: locs })
			}
		}
		finalLocaleKeys.sort((a, b) => a.key.localeCompare(b.key))
	}

	const finalStyleEntries: ISliceStyleEntry[] = []
	const scopeStyleFiles = new Set<string>([...seedFiles, ...directFileMatches])
	const hasDirectStylesheetTarget = Array.from(directFileMatches).some(
		f => f.endsWith('.css') || f.endsWith('.scss')
	)
	for (const node of index.graph.nodes.values()) {
		const styleKind = node.metadata?.styleKind
		if (!styleKind || !node.metadata) continue
		const name = node.metadata.key || node.symbolName || node.id
		const nameLower = name.toLowerCase()
		const definedIn = node.metadata.styleDefinedIn || []
		const rawUsedIn = node.metadata.styleUsedIn || []
		const usedIn = isStyleSymbolQuery
			? rawUsedIn
			: rawUsedIn.filter(u => !isBlockedWorkspacePkg(u.filePath))

		const nameMatches =
			(styleKind === 'token' && targetLower.length >= 2 && nameLower.includes(targetLower)) ||
			(styleKind === 'scss-var' && targetLower.length >= 2 && nameLower.includes(targetLower)) ||
			(styleKind === 'class' && classTargetLower.length >= 2 && nameLower.includes(classTargetLower)) ||
			(styleKind === 'scss-mixin' && mixinTargetLower.length >= 2 && nameLower.includes(mixinTargetLower))

		const fileInScope =
			definedIn.some(d => scopeStyleFiles.has(d.filePath)) ||
			usedIn.some(u => scopeStyleFiles.has(u.filePath))

		if (!nameMatches && !fileInScope) continue

		const diagnostics = node.metadata.styleDiagnostics?.filter(
			d => isStyleSymbolQuery || !isBlockedWorkspacePkg(d.filePath)
		)

		// In non-style architectural slices (e.g. "orders"), avoid flooding with normal class selectors
		// unless they match the target, belong to a directly sliced stylesheet, or carry a diagnostic warning.
		if (
			styleKind === 'class' &&
			!isStyleSymbolQuery &&
			!hasDirectStylesheetTarget &&
			!nameMatches &&
			(!diagnostics || diagnostics.length === 0)
		) {
			continue
		}

		finalStyleEntries.push({
			kind: styleKind,
			name,
			definedIn,
			usedIn,
			...(diagnostics && diagnostics.length > 0 ? { diagnostics } : {})
		})
	}

	const styleKindRank: Record<ISliceStyleEntry['kind'], number> = {
		token: 0,
		'scss-var': 1,
		'scss-mixin': 2,
		class: 3
	}
	const isExactStyleMatch = (e: ISliceStyleEntry): boolean => {
		const n = e.name.toLowerCase()
		if (e.kind === 'class') return n === classTargetLower
		if (e.kind === 'scss-mixin') return n === mixinTargetLower
		return n === targetLower
	}
	const isSubStyleMatch = (e: ISliceStyleEntry): boolean => {
		const n = e.name.toLowerCase()
		if (e.kind === 'class') return classTargetLower.length >= 2 && n.includes(classTargetLower)
		if (e.kind === 'scss-mixin') return mixinTargetLower.length >= 2 && n.includes(mixinTargetLower)
		return targetLower.length >= 2 && n.includes(targetLower)
	}
	finalStyleEntries.sort((a, b) => {
		const exactDiff = (isExactStyleMatch(a) ? 0 : 1) - (isExactStyleMatch(b) ? 0 : 1)
		if (exactDiff !== 0) return exactDiff
		const subDiff = (isSubStyleMatch(a) ? 0 : 1) - (isSubStyleMatch(b) ? 0 : 1)
		if (subDiff !== 0) return subDiff
		const diagDiff = ((a.diagnostics?.length || 0) > 0 ? 0 : 1) - ((b.diagnostics?.length || 0) > 0 ? 0 : 1)
		if (diagDiff !== 0) return diagDiff
		const kindDiff = styleKindRank[a.kind] - styleKindRank[b.kind]
		if (kindDiff !== 0) return kindDiff
		return a.name.localeCompare(b.name)
	})

	return {
		target,
		targetLower,
		matchedFiles,
		seedFiles,
		cappedHighFanoutCallers,
		matchedClasses,
		matchedTasks,
		allMatchedTokens: Array.from(new Set([...matchedTokens, ...finalTokens])).sort(),
		sortedRelatedTests,
		relatedTestDetails,
		untestedModifiedSymbols,
		finalComponentDefs,
		finalProviders,
		finalComponents,
		finalRoutes,
		finalTypes,
		finalSchemas,
		finalQueries,
		finalAutoImports,
		finalProvideInjects,
		finalI18nCalls,
		finalLocaleKeys,
		finalStyleEntries,
		finalPackageManifests,
		finalPackageDeps,
		finalCircularImports
	}
}

