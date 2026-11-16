/**
 * Structural before/after AST fact diffing and unified=0 hunk attribution.
 */

import type {
	IComponentUsageFact,
	IDatabaseTableFact,
	IFileFacts,
	IFileImport,
	IProjectGraph,
	IProjectMember,
	IProviderFact,
	IRouteFact,
	ITypeFact
} from '../types.js'
import type { IDiffHunk, IDiffSymbolChange, TDiffFileStatus } from './types.js'

export interface IExtractedFileFacts {
	imports: IFileImport[]
	exports: string[]
	facts: IFileFacts
}

const SYNTHETIC_PREFIXES = ['type#', 'class#', 'component#', 'katlux#', 'db#', 'todo#']

/**
 * Checks whether a graph node ID represents an external caller file/symbol rather than
 * a self-declaration edge or synthetic lookup key.
 */
export function isExternalCallerId(callerId: string, declaringFile: string): boolean {
	if (!callerId || callerId === declaringFile) return false
	if (callerId.startsWith(`${declaringFile}#`)) return false
	for (const prefix of SYNTHETIC_PREFIXES) {
		if (callerId.startsWith(prefix)) return false
	}
	return true
}

/**
 * Returns sorted external caller file paths (deduplicated) that reference `symbolId` in the current graph.
 */
export function getExternalCallersForSymbol(
	graph: IProjectGraph,
	symbolId: string,
	declaringFile: string
): string[] {
	const node = graph.getNode(symbolId)
	if (!node) return []
	const callers = new Set<string>()
	for (const rawCaller of node.usedBy) {
		if (!isExternalCallerId(rawCaller, declaringFile)) continue
		const [callerFile] = rawCaller.split('#')
		if (callerFile && callerFile !== declaringFile) {
			callers.add(callerFile)
		}
	}
	return Array.from(callers).sort()
}

function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
	return aStart <= bEnd && bStart <= aEnd
}

interface IHunkAttribution {
	matched: boolean
	added: number
	removed: number
	lines: string[]
}

/**
 * Attributes unified=0 diff hunks to a symbol's new-side and old-side line ranges.
 * Pure deletions (`newCount === 0`) are attributed via the old-side line range.
 */
function attributeHunksToRange(
	hunks: IDiffHunk[],
	newStart?: number,
	newEnd?: number,
	oldStart?: number,
	oldEnd?: number
): IHunkAttribution {
	let matched = false
	let added = 0
	let removed = 0
	const lines: string[] = []

	for (const h of hunks) {
		let overlaps = false
		if (h.newCount > 0 && newStart !== undefined && newEnd !== undefined) {
			const hNewEnd = h.newStart + h.newCount - 1
			if (rangesOverlap(h.newStart, hNewEnd, newStart, newEnd)) {
				overlaps = true
			}
		} else if (h.newCount === 0 && h.oldCount > 0 && oldStart !== undefined && oldEnd !== undefined) {
			// Pure deletion hunk: attribute via old-side line range
			const hOldEnd = h.oldStart + h.oldCount - 1
			if (rangesOverlap(h.oldStart, hOldEnd, oldStart, oldEnd)) {
				overlaps = true
			}
		} else if (h.oldCount > 0 && oldStart !== undefined && oldEnd !== undefined) {
			const hOldEnd = h.oldStart + h.oldCount - 1
			if (rangesOverlap(h.oldStart, hOldEnd, oldStart, oldEnd)) {
				overlaps = true
			}
		}

		if (overlaps) {
			matched = true
			added += h.newCount
			removed += h.oldCount
			for (const l of h.lines) {
				if (lines.length < 40) lines.push(l)
			}
		}
	}

	return { matched, added, removed, lines }
}

function formatHunkSnippet(lines: string[]): string | undefined {
	if (lines.length === 0) return undefined
	return lines.join('\n')
}

function diffMembersSummary(oldMembers?: IProjectMember[], newMembers?: IProjectMember[]): string | null {
	const oldMap = new Map((oldMembers || []).map(m => [m.name, m]))
	const newMap = new Map((newMembers || []).map(m => [m.name, m]))
	const added: string[] = []
	const removed: string[] = []
	const changed: string[] = []

	for (const [name, nm] of newMap.entries()) {
		const om = oldMap.get(name)
		if (!om) {
			added.push(name)
		} else if (om.type !== nm.type || om.signature !== nm.signature || Boolean(om.optional) !== Boolean(nm.optional)) {
			changed.push(name)
		}
	}
	for (const name of oldMap.keys()) {
		if (!newMap.has(name)) removed.push(name)
	}

	if (added.length === 0 && removed.length === 0 && changed.length === 0) return null
	const parts: string[] = []
	if (added.length > 0) parts.push(`+${added.join(', ')}`)
	if (removed.length > 0) parts.push(`-${removed.join(', ')}`)
	if (changed.length > 0) parts.push(`~${changed.join(', ')}`)
	return `members changed (${parts.join('; ')})`
}

function diffComponentUsage(oldU: IComponentUsageFact, newU: IComponentUsageFact): {
	change: 'props' | 'slots' | 'events' | 'binding'
	detail: string
} | null {
	const oldProps = new Map(oldU.props.map(p => [p.name, `${Boolean(p.isBound)}:${p.value ?? ''}`]))
	const newProps = new Map(newU.props.map(p => [p.name, `${Boolean(p.isBound)}:${p.value ?? ''}`]))
	const changedProps: string[] = []

	for (const [name, val] of newProps.entries()) {
		if (!oldProps.has(name)) changedProps.push(`+${name}`)
		else if (oldProps.get(name) !== val) changedProps.push(name)
	}
	for (const name of oldProps.keys()) {
		if (!newProps.has(name)) changedProps.push(`-${name}`)
	}
	if (changedProps.length > 0) {
		return { change: 'props', detail: `props changed: ${changedProps.join(', ')}` }
	}

	const oldSlots = new Set(oldU.slots.map(s => s.name))
	const newSlots = new Set(newU.slots.map(s => s.name))
	const changedSlots: string[] = []
	for (const s of newSlots) if (!oldSlots.has(s)) changedSlots.push(`+${s}`)
	for (const s of oldSlots) if (!newSlots.has(s)) changedSlots.push(`-${s}`)
	if (changedSlots.length > 0) {
		return { change: 'slots', detail: `slots changed: ${changedSlots.join(', ')}` }
	}

	const oldEvents = new Map(oldU.events.map(e => [e.name, e.handler ?? '']))
	const newEvents = new Map(newU.events.map(e => [e.name, e.handler ?? '']))
	const changedEvents: string[] = []
	for (const [name, h] of newEvents.entries()) {
		if (!oldEvents.has(name) || oldEvents.get(name) !== h) changedEvents.push(name)
	}
	for (const name of oldEvents.keys()) {
		if (!newEvents.has(name)) changedEvents.push(`-${name}`)
	}
	if (changedEvents.length > 0) {
		return { change: 'events', detail: `events changed: ${changedEvents.join(', ')}` }
	}

	if (oldU.dataProviderBinding !== newU.dataProviderBinding) {
		return {
			change: 'binding',
			detail: `dataProvider changed: ${oldU.dataProviderBinding || 'none'} -> ${newU.dataProviderBinding || 'none'}`
		}
	}

	return null
}

function diffTableColumns(oldT: IDatabaseTableFact, newT: IDatabaseTableFact): string | null {
	const oldCols = new Map(oldT.columns.map(c => [c.name, `${c.type}:${Boolean(c.isNullable)}`]))
	const newCols = new Map(newT.columns.map(c => [c.name, `${c.type}:${Boolean(c.isNullable)}`]))
	const changed: string[] = []
	for (const [name, sig] of newCols.entries()) {
		if (!oldCols.has(name)) changed.push(`+${name}`)
		else if (oldCols.get(name) !== sig) changed.push(`~${name}`)
	}
	for (const name of oldCols.keys()) {
		if (!newCols.has(name)) changed.push(`-${name}`)
	}
	return changed.length > 0 ? `columns changed: ${changed.join(', ')}` : null
}

function findRenamedTypeCandidate(
	newT: ITypeFact,
	removedTypes: ITypeFact[],
	alreadyMatchedRemoved: Set<string>
): ITypeFact | undefined {
	const candidates = removedTypes.filter(oldT => !alreadyMatchedRemoved.has(oldT.name) && oldT.kind === newT.kind)
	if (candidates.length === 0) return undefined

	if (newT.kind === 'function' && newT.signature) {
		const sigMatch = candidates.find(c => c.signature === newT.signature)
		if (sigMatch) return sigMatch
	}

	if (newT.members && newT.members.length > 0) {
		const newNames = new Set(newT.members.map(m => m.name))
		for (const c of candidates) {
			if (!c.members || c.members.length === 0) continue
			let shared = 0
			for (const m of c.members) {
				if (newNames.has(m.name)) shared++
			}
			if (shared > 0 && shared >= Math.ceil(Math.max(newNames.size, c.members.length) * 0.6)) {
				return c
			}
		}
	}

	return undefined
}

export interface IDiffFileFactsInput {
	relPath: string
	oldPath?: string
	status: TDiffFileStatus
	hunks: IDiffHunk[]
	oldExtracted: IExtractedFileFacts | null
	newExtracted: IExtractedFileFacts | null
	graph: IProjectGraph
}

/**
 * Computes structural symbol deltas for a single changed file by joining unified=0 hunks
 * with before/after AST facts (`types`, `providers`, `exports`, `componentUsages`, `routes`, `database.schemas`).
 */
export function diffFileFacts(input: IDiffFileFactsInput): IDiffSymbolChange[] {
	const { relPath, oldPath, status, hunks, oldExtracted, newExtracted, graph } = input
	const changes: IDiffSymbolChange[] = []
	const codeLang: 'vue' | 'ts' = relPath.endsWith('.vue') ? 'vue' : 'ts'
	const oldRelPath = oldPath || relPath

	const oldExports = new Set(oldExtracted?.exports || [])
	const newExports = new Set(newExtracted?.exports || [])
	const oldFacts = oldExtracted?.facts
	const newFacts = newExtracted?.facts

	const handledNames = new Set<string>()

	// 1. Types, interfaces, classes, enums, functions
	const oldTypes = oldFacts?.types || []
	const newTypes = newFacts?.types || []
	const oldTypeMap = new Map(oldTypes.map(t => [t.name, t]))
	const newTypeMap = new Map(newTypes.map(t => [t.name, t]))
	const removedTypes = oldTypes.filter(t => !newTypeMap.has(t.name))
	const renamedFromNames = new Set<string>()

	for (const newT of newTypes) {
		handledNames.add(newT.name)
		const oldT = oldTypeMap.get(newT.name)
		const symbolId = `${relPath}#${newT.name}`

		if (!oldT) {
			// Check if renamed from a removed symbol of the same kind
			const renamedFrom = status !== 'added' && status !== 'untracked'
				? findRenamedTypeCandidate(newT, removedTypes, renamedFromNames)
				: undefined

			if (renamedFrom) {
				renamedFromNames.add(renamedFrom.name)
				handledNames.add(renamedFrom.name)
				const oldId = `${oldRelPath}#${renamedFrom.name}`
				const stillImportedBy = oldExports.has(renamedFrom.name)
					? getExternalCallersForSymbol(graph, oldId, relPath)
					: []
				const attr = attributeHunksToRange(hunks, newT.lineStart, newT.lineEnd)
				changes.push({
					id: symbolId,
					name: newT.name,
					kind: newT.kind,
					change: 'renamed',
					lineStart: newT.lineStart,
					lineEnd: newT.lineEnd,
					added: attr.added,
					removed: attr.removed,
					detail: `renamed from ${renamedFrom.name}`,
					stillImportedBy: stillImportedBy.length > 0 ? stillImportedBy : undefined,
					hunkSnippet: formatHunkSnippet(attr.lines),
					codeLang
				})
				continue
			}

			const attr = attributeHunksToRange(hunks, newT.lineStart, newT.lineEnd)
			const isExport = newExports.has(newT.name)
			changes.push({
				id: symbolId,
				name: newT.name,
				kind: newT.kind,
				change: isExport ? 'added-export' : 'added',
				lineStart: newT.lineStart,
				lineEnd: newT.lineEnd,
				added: attr.added || undefined,
				removed: attr.removed || undefined,
				signatureAfter: newT.signature,
				detail: isExport ? 'added export' : 'added',
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang
			})
			continue
		}

		// Both oldT and newT exist
		const attr = attributeHunksToRange(hunks, newT.lineStart, newT.lineEnd, oldT.lineStart, oldT.lineEnd)
		const wasExport = oldExports.has(newT.name)
		const isExport = newExports.has(newT.name)

		if (oldT.signature !== newT.signature && (oldT.signature || newT.signature)) {
			changes.push({
				id: symbolId,
				name: newT.name,
				kind: newT.kind,
				change: 'signature',
				lineStart: newT.lineStart,
				lineEnd: newT.lineEnd,
				added: attr.added,
				removed: attr.removed,
				signatureBefore: oldT.signature,
				signatureAfter: newT.signature,
				detail: `signature changed: ${oldT.signature || '()'} -> ${newT.signature || '()'}`,
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang
			})
		} else {
			const memberDiff = diffMembersSummary(oldT.members, newT.members)
			if (memberDiff) {
				changes.push({
					id: symbolId,
					name: newT.name,
					kind: newT.kind,
					change: 'members',
					lineStart: newT.lineStart,
					lineEnd: newT.lineEnd,
					added: attr.added,
					removed: attr.removed,
					detail: memberDiff,
					hunkSnippet: formatHunkSnippet(attr.lines),
					codeLang
				})
			} else if (!wasExport && isExport) {
				changes.push({
					id: symbolId,
					name: newT.name,
					kind: newT.kind,
					change: 'added-export',
					lineStart: newT.lineStart,
					lineEnd: newT.lineEnd,
					added: attr.added,
					removed: attr.removed,
					detail: 'added export',
					hunkSnippet: formatHunkSnippet(attr.lines),
					codeLang
				})
			} else if (wasExport && !isExport) {
				const stillImportedBy = getExternalCallersForSymbol(graph, symbolId, relPath)
				changes.push({
					id: symbolId,
					name: newT.name,
					kind: newT.kind,
					change: 'removed-export',
					lineStart: newT.lineStart,
					lineEnd: newT.lineEnd,
					added: attr.added,
					removed: attr.removed,
					detail: 'removed export',
					stillImportedBy: stillImportedBy.length > 0 ? stillImportedBy : undefined,
					hunkSnippet: formatHunkSnippet(attr.lines),
					codeLang
				})
			} else if (attr.matched) {
				changes.push({
					id: symbolId,
					name: newT.name,
					kind: newT.kind,
					change: 'body',
					lineStart: newT.lineStart,
					lineEnd: newT.lineEnd,
					added: attr.added,
					removed: attr.removed,
					signatureAfter: newT.signature,
					detail: `body, +${attr.added}/-${attr.removed}`,
					hunkSnippet: formatHunkSnippet(attr.lines),
					codeLang
				})
			}
		}
	}

	for (const oldT of removedTypes) {
		if (renamedFromNames.has(oldT.name)) continue
		handledNames.add(oldT.name)
		const oldId = `${oldRelPath}#${oldT.name}`
		if (newExports.has(oldT.name)) {
			// Symbol was moved/re-exported rather than removed
			changes.push({
				id: `${relPath}#${oldT.name}`,
				name: oldT.name,
				kind: oldT.kind,
				change: 'body',
				detail: 're-exported',
				codeLang
			})
			continue
		}
		const isExport = oldExports.has(oldT.name)
		const stillImportedBy = getExternalCallersForSymbol(graph, oldId, relPath)
		const attr = attributeHunksToRange(hunks, undefined, undefined, oldT.lineStart, oldT.lineEnd)
		changes.push({
			id: oldId,
			name: oldT.name,
			kind: oldT.kind,
			change: isExport ? 'removed-export' : 'removed',
			lineStart: oldT.lineStart,
			lineEnd: oldT.lineEnd,
			added: attr.added || undefined,
			removed: attr.removed || undefined,
			signatureBefore: oldT.signature,
			detail: isExport ? 'removed export' : 'removed',
			stillImportedBy: stillImportedBy.length > 0 ? stillImportedBy : undefined,
			hunkSnippet: formatHunkSnippet(attr.lines),
			codeLang
		})
	}

	// 2. DataProviders
	const oldProviders = oldFacts?.providers || []
	const newProviders = newFacts?.providers || []
	const oldProvMap = new Map(oldProviders.map(p => [p.name, p]))
	const newProvMap = new Map(newProviders.map(p => [p.name, p]))

	for (const newP of newProviders) {
		handledNames.add(newP.name)
		const oldP = oldProvMap.get(newP.name)
		const provId = `${relPath}#${newP.name}`
		const attr = attributeHunksToRange(hunks, newP.lineStart, newP.lineEnd, oldP?.lineStart, oldP?.lineEnd)

		if (!oldP) {
			const isExport = newExports.has(newP.name)
			changes.push({
				id: provId,
				name: `${newP.name} = ${newP.type}`,
				kind: 'provider',
				change: isExport ? 'added-export' : 'added',
				lineStart: newP.lineStart,
				lineEnd: newP.lineEnd,
				added: attr.added || undefined,
				removed: attr.removed || undefined,
				detail: isExport ? 'added export' : 'added provider',
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang
			})
			continue
		}

		const optsChanged = JSON.stringify(oldP.options || {}) !== JSON.stringify(newP.options || {})
		const typeChanged = oldP.type !== newP.type
		const urlChanged = oldP.apiUrl?.url !== newP.apiUrl?.url

		if (typeChanged) {
			changes.push({
				id: provId,
				name: `${newP.name} = ${newP.type}`,
				kind: 'provider',
				change: 'options',
				lineStart: newP.lineStart,
				lineEnd: newP.lineEnd,
				added: attr.added,
				removed: attr.removed,
				detail: `provider type changed: ${oldP.type} -> ${newP.type}`,
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang
			})
		} else if (optsChanged) {
			changes.push({
				id: provId,
				name: `${newP.name} = ${newP.type}`,
				kind: 'provider',
				change: 'options',
				lineStart: newP.lineStart,
				lineEnd: newP.lineEnd,
				added: attr.added,
				removed: attr.removed,
				detail: 'options changed',
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang
			})
		} else if (urlChanged) {
			changes.push({
				id: provId,
				name: `${newP.name} = ${newP.type}`,
				kind: 'provider',
				change: 'apiUrl',
				lineStart: newP.lineStart,
				lineEnd: newP.lineEnd,
				added: attr.added,
				removed: attr.removed,
				detail: `apiUrl changed: ${oldP.apiUrl?.url || 'none'} -> ${newP.apiUrl?.url || 'none'}`,
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang
			})
		} else if (attr.matched) {
			changes.push({
				id: provId,
				name: `${newP.name} = ${newP.type}`,
				kind: 'provider',
				change: 'body',
				lineStart: newP.lineStart,
				lineEnd: newP.lineEnd,
				added: attr.added,
				removed: attr.removed,
				detail: `body, +${attr.added}/-${attr.removed}`,
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang
			})
		}
	}

	for (const oldP of oldProviders) {
		if (newProvMap.has(oldP.name)) continue
		handledNames.add(oldP.name)
		const oldId = `${oldRelPath}#${oldP.name}`
		const isExport = oldExports.has(oldP.name)
		const stillImportedBy = getExternalCallersForSymbol(graph, oldId, relPath)
		const attr = attributeHunksToRange(hunks, undefined, undefined, oldP.lineStart, oldP.lineEnd)
		changes.push({
			id: oldId,
			name: `${oldP.name} = ${oldP.type}`,
			kind: 'provider',
			change: isExport ? 'removed-export' : 'removed',
			lineStart: oldP.lineStart,
			lineEnd: oldP.lineEnd,
			added: attr.added || undefined,
			removed: attr.removed || undefined,
			detail: isExport ? 'removed export' : 'removed provider',
			stillImportedBy: stillImportedBy.length > 0 ? stillImportedBy : undefined,
			hunkSnippet: formatHunkSnippet(attr.lines),
			codeLang
		})
	}

	// 3. Plain exports not covered by types or providers
	for (const exp of newExports) {
		if (!handledNames.has(exp) && !oldExports.has(exp)) {
			changes.push({
				id: `${relPath}#${exp}`,
				name: exp,
				kind: 'export',
				change: 'added-export',
				detail: 'added export',
				codeLang
			})
		}
	}
	for (const exp of oldExports) {
		if (!handledNames.has(exp) && !newExports.has(exp)) {
			const oldId = `${oldRelPath}#${exp}`
			const stillImportedBy = getExternalCallersForSymbol(graph, oldId, relPath)
			changes.push({
				id: oldId,
				name: exp,
				kind: 'export',
				change: 'removed-export',
				detail: 'removed export',
				stillImportedBy: stillImportedBy.length > 0 ? stillImportedBy : undefined,
				codeLang
			})
		}
	}

	// 4. Vue template component usages (<K*> and custom components)
	const oldUsages = oldFacts?.componentUsages || []
	const newUsages = newFacts?.componentUsages || []
	const oldByComp = new Map<string, IComponentUsageFact[]>()
	const newByComp = new Map<string, IComponentUsageFact[]>()
	for (const u of oldUsages) {
		const list = oldByComp.get(u.name) || []
		list.push(u)
		oldByComp.set(u.name, list)
	}
	for (const u of newUsages) {
		const list = newByComp.get(u.name) || []
		list.push(u)
		newByComp.set(u.name, list)
	}

	const allCompNames = new Set([...oldByComp.keys(), ...newByComp.keys()])
	for (const compName of allCompNames) {
		const oldList = oldByComp.get(compName) || []
		const newList = newByComp.get(compName) || []
		const pairCount = Math.min(oldList.length, newList.length)

		for (let i = 0; i < pairCount; i++) {
			const oldU = oldList[i]
			const newU = newList[i]
			const attr = attributeHunksToRange(hunks, newU.lineStart, newU.lineEnd, oldU.lineStart, oldU.lineEnd)
			const compDelta = diffComponentUsage(oldU, newU)
			if (compDelta) {
				changes.push({
					id: `${relPath}#<${compName}>@L${newU.lineStart}`,
					name: `<${compName}>`,
					kind: 'component',
					change: compDelta.change,
					lineStart: newU.lineStart,
					lineEnd: newU.lineEnd,
					added: attr.added,
					removed: attr.removed,
					detail: compDelta.detail,
					hunkSnippet: formatHunkSnippet(attr.lines),
					codeLang: 'vue'
				})
			} else if (attr.matched && newU.isKatlux) {
				changes.push({
					id: `${relPath}#<${compName}>@L${newU.lineStart}`,
					name: `<${compName}>`,
					kind: 'component',
					change: 'body',
					lineStart: newU.lineStart,
					lineEnd: newU.lineEnd,
					added: attr.added,
					removed: attr.removed,
					detail: `template, +${attr.added}/-${attr.removed}`,
					hunkSnippet: formatHunkSnippet(attr.lines),
					codeLang: 'vue'
				})
			}
		}

		for (let i = pairCount; i < newList.length; i++) {
			const newU = newList[i]
			const attr = attributeHunksToRange(hunks, newU.lineStart, newU.lineEnd)
			changes.push({
				id: `${relPath}#<${compName}>@L${newU.lineStart}`,
				name: `<${compName}>`,
				kind: 'component',
				change: 'added',
				lineStart: newU.lineStart,
				lineEnd: newU.lineEnd,
				added: attr.added || undefined,
				removed: attr.removed || undefined,
				detail: 'added component usage',
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang: 'vue'
			})
		}

		for (let i = pairCount; i < oldList.length; i++) {
			const oldU = oldList[i]
			const attr = attributeHunksToRange(hunks, undefined, undefined, oldU.lineStart, oldU.lineEnd)
			changes.push({
				id: `${oldRelPath}#<${compName}>@L${oldU.lineStart}`,
				name: `<${compName}>`,
				kind: 'component',
				change: 'removed',
				lineStart: oldU.lineStart,
				lineEnd: oldU.lineEnd,
				added: attr.added || undefined,
				removed: attr.removed || undefined,
				detail: 'removed component usage',
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang: 'vue'
			})
		}
	}

	// 5. Server routes
	const oldRoutes = oldFacts?.routes || []
	const newRoutes = newFacts?.routes || []
	const routeKey = (r: IRouteFact) => `${r.method || 'ALL'}:${r.path}`
	const oldRouteMap = new Map(oldRoutes.map(r => [routeKey(r), r]))
	const newRouteMap = new Map(newRoutes.map(r => [routeKey(r), r]))

	for (const [key, newR] of newRouteMap.entries()) {
		const oldR = oldRouteMap.get(key)
		const routeId = `${relPath}#route:${key}`
		const attr = attributeHunksToRange(hunks, newR.lineStart, newR.lineEnd, oldR?.lineStart, oldR?.lineEnd)
		if (!oldR) {
			changes.push({
				id: routeId,
				name: `${newR.method || 'ALL'} ${newR.path}`,
				kind: 'route',
				change: 'added',
				lineStart: newR.lineStart,
				lineEnd: newR.lineEnd,
				added: attr.added || undefined,
				detail: 'added route',
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang
			})
		} else if (attr.matched || oldR.usesDataFilter !== newR.usesDataFilter) {
			changes.push({
				id: routeId,
				name: `${newR.method || 'ALL'} ${newR.path}`,
				kind: 'route',
				change: 'route',
				lineStart: newR.lineStart,
				lineEnd: newR.lineEnd,
				added: attr.added,
				removed: attr.removed,
				detail: `handler, +${attr.added}/-${attr.removed}`,
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang
			})
		}
	}

	for (const [key, oldR] of oldRouteMap.entries()) {
		if (newRouteMap.has(key)) continue
		const attr = attributeHunksToRange(hunks, undefined, undefined, oldR.lineStart, oldR.lineEnd)
		changes.push({
			id: `${oldRelPath}#route:${key}`,
			name: `${oldR.method || 'ALL'} ${oldR.path}`,
			kind: 'route',
			change: 'removed',
			lineStart: oldR.lineStart,
			lineEnd: oldR.lineEnd,
			removed: attr.removed || undefined,
			detail: 'removed route',
			hunkSnippet: formatHunkSnippet(attr.lines),
			codeLang
		})
	}

	// 6. Database schemas
	const oldSchemas = oldFacts?.database?.schemas || []
	const newSchemas = newFacts?.database?.schemas || []
	const oldSchemaMap = new Map(oldSchemas.map(s => [s.name, s]))
	const newSchemaMap = new Map(newSchemas.map(s => [s.name, s]))

	for (const [name, newS] of newSchemaMap.entries()) {
		const oldS = oldSchemaMap.get(name)
		const attr = attributeHunksToRange(hunks, newS.lineStart, newS.lineEnd, oldS?.lineStart, oldS?.lineEnd)
		const schemaId = `db#${name}`
		if (!oldS) {
			changes.push({
				id: schemaId,
				name,
				kind: 'schema',
				change: 'added',
				lineStart: newS.lineStart,
				lineEnd: newS.lineEnd,
				added: attr.added || undefined,
				detail: 'added schema',
				hunkSnippet: formatHunkSnippet(attr.lines),
				codeLang
			})
		} else {
			const colDetail = diffTableColumns(oldS, newS)
			if (colDetail || attr.matched) {
				changes.push({
					id: schemaId,
					name,
					kind: 'schema',
					change: colDetail ? 'columns' : 'body',
					lineStart: newS.lineStart,
					lineEnd: newS.lineEnd,
					added: attr.added,
					removed: attr.removed,
					detail: colDetail || `body, +${attr.added}/-${attr.removed}`,
					hunkSnippet: formatHunkSnippet(attr.lines),
					codeLang
				})
			}
		}
	}

	for (const [name, oldS] of oldSchemaMap.entries()) {
		if (newSchemaMap.has(name)) continue
		const attr = attributeHunksToRange(hunks, undefined, undefined, oldS.lineStart, oldS.lineEnd)
		changes.push({
			id: `db#${name}`,
			name,
			kind: 'schema',
			change: 'removed',
			lineStart: oldS.lineStart,
			lineEnd: oldS.lineEnd,
			removed: attr.removed || undefined,
			detail: 'removed schema',
			hunkSnippet: formatHunkSnippet(attr.lines),
			codeLang
		})
	}

	return changes
}

