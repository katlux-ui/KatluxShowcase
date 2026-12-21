/**
 * Section-balanced assembly and JSON/text rendering for `scope: "slice"`.
 */

import {
	getScopeCharBudget,
	resolveInspectBudgetProfile,
	formatComponentDefinitionLine,
	formatSfcSectionsLine,
	formatUntrustedSourceSnippet,
	extractSourceSnippet
} from './formatting.js'
import { getGitHistory } from './git.js'
import { getTableAlterations, getTableSeedCount } from './helpers.js'
import type { ISliceCollection, ISliceStyleEntry } from './sliceCollector.js'
import type {
	IWorkspaceIndex,
	IComponentUsageFact,
	IProviderFact,
	IRouteContract,
	IStyleRefLocation
} from '../../introspection/types.js'

function formatStyleRefList(refs: IStyleRefLocation[], maxShown: number): string {
	if (refs.length === 0) return 'none'
	const shown = refs.slice(0, maxShown).map(r => {
		const lineSuffix = r.line > 0 ? `:L${r.line}` : ''
		const scopedSuffix = r.scoped ? ' [scoped]' : ''
		return `${r.filePath}${lineSuffix}${scopedSuffix}`
	})
	const extra = refs.length > maxShown ? `, +${refs.length - maxShown} more` : ''
	return `${shown.join(', ')}${extra}`
}

function formatStyleEntryLabel(entry: ISliceStyleEntry): string {
	switch (entry.kind) {
		case 'token':
			return `token: ${entry.name}`
		case 'class':
			return `class: .${entry.name}`
		case 'scss-var':
			return `scss-var: ${entry.name}`
		case 'scss-mixin':
			return `scss-mixin: @mixin ${entry.name}`
	}
}

function formatStyleWarningSuffix(entry: ISliceStyleEntry): string {
	if (!entry.diagnostics || entry.diagnostics.length === 0) return ''
	const first = entry.diagnostics[0]
	if (first.kind === 'undefined-token') {
		return ' [warning: undefined token — consumed via var() with no definition]'
	}
	if (first.kind === 'unused-scoped-class') {
		const locs = entry.diagnostics.slice(0, 3).map(d => `${d.filePath}:L${d.line}`).join(', ')
		return ` [warning: unused scoped class at ${locs}]`
	}
	if (first.kind === 'undefined-scss-var') {
		return ' [warning: undefined SCSS variable]'
	}
	return ' [warning: undefined SCSS mixin]'
}

function formatRouteContractLine(c: IRouteContract): string {
	const parts: string[] = []
	if (c.bodyType && c.bodyFields?.length) parts.push(`body: ${c.bodyType} { ${c.bodyFields.join(', ')} }`)
	else if (c.bodyType) parts.push(`body: ${c.bodyType}`)
	else if (c.bodyFields?.length) parts.push(`body: { ${c.bodyFields.join(', ')} }`)

	if (c.queryType && c.queryParams?.length) parts.push(`query: ${c.queryType} { ${c.queryParams.join(', ')} }`)
	else if (c.queryType) parts.push(`query: ${c.queryType}`)
	else if (c.queryParams?.length) parts.push(`query: { ${c.queryParams.join(', ')} }`)

	if (c.pathParams?.length) parts.push(`params: ${c.pathParams.join(', ')}`)
	if (c.zodSchemas?.length) parts.push(`schemas: ${c.zodSchemas.join(', ')}`)
	if (c.responseType) parts.push(`response: ${c.responseType}`)
	if (c.statusCodes?.length) parts.push(`status: ${c.statusCodes.join(', ')}`)
	return parts.join(' | ')
}

export interface ISliceItem {
	leadLines: string[]
	detailLines?: string[]
	codeSnippet?: string
}

export interface ISliceSection {
	title: string
	items: ISliceItem[]
	footerLines?: string[]
}

export function renderSliceSections(
	header: string,
	sections: ISliceSection[],
	maxChars: number,
	includeCode: boolean
): string {
	if (sections.length === 0) return header

	const skeletonLines: string[] = [header]
	for (const sec of sections) {
		skeletonLines.push(`\n${sec.title}`)
		for (const item of sec.items) {
			for (const line of item.leadLines) {
				skeletonLines.push(line)
			}
		}
		if (sec.footerLines) {
			for (const f of sec.footerLines) {
				skeletonLines.push(f)
			}
		}
	}

	const skeletonText = skeletonLines.join('\n')
	if (skeletonText.length >= maxChars) {
		return skeletonText
	}

	const availableChars = maxChars - skeletonText.length
	const fullLines: string[] = [header]
	let detailCharsUsed = 0

	for (const sec of sections) {
		fullLines.push(`\n${sec.title}`)
		for (const item of sec.items) {
			for (const line of item.leadLines) {
				fullLines.push(line)
			}
			if (item.detailLines && item.detailLines.length > 0) {
				for (const d of item.detailLines) {
					if (detailCharsUsed + d.length + 1 <= availableChars) {
						fullLines.push(d)
						detailCharsUsed += d.length + 1
					} else {
						break
					}
				}
			}
			if (includeCode && item.codeSnippet) {
				if (detailCharsUsed + item.codeSnippet.length + 1 <= availableChars) {
					fullLines.push(item.codeSnippet)
					detailCharsUsed += item.codeSnippet.length + 1
				}
			}
		}
		if (sec.footerLines) {
			for (const f of sec.footerLines) {
				fullLines.push(f)
			}
		}
	}

	return fullLines.join('\n')
}

export function renderSliceOutput(
	index: IWorkspaceIndex,
	collected: ISliceCollection,
	includeCode: boolean,
	includeGit: boolean,
	format: 'text' | 'json',
	limit: number = 10
): string {
	const {
		target,
		targetLower,
		matchedFiles,
		seedFiles,
		cappedHighFanoutCallers,
		matchedClasses,
		matchedTasks,
		allMatchedTokens,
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
	} = collected

	if (format === 'json') {
		return JSON.stringify(
			{
				target,
				filesCount: matchedFiles.size,
				files: Array.from(matchedFiles).sort(),
				componentDefinitions: finalComponentDefs.length > 0 ? finalComponentDefs : undefined,
				components: finalComponents,
				providers: finalProviders,
				routes: finalRoutes,
				types: finalTypes,
				databaseSchemas: finalSchemas,
				databaseQueries: finalQueries,
				autoImportedComposables: finalAutoImports.length > 0 ? finalAutoImports : undefined,
				provideInjects: finalProvideInjects.length > 0 ? finalProvideInjects : undefined,
				i18nCalls: finalI18nCalls.length > 0 ? finalI18nCalls : undefined,
				localeKeys: finalLocaleKeys.length > 0 ? finalLocaleKeys : undefined,
				tokens: allMatchedTokens,
				styles: finalStyleEntries.length > 0 ? finalStyleEntries : undefined,
				packageManifests: finalPackageManifests.length > 0 ? finalPackageManifests : undefined,
				packageDependencies: finalPackageDeps.length > 0 ? finalPackageDeps : undefined,
				circularImports: finalCircularImports.length > 0 ? finalCircularImports : undefined,
				relatedTests: sortedRelatedTests.length > 0 ? sortedRelatedTests : undefined,
				relatedTestDetails: relatedTestDetails.length > 0 ? relatedTestDetails : undefined,
				untestedModifiedSymbols: untestedModifiedSymbols.length > 0 ? untestedModifiedSymbols : undefined,
				tasks: Array.from(matchedTasks)
			},
			null,
			2
		)
	}

	const orderedMatchedFiles = Array.from(matchedFiles).sort((a, b) => {
		const aSeed = seedFiles.has(a) ? 0 : 1
		const bSeed = seedFiles.has(b) ? 0 : 1
		return aSeed - bSeed || a.localeCompare(b)
	})

	const structuredSections: ISliceSection[] = []

	const compItems: ISliceItem[] = []
	const compFooters: string[] = []

	const budgetCfg = resolveInspectBudgetProfile()
	const effectiveLimit = Math.max(1, limit)
	const limitedDefs = finalComponentDefs.slice(0, effectiveLimit)
	if (finalComponentDefs.length > effectiveLimit) {
		compFooters.push(`    … and ${finalComponentDefs.length - effectiveLimit} more component definitions`)
	}

	const vueSnippetMaxLines = effectiveLimit <= 3 ? Math.min(80, budgetCfg.narrowSnippetLines) : 40

	for (const def of limitedDefs) {
		const leadLines: string[] = [`  ${def.file} (${def.kind})`]
		const defLine = formatComponentDefinitionLine(def.declaredProps, def.declaredEmits, def.declaredSlots)
		if (defLine) leadLines.push(`    definition: ${defLine}`)
		const sectionsLine = formatSfcSectionsLine(def.templateRange, def.scriptRange, def.scriptIsSetup, def.styleRanges)
		if (sectionsLine) {
			leadLines.push(`    sections: ${sectionsLine}`)
		}
		if (def.usedBy && def.usedBy.length > 15) {
			leadLines.push(`    usedBy: ${def.usedBy.length} files (top 5: ${def.usedBy.slice(0, 5).join(', ')})`)
		} else if (def.usedBy && def.usedBy.length > 0 && cappedHighFanoutCallers.has(def.file)) {
			leadLines.push(`    usedBy: ${def.usedBy.join(', ')}`)
		}
		let codeSnippet: string | undefined
		if (includeCode && seedFiles.has(def.file)) {
			const code = extractSourceSnippet(index.root, def.file, 1, vueSnippetMaxLines)
			if (code) codeSnippet = formatUntrustedSourceSnippet(def.file, 1, vueSnippetMaxLines, 'vue', code)
		}
		compItems.push({ leadLines, codeSnippet })
	}

	if (finalComponents.length > 0) {
		const byFile = new Map<string, IComponentUsageFact[]>()
		for (const { file, usage } of finalComponents) {
			if (seedFiles.size > 0 && !seedFiles.has(file) && index.files.get(file)?.facts.kind === 'vue-component') continue
			if (!byFile.has(file)) byFile.set(file, [])
			byFile.get(file)!.push(usage)
		}

		const maxUsagesPerFile = 6
		for (const [file, usages] of byFile.entries()) {
			const prioritized = usages.length > maxUsagesPerFile
				? [...usages].sort((a, b) => {
						const score = (u: IComponentUsageFact) =>
							(u.dataProviderBinding ? 4 : 0) +
							(u.warnings?.length ? 3 : 0) +
							(u.name.toLowerCase().includes(targetLower) ? 2 : 0) +
							(u.slots.length > 0 ? 1 : 0)
						return score(b) - score(a) || a.lineStart - b.lineStart
					})
				: usages
			const displayed = prioritized.slice(0, maxUsagesPerFile)

			for (let i = 0; i < displayed.length; i++) {
				const u = displayed[i]
				const propStr = u.props.length > 0 ? u.props.map(p => `${p.isBound ? ':' : ''}${p.name}${p.value !== undefined ? `="${p.value}"` : ''}`).join(', ') : 'none'
				let line = `    L${u.lineStart}-L${u.lineEnd} <${u.name}> props: { ${propStr} }`
				if (u.dataProviderBinding) line += ` [boundTo: ${u.dataProviderBinding}]`
				if (u.parentComponent) line += ` [parent: ${u.parentComponent}]`

				const leadLines = i === 0 ? [`  ${file}`, line] : [line]
				const detailLines: string[] = []
				if (u.warnings) {
					for (const w of u.warnings) detailLines.push(`      [warning] ${w}`)
				}

				let codeSnippet: string | undefined
				if (includeCode) {
					const code = extractSourceSnippet(index.root, file, u.lineStart, u.lineEnd)
					if (code) codeSnippet = formatUntrustedSourceSnippet(file, u.lineStart, u.lineEnd, 'vue', code)
				}

				compItems.push({
					leadLines,
					detailLines: detailLines.length > 0 ? detailLines : undefined,
					codeSnippet
				})
			}

			if (usages.length > maxUsagesPerFile) {
				compFooters.push(`    … and ${usages.length - maxUsagesPerFile} more component usages in ${file}`)
			}
		}
	}
	if (compItems.length > 0) {
		structuredSections.push({
			title: 'Components & UI Tree:',
			items: compItems,
			footerLines: compFooters.length > 0 ? compFooters : undefined
		})
	}

	const provItems: ISliceItem[] = []
	const provFooters: string[] = []

	if (finalProviders.length > 0) {
		const provByFile = new Map<string, IProviderFact[]>()
		for (const { file, fact } of finalProviders) {
			if (!provByFile.has(file)) provByFile.set(file, [])
			provByFile.get(file)!.push(fact)
		}
		const maxProvidersPerFile = 4
		for (const [file, provs] of provByFile.entries()) {
			for (let i = 0; i < provs.slice(0, maxProvidersPerFile).length; i++) {
				const p = provs[i]
				const optsStr = p.options ? JSON.stringify(p.options).replace(/"/g, '') : '{}'
				const pLine = `    L${p.lineStart ?? 1}-L${p.lineEnd ?? 1} ${p.name} = ${p.type} ${optsStr}`
				const leadLines = i === 0 ? [`  ${file}`, pLine] : [pLine]

				if (p.apiUrl) {
					const conf = p.apiUrl.confidence
					if (p.apiUrl.routeFilePath) {
						leadLines.push(
							`      apiUrl ${conf} '${p.apiUrl.url}' -> ${p.apiUrl.routeFilePath} L${p.apiUrl.routeLineStart ?? 1}-L${p.apiUrl.routeLineEnd ?? 1}`
						)
					} else if (p.apiUrl.candidates && p.apiUrl.candidates.length > 0) {
						leadLines.push(`      apiUrl ${conf} '${p.apiUrl.url}' -> candidates: ${p.apiUrl.candidates.join(', ')}`)
					}
				}

				let codeSnippet: string | undefined
				if (includeCode && p.lineStart && p.lineEnd) {
					const code = extractSourceSnippet(index.root, file, p.lineStart, p.lineEnd)
					if (code) codeSnippet = formatUntrustedSourceSnippet(file, p.lineStart, p.lineEnd, 'ts', code)
				}

				provItems.push({ leadLines, codeSnippet })
			}
			if (provs.length > maxProvidersPerFile) {
				provFooters.push(`    … and ${provs.length - maxProvidersPerFile} more providers in ${file}`)
			}
		}
	}
	if (provItems.length > 0) {
		structuredSections.push({
			title: 'Data Providers:',
			items: provItems,
			footerLines: provFooters.length > 0 ? provFooters : undefined
		})
	}

	const routeItems: ISliceItem[] = []
	if (finalRoutes.length > 0) {
		const providerRouteCallerIds = new Set<string>()
		for (const p of finalProviders) {
			if (p.fact.apiUrl?.routeFilePath) {
				providerRouteCallerIds.add(`${p.file}#${p.fact.name}`)
			}
		}

		for (const { file, route: r, usedBy, tables } of finalRoutes) {
			const rangeSuffix =
				r.lineStart && r.lineEnd && r.framework && r.framework !== 'nuxt'
					? ` [L${r.lineStart}-L${r.lineEnd}]`
					: ''
			const fwSuffix = r.framework && r.framework !== 'nuxt' ? ` (${r.framework})` : ''
			const contractLine = r.contract ? formatRouteContractLine(r.contract) : ''
			const inlineContract = contractLine && contractLine.length <= 56 ? ` [${contractLine}]` : ''
			let line = `  ${file}${rangeSuffix} -> ${r.method || 'ALL'} ${r.path}${fwSuffix}${inlineContract}`
			if (r.usesDataFilter) {
				line += ` (uses Katlux IDataFilter / pagination server utilities)`
			}
			const leadLines: string[] = [line]
			const detailLines: string[] = []
			const isPrimaryRoute = seedFiles.has(file) || r.path.toLowerCase().includes(targetLower)

			const filteredUsedBy = usedBy?.filter(u => !providerRouteCallerIds.has(u))
			if (filteredUsedBy && filteredUsedBy.length > 0) {
				const usedByLine =
					filteredUsedBy.length > 8
						? `    usedBy: ${filteredUsedBy.length} callers (top 5: ${filteredUsedBy.slice(0, 5).join(', ')})`
						: `    usedBy: ${filteredUsedBy.join(', ')}`
				if (isPrimaryRoute) leadLines.push(usedByLine)
				else detailLines.push(usedByLine)
			}

			if (contractLine && !inlineContract) {
				if (isPrimaryRoute) leadLines.push(`    contract: ${contractLine}`)
				else detailLines.push(`    contract: ${contractLine}`)
			}

			if (tables && tables.length > 0) {
				const tablesLine = `    tables: ${tables.join(', ')}`
				if (isPrimaryRoute) leadLines.push(tablesLine)
				else detailLines.push(tablesLine)
			}

			let codeSnippet: string | undefined
			if (includeCode && r.lineStart && r.lineEnd) {
				const maxSnippetLines =
					effectiveLimit <= 3 ? budgetCfg.narrowSnippetLines : budgetCfg.maxSnippetLines
				const boundedEnd = Math.min(r.lineEnd, r.lineStart + maxSnippetLines - 1)
				const code = extractSourceSnippet(index.root, file, r.lineStart, boundedEnd)
				if (code) codeSnippet = formatUntrustedSourceSnippet(file, r.lineStart, boundedEnd, 'ts', code)
			}

			routeItems.push({
				leadLines,
				detailLines: detailLines.length > 0 ? detailLines : undefined,
				codeSnippet
			})
		}
		structuredSections.push({ title: 'Server API Routes:', items: routeItems })
	}

	const typeItems: ISliceItem[] = []
	const typeFooters: string[] = []
	if (finalTypes.length > 0) {
		const limitedTypes = finalTypes.slice(0, effectiveLimit)
		for (const { file, type: t, usedBy, memberUsedBy } of limitedTypes) {
			const dep = t.deprecated ? ` [deprecated: ${t.deprecated}]` : ''
			let leadLine: string
			if (t.kind === 'function') {
				leadLine = `  ${file} -> fn ${t.name}${t.signature || '()'} [L${t.lineStart ?? 1}-L${t.lineEnd ?? 1}]${dep}`
			} else if (t.kind === 'watch') {
				const watchLabel = t.name.startsWith('watch')
					? (t.name === 'watchEffect' ? 'watchEffect()' : t.name)
					: `watch ${t.name}${t.signature || ''}`
				leadLine = `  ${file} -> ${watchLabel} [L${t.lineStart ?? 1}-L${t.lineEnd ?? 1}]${dep}`
			} else {
				leadLine = `  ${file} -> ${t.kind} ${t.name} [L${t.lineStart ?? 1}-L${t.lineEnd ?? 1}]${dep}`
			}
			const leadLines = [leadLine]
			const detailLines: string[] = []
			const formatUsedBy = (list: string[], indent: string): string =>
				list.length > 8
					? `${indent}usedBy: ${list.length} callers (top 5: ${list.slice(0, 5).join(', ')})`
					: `${indent}usedBy: ${list.join(', ')}`

			if (usedBy && usedBy.length > 0) {
				const usedByLine = formatUsedBy(usedBy, '    ')
				if (seedFiles.has(file) || t.name.toLowerCase().includes(targetLower)) {
					leadLines.push(usedByLine)
				} else {
					detailLines.push(usedByLine)
				}
			}

			if (t.members && t.members.length > 0) {
				const prioritizedMembers = t.members.length > 5
					? [...t.members].sort((a, b) => {
							const aMatch = a.name.toLowerCase().includes(targetLower) ? 2 : (memberUsedBy?.[a.name] ? 1 : 0)
							const bMatch = b.name.toLowerCase().includes(targetLower) ? 2 : (memberUsedBy?.[b.name] ? 1 : 0)
							return bMatch - aMatch
						})
					: t.members
				for (const m of prioritizedMembers.slice(0, 5)) {
					const rangeStr = (m.lineStart && m.lineEnd) ? ` [L${m.lineStart}-L${m.lineEnd}]` : ''
					if (m.signature) detailLines.push(`    ${m.name}${m.signature}${rangeStr}`)
					else if (m.type) detailLines.push(`    ${m.name}: ${m.type}${rangeStr}`)
					const mUsedBy = memberUsedBy?.[m.name]
					if (mUsedBy && mUsedBy.length > 0) {
						detailLines.push(formatUsedBy(mUsedBy, '      '))
					}
				}
			}
			let codeSnippet: string | undefined
			if (includeCode && t.lineStart && t.lineEnd) {
				const maxSnippetLines =
					effectiveLimit <= 3 ? budgetCfg.narrowSnippetLines : budgetCfg.maxSnippetLines
				const boundedEnd = Math.min(t.lineEnd, t.lineStart + maxSnippetLines - 1)
				const code = extractSourceSnippet(index.root, file, t.lineStart, boundedEnd)
				if (code) codeSnippet = formatUntrustedSourceSnippet(file, t.lineStart, boundedEnd, 'ts', code)
			}
			typeItems.push({
				leadLines,
				detailLines: detailLines.length > 0 ? detailLines : undefined,
				codeSnippet
			})
		}
		if (finalTypes.length > effectiveLimit) {
			typeFooters.push(`  … and ${finalTypes.length - effectiveLimit} more symbols`)
		}
		structuredSections.push({
			title: 'Types, Classes & Functions:',
			items: typeItems,
			footerLines: typeFooters.length > 0 ? typeFooters : undefined
		})
	}

	const schemaItems: ISliceItem[] = []
	if (finalSchemas.length > 0) {
		for (const { file, table: s } of finalSchemas) {
			const leadLines = [
				`  ${file} (${s.source}) -> ${s.kind} ${s.name} (${s.columns.length} columns) L${s.lineStart ?? 1}-L${s.lineEnd ?? 1}`
			]
			const detailLines: string[] = []
			for (const col of s.columns.slice(0, 10)) {
				const tags: string[] = []
				if (col.isPrimaryKey) tags.push('PK')
				if (col.isUnique) tags.push('unique')
				if (col.isForeignKey) tags.push(col.references ? `ref: ${col.references}` : 'FK')
				if (col.isNullable) tags.push('nullable')
				const tagStr = tags.length > 0 ? ` [${tags.join(', ')}]` : ''
				detailLines.push(`    ${col.name}: ${col.type}${tagStr}`)
			}
			if (s.columns.length > 10) detailLines.push(`    … and ${s.columns.length - 10} more columns`)

			const alts = getTableAlterations(index, s.name)
			for (const alt of alts) detailLines.push(`    + altered in ${alt.filePath}:L${alt.line} (${alt.statement})`)

			const seedCount = getTableSeedCount(index, s.name)
			if (seedCount) detailLines.push(`    + seed data: ${seedCount} INSERT statements`)

			let codeSnippet: string | undefined
			if (includeCode && s.lineStart && s.lineEnd) {
				const code = extractSourceSnippet(index.root, file, s.lineStart, s.lineEnd)
				if (code) codeSnippet = formatUntrustedSourceSnippet(file, s.lineStart, s.lineEnd, 'ts', code)
			}

			schemaItems.push({
				leadLines,
				detailLines: detailLines.length > 0 ? detailLines : undefined,
				codeSnippet
			})
		}
		structuredSections.push({ title: 'Database Schemas & Models:', items: schemaItems })
	}

	const queryItems: ISliceItem[] = []
	if (finalQueries.length > 0) {
		for (const { file, query: q } of finalQueries) {
			queryItems.push({
				leadLines: [`  ${file}:L${q.line} (${q.kind}) ${q.operation} -> ${q.target} [${q.confidence}]`]
			})
		}
		structuredSections.push({ title: 'DB Queries & NoSQL:', items: queryItems })
	}

	const styleItems: ISliceItem[] = []
	const styleFooters: string[] = []
	if (finalStyleEntries.length > 0) {
		const isStyleSymbolQuery =
			targetLower.startsWith('--') ||
			targetLower.startsWith('.') ||
			targetLower.startsWith('$') ||
			targetLower.startsWith('@mixin ') ||
			targetLower.startsWith('@include ')
		const isStylesheetSlice = targetLower.endsWith('.css') || targetLower.endsWith('.scss')
		const classTargetLower = targetLower.startsWith('.') ? targetLower.slice(1) : targetLower
		const mixinTargetLower = targetLower.startsWith('@mixin ')
			? targetLower.slice(7).trim()
			: targetLower.startsWith('@include ')
				? targetLower.slice(9).trim()
				: targetLower

		const isExactEntryMatch = (e: ISliceStyleEntry): boolean => {
			const n = e.name.toLowerCase()
			if (e.kind === 'class') return classTargetLower.length >= 2 && n === classTargetLower
			if (e.kind === 'scss-mixin') return mixinTargetLower.length >= 2 && n === mixinTargetLower
			return targetLower.length >= 2 && n === targetLower
		}
		const isSubEntryMatch = (e: ISliceStyleEntry): boolean => {
			const n = e.name.toLowerCase()
			if (e.kind === 'class') return classTargetLower.length >= 2 && n.includes(classTargetLower)
			if (e.kind === 'scss-mixin') return mixinTargetLower.length >= 2 && n.includes(mixinTargetLower)
			return targetLower.length >= 2 && n.includes(targetLower)
		}

		const hasAnyDirectStyleMatch =
			isStyleSymbolQuery ||
			isStylesheetSlice ||
			finalStyleEntries.some(e => isExactEntryMatch(e))
		const maxStyleItems = hasAnyDirectStyleMatch
			? Math.max(10, Math.min(20, effectiveLimit * 2))
			: 3

		const coveredTokens = new Set<string>()
		const coveredClasses = new Set<string>()

		for (const entry of finalStyleEntries.slice(0, maxStyleItems)) {
			if (entry.kind === 'token') coveredTokens.add(entry.name)
			if (entry.kind === 'class') coveredClasses.add(entry.name)

			const label = formatStyleEntryLabel(entry)
			const warnSuffix = formatStyleWarningSuffix(entry)
			const defLine = `    definedIn: ${formatStyleRefList(entry.definedIn, 5)}`
			const useLine = `    usedIn: ${formatStyleRefList(entry.usedIn, 6)}`

			const isDirectMatch =
				isStylesheetSlice ||
				isExactEntryMatch(entry) ||
				(isStyleSymbolQuery && isSubEntryMatch(entry))
			const hasWarnings = Boolean(entry.diagnostics && entry.diagnostics.length > 0)

			const leadLines = isDirectMatch
				? [`  - ${label}${warnSuffix}`, defLine, useLine]
				: [`  - ${label}`]
			const detailLines: string[] = []

			let codeSnippet: string | undefined
			if (includeCode && (isDirectMatch || hasWarnings)) {
				const snippetRef = entry.definedIn[0] || entry.usedIn.find(u => u.line > 0)
				if (snippetRef && snippetRef.line > 0) {
					const sStart = Math.max(1, snippetRef.line - 2)
					const sEnd = snippetRef.line + 2
					const code = extractSourceSnippet(index.root, snippetRef.filePath, sStart, sEnd)
					if (code) {
						const lang = snippetRef.filePath.endsWith('.vue')
							? 'vue'
							: snippetRef.filePath.endsWith('.scss')
								? 'scss'
								: 'css'
						codeSnippet = formatUntrustedSourceSnippet(snippetRef.filePath, sStart, sEnd, lang, code)
					}
				}
			}

			styleItems.push({
				leadLines,
				detailLines: detailLines.length > 0 ? detailLines : undefined,
				codeSnippet
			})
		}

		if (hasAnyDirectStyleMatch || isStylesheetSlice) {
			for (const tok of allMatchedTokens.slice(0, 8)) {
				if (!coveredTokens.has(tok)) styleItems.push({ leadLines: [`  - token: ${tok}`] })
			}
			for (const cls of Array.from(matchedClasses).slice(0, 8)) {
				if (!coveredClasses.has(cls)) styleItems.push({ leadLines: [`  - class: .${cls}`] })
			}
		}

		if (hasAnyDirectStyleMatch && finalStyleEntries.length > maxStyleItems) {
			styleFooters.push(`  … and ${finalStyleEntries.length - maxStyleItems} more style symbols`)
		}
		structuredSections.push({
			title: 'Stylings & Design Tokens:',
			items: styleItems,
			footerLines: styleFooters.length > 0 ? styleFooters : undefined
		})
	} else if (allMatchedTokens.length > 0 || matchedClasses.size > 0) {
		const lines: string[] = []
		for (const tok of allMatchedTokens.slice(0, 8)) lines.push(`  - token: ${tok}`)
		for (const cls of Array.from(matchedClasses).slice(0, 8)) lines.push(`  - class: .${cls}`)
		styleItems.push({ leadLines: lines })
		structuredSections.push({ title: 'Stylings & Design Tokens:', items: styleItems })
	}

	if (finalAutoImports.length > 0) {
		const autoItems: ISliceItem[] = finalAutoImports.slice(0, 10).map(item => ({
			leadLines: [`  ${item.file} -> auto-imported: ${item.calls.join(', ')}`]
		}))
		structuredSections.push({ title: 'Auto-Imported Composables & Stores:', items: autoItems })
	}

	if (finalProvideInjects.length > 0) {
		const piItems: ISliceItem[] = finalProvideInjects.slice(0, 10).map(pi => {
			const provStr = pi.provides.length > 0
				? pi.provides.map(p => `${p.filePath}:L${p.line}`).join(', ')
				: 'none'
			const injStr = pi.injects.length > 0
				? pi.injects.map(i => `${i.filePath}:L${i.line}`).join(', ')
				: 'none'
			return {
				leadLines: [`  provide#${pi.key}: provided by ${provStr} -> injected by ${injStr}`]
			}
		})
		structuredSections.push({ title: 'Provide / Inject:', items: piItems })
	}

	if (finalI18nCalls.length > 0 || finalLocaleKeys.length > 0) {
		const i18nItems: ISliceItem[] = []
		const formatLocs = (locs?: Array<{ filePath: string; locale: string; lineStart: number; lineEnd: number }>) => {
			if (!locs || locs.length === 0) return ''
			const shown = locs.slice(0, 3).map(l => `${l.locale}:${l.filePath}[L${l.lineStart}-L${l.lineEnd}]`)
			const extra = locs.length > 3 ? `, +${locs.length - 3} more` : ''
			return `${shown.join(', ')}${extra}`
		}
		for (const c of finalI18nCalls.slice(0, 12)) {
			if (c.status === 'dynamic') {
				i18nItems.push({ leadLines: [`  ${c.file}:L${c.line} t(${c.key}) [dynamic]`] })
			} else if (c.status === 'missing') {
				i18nItems.push({
					leadLines: [`  ${c.file}:L${c.line} t('${c.key}') [warning: missing in ${c.missingLocales?.join(', ') || 'locales'}]`]
				})
			} else if (c.status === 'partial') {
				i18nItems.push({
					leadLines: [`  ${c.file}:L${c.line} t('${c.key}') -> ${formatLocs(c.locations)} [warning: missing in ${c.missingLocales?.join(', ')}]`]
				})
			} else {
				const locText = formatLocs(c.locations)
				i18nItems.push({
					leadLines: [`  ${c.file}:L${c.line} t('${c.key}')${locText ? ` -> ${locText}` : ''}`]
				})
			}
		}
		for (const lk of finalLocaleKeys.slice(0, 12)) {
			i18nItems.push({
				leadLines: [`  '${lk.key}' -> ${formatLocs(lk.locations)}`]
			})
		}
		const totalI18n = finalI18nCalls.length + finalLocaleKeys.length
		const i18nFooter = totalI18n > 24 ? [`  … and ${totalI18n - 24} more i18n entries`] : undefined
		structuredSections.push({ title: 'i18n Keys:', items: i18nItems, footerLines: i18nFooter })
	}

	if (sortedRelatedTests.length > 0 || untestedModifiedSymbols.length > 0) {
		const maxTestsShown = 10
		const detailMap = new Map(relatedTestDetails.map(d => [d.filePath, d]))
		const testItems: ISliceItem[] = sortedRelatedTests.slice(0, maxTestsShown).map(t => {
			const detail = detailMap.get(t)
			const kindBadge = detail ? ` (${detail.testKind}, ${detail.runner})` : ''
			const detailLines: string[] = []

			if (detail?.blocks) {
				for (const b of detail.blocks) {
					detailLines.push(`    L${b.lineStart}-L${b.lineEnd} ${b.kind}("${b.title}")`)
				}
			}
			if (detail?.scenarios) {
				for (const sc of detail.scenarios) {
					const tags = sc.tags.length > 0 ? ` (${sc.tags.join(' ')})` : ''
					detailLines.push(`    L${sc.lineStart}-L${sc.lineEnd} Scenario: ${sc.title}${tags}`)
					for (const st of sc.steps) {
						if (st.matchedDefinition) {
							detailLines.push(
								`      -> ${st.keyword} "${st.text}" -> ${st.matchedDefinition.filePath} [L${st.matchedDefinition.lineStart}-L${st.matchedDefinition.lineEnd}]`
							)
						} else {
							detailLines.push(`      -> ${st.keyword} "${st.text}" -> [UNMATCHED STEP]`)
						}
					}
				}
			}
			if (detail?.stepDefinitions) {
				for (const sd of detail.stepDefinitions) {
					detailLines.push(`    L${sd.lineStart}-L${sd.lineEnd} ${sd.keyword}("${sd.pattern}")`)
				}
			}

			return {
				leadLines: [`  - ${t}${kindBadge}`],
				detailLines: detailLines.length > 0 ? detailLines : undefined
			}
		})

		if (untestedModifiedSymbols.length > 0) {
			const warnLines = untestedModifiedSymbols.slice(0, 5).map(u => {
				const range = u.lineStart ? ` [L${u.lineStart}-L${u.lineEnd ?? u.lineStart}]` : ''
				return `  ! [0 linked tests] modified ${u.kind} ${u.name}${range} in ${u.filePath} (${u.change})`
			})
			testItems.push({ leadLines: warnLines })
		}

		const testFooters =
			sortedRelatedTests.length > maxTestsShown
				? [`  … and ${sortedRelatedTests.length - maxTestsShown} more test file(s)`]
				: undefined
		structuredSections.push({ title: 'Related Tests:', items: testItems, footerLines: testFooters })
	}

	if (finalPackageManifests.length > 0) {
		const manifestItems: ISliceItem[] = []
		const isScriptsFilter = targetLower === 'scripts' || targetLower === 'npm-scripts'
		for (const m of finalPackageManifests.slice(0, Math.max(5, effectiveLimit))) {
			const headerLabel = m.name
				? `  ${m.manifestPath} (${m.name}${m.version ? `@${m.version}` : ''})`
				: `  ${m.manifestPath}`
			const leadLines = [headerLabel]
			const detailLines: string[] = []

			const matchingScripts = !isScriptsFilter && !m.manifestPath.toLowerCase().includes(targetLower) && !(m.name && m.name.toLowerCase().includes(targetLower))
				? m.scripts.filter(
						s => s.name.toLowerCase().includes(targetLower) || s.command.toLowerCase().includes(targetLower)
					)
				: m.scripts
			const scriptsToShow = (matchingScripts.length > 0 ? matchingScripts : m.scripts).slice(0, Math.max(12, effectiveLimit))
			for (const s of scriptsToShow) {
				const lineStr = s.line ? ` [L${s.line}]` : ''
				leadLines.push(`    script ${s.name}: ${s.command}${lineStr}`)
			}
			if (m.scripts.length > scriptsToShow.length) {
				detailLines.push(`    … and ${m.scripts.length - scriptsToShow.length} more script(s)`)
			}
			detailLines.push(
				`    dependencies: ${m.dependencies.length} runtime, ${m.devDependencies.length} dev, ${m.peerDependencies.length} peer`
			)
			manifestItems.push({
				leadLines,
				detailLines: detailLines.length > 0 ? detailLines : undefined
			})
		}
		structuredSections.push({ title: 'Package Manifests & Scripts:', items: manifestItems })
	}

	if (finalPackageDeps.length > 0) {
		const depItems: ISliceItem[] = []
		const depFooters: string[] = []
		const maxDeps = Math.max(12, effectiveLimit * 2)
		const maxConsumersPerPkg = Math.max(25, effectiveLimit * 2)
		for (const dep of finalPackageDeps.slice(0, maxDeps)) {
			const declStr =
				dep.declarations.length > 0
					? dep.declarations
							.map(d => `${d.manifestPath} (${d.kind}@${d.versionRange})${d.line ? `:L${d.line}` : ''}`)
							.join(', ')
					: 'none [warning: missing from package.json]'
			const usedShown = dep.usedIn.slice(0, maxConsumersPerPkg)
			const usedStr =
				usedShown.length > 0
					? usedShown
							.map(u => {
								if (u.specifiers.length === 0) return u.filePath
								const specs = u.specifiers.slice(0, 4).join(', ')
								const moreSpecs = u.specifiers.length > 4 ? ', …' : ''
								return `${u.filePath} (${specs}${moreSpecs})`
							})
							.join(', ') + (dep.usedIn.length > usedShown.length ? ` (+${dep.usedIn.length - usedShown.length} more)` : '')
					: 'none'
			const leadLines = [
				`  - ${dep.packageName}`,
				`    declaredIn: ${declStr}`,
				`    usedIn (${dep.usedIn.length}): ${usedStr}`
			]
			const detailLines: string[] = []
			if (dep.diagnostics) {
				for (const d of dep.diagnostics) {
					detailLines.push(`    [warning] ${d.message}`)
				}
			}
			depItems.push({
				leadLines,
				detailLines: detailLines.length > 0 ? detailLines : undefined
			})
		}
		if (finalPackageDeps.length > maxDeps) {
			depFooters.push(`  … and ${finalPackageDeps.length - maxDeps} more package dependency entries`)
		}
		structuredSections.push({
			title: 'Package Dependencies:',
			items: depItems,
			footerLines: depFooters.length > 0 ? depFooters : undefined
		})
	}

	if (finalCircularImports.length > 0) {
		const cycleItems: ISliceItem[] = finalCircularImports.slice(0, Math.max(10, effectiveLimit)).map(c => ({
			leadLines: [`  - [warning] ${c.files.join(' -> ')}`]
		}))
		const cycleFooters =
			finalCircularImports.length > Math.max(10, effectiveLimit)
				? [`  … and ${finalCircularImports.length - Math.max(10, effectiveLimit)} more circular import chain(s)`]
				: undefined
		structuredSections.push({
			title: 'Circular Imports:',
			items: cycleItems,
			footerLines: cycleFooters
		})
	}

	const taskItems: ISliceItem[] = []
	const annotationLines: string[] = []

	for (const relPath of Array.from(matchedFiles).sort()) {
		const rec = index.files.get(relPath)
		if (rec && rec.facts.annotations) {
			for (const ann of rec.facts.annotations) {
				let badge = `[${ann.kind.toUpperCase()}]`
				if (ann.packageGate) {
					if (ann.packageGate.status === 'ready') {
						badge = `[⚡ READY TO REFACTOR: ${ann.packageGate.packageName}@${ann.packageGate.installedVersion} ${ann.packageGate.operator} ${ann.packageGate.targetVersion}]`
					} else if (ann.packageGate.status === 'blocked') {
						badge = `[⏳ BLOCKED: ${ann.packageGate.packageName}@${ann.packageGate.installedVersion ?? 'none'} ${ann.packageGate.operator} ${ann.packageGate.targetVersion} — keep workaround]`
					} else {
						badge = `[⏳ BLOCKED: ${ann.packageGate.packageName} (uninstalled) — keep workaround]`
					}
				}
				const taskStr = ann.taskId ? ` [${ann.taskId}]` : ''
				annotationLines.push(`  - ${relPath}:${ann.line} ${badge}${taskStr}: ${ann.message}`)
			}
		}
	}

	if (matchedTasks.size > 0 || annotationLines.length > 0) {
		const lines: string[] = []
		for (const t of Array.from(matchedTasks).sort()) lines.push(`  - ${t}`)
		for (const a of annotationLines) lines.push(a)
		taskItems.push({ leadLines: lines })
		structuredSections.push({ title: 'Linked TODO Tasks & Annotations:', items: taskItems })
	}

	const gitItems: ISliceItem[] = []
	if (includeGit) {
		const topFiles = orderedMatchedFiles.slice(0, 3)
		for (const f of topFiles) {
			const commits = getGitHistory(index.root, f)
			if (commits.length > 0) {
				gitItems.push({ leadLines: [`  ${f}:`, ...commits.map(c => `    ${c}`)] })
			}
		}
		if (gitItems.length > 0) {
			structuredSections.push({ title: 'Recent Git Commits:', items: gitItems })
		}
	}

	if (structuredSections.length === 0 && orderedMatchedFiles.length > 0) {
		const fileItems: ISliceItem[] = []
		const shownFiles = orderedMatchedFiles.slice(0, effectiveLimit)
		for (const f of shownFiles) {
			const rec = index.files.get(f)
			const kindLabel = rec?.facts.kind || 'other'
			const linesLabel = rec?.lineCount !== undefined ? `, ${rec.lineCount} lines` : ''
			let codeSnippet: string | undefined
			if (includeCode) {
				const maxLines = effectiveLimit <= 3 ? budgetCfg.narrowSnippetLines : budgetCfg.maxSnippetLines
				const code = extractSourceSnippet(index.root, f, 1, maxLines)
				if (code) {
					const lang = f.endsWith('.md') ? 'md' : f.endsWith('.json') ? 'json' : f.endsWith('.vue') ? 'vue' : 'ts'
					codeSnippet = formatUntrustedSourceSnippet(f, 1, maxLines, lang, code)
				}
			}
			fileItems.push({
				leadLines: [`  ${f} (${kindLabel}${linesLabel})`],
				codeSnippet
			})
		}
		const fileFooters =
			orderedMatchedFiles.length > shownFiles.length
				? [`  … and ${orderedMatchedFiles.length - shownFiles.length} more matched file(s)`]
				: undefined
		structuredSections.push({
			title: 'Matched Files:',
			items: fileItems,
			footerLines: fileFooters
		})
	}

	const sliceCharBudget = Math.max(200, getScopeCharBudget('slice', includeCode) - 64)
	return renderSliceSections(
		`[slice] Target: "${target}" — ${matchedFiles.size} matched file(s)`,
		structuredSections,
		sliceCharBudget,
		includeCode
	)
}

