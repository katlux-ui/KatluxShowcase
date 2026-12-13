/**
 * Handlers for 'types' and 'sql' (database) scopes of katlux_inspect_project.
 */

import { resolveExternalTypeDeclaration } from '../../introspection/scanner.js'
import { getTableAlterations, getTableSeedCount } from './helpers.js'
import type {
	IWorkspaceIndex,
	ITypeFact,
	IExternalTypeDeclaration,
	IDatabaseTableFact,
	IEmbeddedQueryFact
} from '../../introspection/types.js'

function isNominalTypeDeclaration(kind: ITypeFact['kind']): boolean {
	return kind === 'interface' || kind === 'type' || kind === 'enum' || kind === 'class'
}

export function handleTypes(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const targetLower = target?.toLowerCase()
	const results: Array<{
		filePath: string
		type: ITypeFact
		usedBy: string[]
	}> = []

	const hasConnectedTypes = Array.from(index.files.values()).some(
		r => r.facts.types?.some(t => isNominalTypeDeclaration(t.kind) && t.isKatluxConnected)
	)

	const sortedFiles = Array.from(index.files.keys()).sort()
	for (const filePath of sortedFiles) {
		const rec = index.files.get(filePath)!
		if (rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue
		if (!rec.facts.types || rec.facts.types.length === 0) continue

		for (const t of rec.facts.types) {
			let matched = false
			if (targetLower) {
				matched =
					t.name.toLowerCase().includes(targetLower) ||
					filePath.toLowerCase().includes(targetLower)
			} else {
				if (!isNominalTypeDeclaration(t.kind)) continue
				matched = hasConnectedTypes ? Boolean(t.isKatluxConnected) : true
			}

			if (matched) {
				const node = index.graph.getNode(`${filePath}#${t.name}`) || index.graph.getNode(`type#${t.name}`)
				const callers = new Set<string>()
				if (node) {
					for (const callerId of node.usedBy) {
						const [callerFile] = callerId.split('#')
						if (callerFile !== filePath && !callerFile.startsWith('type#') && index.files.has(callerFile)) {
							callers.add(callerFile)
						}
					}
				}
				results.push({
					filePath,
					type: t,
					usedBy: Array.from(callers).sort()
				})
			}
		}
	}

	if (targetLower && results.length > 1) {
		results.sort((a, b) => {
			const rank = (item: { filePath: string; type: ITypeFact }): number => {
				const nameLower = item.type.name.toLowerCase()
				if (nameLower === targetLower) return isNominalTypeDeclaration(item.type.kind) ? 0 : 1
				if (nameLower.includes(targetLower)) return isNominalTypeDeclaration(item.type.kind) ? 2 : 3
				return isNominalTypeDeclaration(item.type.kind) ? 4 : 5
			}
			return (
				rank(a) - rank(b) ||
				a.filePath.localeCompare(b.filePath) ||
				(a.type.lineStart ?? 0) - (b.type.lineStart ?? 0)
			)
		})
	}

	let externalTypeResult: IExternalTypeDeclaration | null = null
	if (targetLower && results.length === 0) {
		for (const rec of index.files.values()) {
			for (const imp of rec.imports) {
				const matchingSpec = imp.specifiers.find(
					s => s.imported.toLowerCase() === targetLower || s.local.toLowerCase() === targetLower
				)
				if (
					matchingSpec &&
					!imp.source.startsWith('.') &&
					!imp.source.startsWith('~/') &&
					!imp.source.startsWith('@/')
				) {
					const extSymbol = matchingSpec.imported
					const cached = index.externalTypes.get(`${imp.source}#${extSymbol}`)
					if (cached) {
						externalTypeResult = cached
						break
					}
					externalTypeResult = resolveExternalTypeDeclaration(index.root, imp.source, extSymbol)
					if (externalTypeResult) {
						index.externalTypes.set(`${imp.source}#${extSymbol}`, externalTypeResult)
						break
					}
				}
			}
			if (externalTypeResult) break
		}
	}

	const startIdx = Math.min(offset, results.length)
	const endIdx = Math.min(offset + limit, results.length)

	if (format === 'json') {
		return JSON.stringify(
			{
				total: results.length + (externalTypeResult ? 1 : 0),
				offset,
				limit,
				types: results.slice(startIdx, endIdx),
				externalType: externalTypeResult
			},
			null,
			2
		)
	}

	const outputBlocks: string[] = []
	const showingStr = (offset > 0 || results.length > limit)
		? ` (showing ${startIdx + 1}–${endIdx} of ${results.length})`
		: ''
	const header = target
		? `[types] Matching Types & Interfaces for "${target}" (${results.length}${showingStr}):`
		: hasConnectedTypes
			? `[types] Katlux-Connected Types & Interfaces (${results.length}${showingStr}):`
			: `[types] Workspace Types & Interfaces (${results.length}${showingStr}):`
	outputBlocks.push(header)

	if (results.length === 0 && !externalTypeResult) {
		outputBlocks.push(
			target
				? `  No types or interfaces matched target "${target}".`
				: `  No types or interfaces found. Specify target="<Name>" to search external packages.`
		)
	}

	for (const item of results.slice(startIdx, endIdx)) {
		const t = item.type
		const usedByStr = item.usedBy.length > 0 ? ` (used by: ${item.usedBy.join(', ')})` : ''
		const depStr = t.deprecated ? ` [deprecated: ${t.deprecated}]` : ''
		let headerLine: string
		if (t.kind === 'function') {
			const sig = t.signature || '()'
			headerLine = `  fn ${t.name}${sig}${depStr}${usedByStr} [L${t.lineStart ?? 1}-L${t.lineEnd ?? 1}]`
		} else if (t.kind === 'watch') {
			const watchLabel = t.name.startsWith('watch')
				? (t.name === 'watchEffect' ? 'watchEffect()' : t.name)
				: `watch ${t.name}${t.signature || ''}`
			headerLine = `  L${t.lineStart ?? 1}-L${t.lineEnd ?? 1} ${watchLabel}${depStr}${usedByStr}`
		} else {
			headerLine = `  L${t.lineStart ?? 1}-L${t.lineEnd ?? 1} ${t.kind} ${t.name}${depStr}${usedByStr}`
		}
		const blockLines = [
			`[types] ${item.filePath}`,
			headerLine
		]

		if (t.members && t.members.length > 0) {
			for (const m of t.members.slice(0, 15)) {
				const mDep = m.deprecated ? ` [deprecated: ${m.deprecated}]` : ''
				const rangeStr = (m.lineStart && m.lineEnd) ? ` [L${m.lineStart}-L${m.lineEnd}]` : ''
				if (m.signature) {
					blockLines.push(`    ${m.name}${m.signature}${mDep}${rangeStr}`)
				} else if (m.type) {
					blockLines.push(`    ${m.name}${m.optional ? '?' : ''}: ${m.type}${mDep}${rangeStr}`)
				} else {
					blockLines.push(`    ${m.name}${mDep}${rangeStr}`)
				}
			}
			if (t.members.length > 15) {
				blockLines.push(`    … and ${t.members.length - 15} more members`)
			}
		}

		outputBlocks.push(blockLines.join('\n'))
	}

	if (endIdx < results.length) {
		outputBlocks.push(`… ${results.length - endIdx} more types (truncated) — narrow with target:"${target || ''}" or pass offset=${endIdx}`)
	}

	if (externalTypeResult) {
		const ext = externalTypeResult
		const extDep = ext.deprecated ? ` [deprecated: ${ext.deprecated}]` : ''
		const blockLines = [
			`[external-type] ${ext.packageName}#${ext.symbolName} (${ext.filePath})`,
			`  ${ext.kind} ${ext.symbolName}${extDep}`
		]
		for (const f of ext.fields.slice(0, 15)) {
			const fDep = f.deprecated ? ` [deprecated: ${f.deprecated}]` : ''
			blockLines.push(`    ${f.name}${f.optional ? '?' : ''}: ${f.type || 'any'}${fDep}`)
		}
		outputBlocks.push(blockLines.join('\n'))
	}

	return outputBlocks.join('\n\n')
}

export function handleDatabase(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const targetLower = target?.toLowerCase()
	const results: Array<{
		filePath: string
		table: IDatabaseTableFact
	}> = []
	const embeddedQueries: Array<{
		filePath: string
		query: IEmbeddedQueryFact
	}> = []

	const sortedFiles = Array.from(index.files.keys()).sort()
	for (const filePath of sortedFiles) {
		const rec = index.files.get(filePath)!
		if (rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue

		if (rec.facts.database?.schemas && rec.facts.database.schemas.length > 0) {
			for (const s of rec.facts.database.schemas) {
				let matched = false
				if (targetLower) {
					matched =
						s.name.toLowerCase().includes(targetLower) ||
						filePath.toLowerCase().includes(targetLower) ||
						s.columns.some(c => c.name.toLowerCase().includes(targetLower))
				} else {
					matched = true
				}
				if (matched) results.push({ filePath, table: s })
			}
		}

		if (rec.facts.database?.alterations) {
			for (const alt of rec.facts.database.alterations) {
				if (
					targetLower &&
					((alt.tableName && alt.tableName.toLowerCase().includes(targetLower)) ||
					(alt.columnName && alt.columnName.toLowerCase().includes(targetLower)) ||
					alt.statement.toLowerCase().includes(targetLower))
				) {
					if (alt.tableName && !results.some(r => r.table.name === alt.tableName)) {
						const dbNode = index.graph.getNode(`db#${alt.tableName}`)
						if (dbNode && dbNode.metadata?.columns) {
							results.push({
								filePath: dbNode.filePath,
								table: {
									name: alt.tableName,
									kind: dbNode.kind === 'database-collection' ? 'collection' : dbNode.kind === 'database-view' ? 'view' : 'table',
									source: dbNode.metadata.source || 'sql',
									lineStart: dbNode.metadata.lineStart,
									lineEnd: dbNode.metadata.lineEnd,
									columns: dbNode.metadata.columns
								}
							})
						}
					}
				}
			}
		}

		if (rec.facts.database?.queries) {
			for (const q of rec.facts.database.queries) {
				let matched = false
				if (targetLower) {
					matched =
						q.target.toLowerCase().includes(targetLower) ||
						q.operation.toLowerCase().includes(targetLower) ||
						filePath.toLowerCase().includes(targetLower)
				} else {
					matched = true
				}
				if (matched) embeddedQueries.push({ filePath, query: q })
			}
		}
	}

	const startIdx = Math.min(offset, results.length)
	const endIdx = Math.min(offset + limit, results.length)
	const startQ = Math.min(offset, embeddedQueries.length)
	const endQ = Math.min(offset + limit, embeddedQueries.length)

	if (format === 'json') {
		return JSON.stringify(
			{
				totalTables: results.length,
				totalQueries: embeddedQueries.length,
				offset,
				limit,
				tables: results.slice(startIdx, endIdx),
				embeddedQueries: embeddedQueries.slice(startQ, endQ)
			},
			null,
			2
		)
	}

	const outputBlocks: string[] = []
	const showingStr = (offset > 0 || results.length > limit)
		? ` (showing ${startIdx + 1}–${endIdx} of ${results.length})`
		: ''
	const header = `[database] Database Schemas, Tables & Collections (${results.length}${showingStr}):`
	outputBlocks.push(header)

	if (results.length === 0 && embeddedQueries.length === 0) {
		outputBlocks.push(
			target
				? `  No tables, collections, or embedded queries matched target "${target}".`
				: `  No database schemas or queries found in project.`
		)
	}

	for (const item of results.slice(startIdx, endIdx)) {
		const t = item.table
		const blockLines = [
			`[database] ${item.filePath} (${t.source})`,
			`  ${t.kind} ${t.name} (${t.columns.length} columns/fields) L${t.lineStart ?? 1}-L${t.lineEnd ?? 1}`
		]

		for (const col of t.columns) {
			const tags: string[] = []
			if (col.isPrimaryKey) tags.push('PK')
			if (col.isUnique) tags.push('unique')
			if (col.isForeignKey) tags.push(col.references ? `ref: ${col.references}` : 'FK')
			if (col.isNullable) tags.push('nullable')

			const tagStr = tags.length > 0 ? ` [${tags.join(', ')}]` : ''
			blockLines.push(`    ${col.name}: ${col.type}${tagStr}`)
		}

		const alts = getTableAlterations(index, t.name)
		for (const alt of alts) {
			blockLines.push(`    + altered in ${alt.filePath}:L${alt.line} (${alt.statement})`)
		}

		const seedCount = getTableSeedCount(index, t.name)
		if (seedCount) {
			blockLines.push(`    + seed data: ${seedCount} INSERT statements`)
		}

		outputBlocks.push(blockLines.join('\n'))
	}

	if (endIdx < results.length) {
		outputBlocks.push(`… ${results.length - endIdx} more tables (truncated) — pass offset=${endIdx}`)
	}

	if (embeddedQueries.length > 0) {
		const showingQStr = ` (showing ${startQ + 1}–${endQ} of ${embeddedQueries.length})`
		const queryHeader = `[database-queries] Embedded SQL & NoSQL Queries (${embeddedQueries.length}${showingQStr}):`
		const queryLines = [queryHeader]
		for (const item of embeddedQueries.slice(startQ, endQ)) {
			const q = item.query
			queryLines.push(`  ${item.filePath}:L${q.line} (${q.kind}) ${q.operation} -> ${q.target} [${q.confidence}]`)
		}
		if (endQ < embeddedQueries.length) {
			queryLines.push(`  … ${embeddedQueries.length - endQ} more queries (truncated) — pass offset=${endQ}`)
		}
		outputBlocks.push(queryLines.join('\n'))
	}

	return outputBlocks.join('\n\n')
}

