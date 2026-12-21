/**
 * Core handler for 'components' scope of katlux_inspect_project (Katlux-agnostic).
 * Domain-specific scopes ('providers', 'presets') are contributed by `@katlux/mcp-helper`.
 */

import { basename } from 'node:path'
import { getScopeCharBudget, formatComponentDefinitionLine, formatSfcSectionsLine } from './formatting.js'
import { getAppCallers } from './helpers.js'
import type { IWorkspaceIndex, IComponentUsageFact, IStyleFact } from '../../introspection/types.js'

export function handleComponents(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const results: Array<{
		filePath: string
		usages: IComponentUsageFact[]
		declaredProps?: string[]
		declaredEmits?: string[]
		declaredSlots?: string[]
		templateRange?: [number, number]
		scriptRange?: [number, number]
		scriptIsSetup?: boolean
		styleRanges?: Array<[number, number]>
		styles?: IStyleFact
		usedBy?: string[]
		isDefiningMatch?: boolean
		isExplicitFileTarget?: boolean
	}> = []

	const targetLower = target?.toLowerCase()
	const sortedPaths = Array.from(index.files.keys()).sort()

	for (const relPath of sortedPaths) {
		const record = index.files.get(relPath)!
		if (record.facts.kind === 'test' || record.facts.kind === 'todo') continue

		const isVueFile = record.facts.kind === 'vue-component' || record.facts.kind === 'vue-page'
		const declaredProps = record.facts.declaredProps
		const declaredEmits = record.facts.declaredEmits
		const declaredSlots = record.facts.declaredSlots
		const hasDefinitions = Boolean(
			(declaredProps && declaredProps.length > 0) ||
			(declaredEmits && declaredEmits.length > 0) ||
			(declaredSlots && declaredSlots.length > 0)
		)
		const fileMatchesTarget = Boolean(targetLower && relPath.toLowerCase().includes(targetLower))
		const allUsages = record.facts.componentUsages || []

		const matchedUsages = allUsages.filter(u => {
			if (!targetLower) return true
			return (
				u.name.toLowerCase().includes(targetLower) ||
				u.rawName.toLowerCase().includes(targetLower) ||
				relPath.toLowerCase().includes(targetLower)
			)
		})

		const includeLeafComponent =
			(targetLower && fileMatchesTarget && isVueFile) ||
			(!targetLower && record.facts.kind === 'vue-component' && hasDefinitions)

		if (matchedUsages.length > 0 || includeLeafComponent) {
			const usedBy = getAppCallers(index, relPath)
			const fileStem = basename(relPath, '.vue').toLowerCase()
			const isDefiningMatch = Boolean(
				targetLower &&
				isVueFile &&
				(relPath.toLowerCase().includes(targetLower) || fileStem === targetLower)
			)
			const isExplicitFileTarget = Boolean(
				targetLower &&
				isVueFile &&
				(
					relPath.toLowerCase() === targetLower ||
					basename(relPath).toLowerCase() === targetLower ||
					fileStem === targetLower ||
					(targetLower.includes('/') && relPath.toLowerCase().includes(targetLower))
				)
			)

			results.push({
				filePath: relPath,
				usages: matchedUsages,
				declaredProps: declaredProps && declaredProps.length > 0 ? declaredProps : undefined,
				declaredEmits: declaredEmits && declaredEmits.length > 0 ? declaredEmits : undefined,
				declaredSlots: declaredSlots && declaredSlots.length > 0 ? declaredSlots : undefined,
				...(record.facts.templateRange ? { templateRange: record.facts.templateRange } : {}),
				...(record.facts.scriptRange ? { scriptRange: record.facts.scriptRange, scriptIsSetup: record.facts.scriptIsSetup } : {}),
				...(record.facts.styleRanges && record.facts.styleRanges.length > 0 ? { styleRanges: record.facts.styleRanges } : {}),
				styles: record.facts.styles,
				usedBy: usedBy.length > 0 ? usedBy : undefined,
				isDefiningMatch,
				isExplicitFileTarget
			})
		}
	}

	if (results.length === 0) {
		return `No components matched target: "${target || ''}".`
	}

	results.sort((a, b) => {
		const aDef = a.isDefiningMatch ? 0 : 1
		const bDef = b.isDefiningMatch ? 0 : 1
		return aDef - bDef || a.filePath.localeCompare(b.filePath)
	})

	const startIdx = Math.min(offset, results.length)
	const endIdx = Math.min(offset + limit, results.length)
	const sliced = results.slice(startIdx, endIdx)

	if (format === 'json') {
		return JSON.stringify(
			{
				total: results.length,
				offset,
				limit,
				components: sliced.map(({ isDefiningMatch: _flag, isExplicitFileTarget: _exp, ...rest }) => rest)
			},
			null,
			2
		)
	}

	const outputBlocks: string[] = []
	const showingRange = (offset > 0 || results.length > limit)
		? ` (showing ${startIdx + 1}–${endIdx} of ${results.length})`
		: ''
	const header = target
		? `[components] Matched components for "${target}": ${results.length}${showingRange}`
		: `[components] Matched components: ${results.length}${showingRange}`
	outputBlocks.push(header)

	const charBudget = getScopeCharBudget('components', false)
	let currentChars = header.length
	let truncatedCount = 0

	for (let i = 0; i < sliced.length; i++) {
		if (currentChars >= charBudget) {
			truncatedCount = results.length - (startIdx + i)
			break
		}

		const item = sliced[i]
		const blockLines: string[] = [`[components] ${item.filePath}`]

		const defLine = formatComponentDefinitionLine(item.declaredProps, item.declaredEmits, item.declaredSlots)
		if (defLine) {
			blockLines.push(`  definition: ${defLine}`)
		}
		if (item.isExplicitFileTarget) {
			const sectionsLine = formatSfcSectionsLine(item.templateRange, item.scriptRange, item.scriptIsSetup, item.styleRanges)
			if (sectionsLine) {
				blockLines.push(`  sections: ${sectionsLine}`)
			}
		}

		const maxUsagesShown = targetLower ? item.usages.length : 6
		for (const u of item.usages.slice(0, maxUsagesShown)) {
			const propStr = u.props.length > 0 ? u.props.map(p => `${p.isBound ? ':' : ''}${p.name}${p.value !== undefined ? `="${p.value}"` : ''}`).join(', ') : 'none'
			const slotStr = u.slots.length > 0 ? u.slots.map(s => `#${s.name}`).join(', ') : ''
			const evtStr = u.events.length > 0 ? u.events.map(e => `@${e.name}`).join(', ') : ''

			let lineInfo = `  L${u.lineStart}-L${u.lineEnd} <${u.name}> props: { ${propStr} }`
			if (slotStr) lineInfo += ` slots: [ ${slotStr} ]`
			if (evtStr) lineInfo += ` events: [ ${evtStr} ]`
			if (u.dataProviderBinding) lineInfo += ` [boundTo: ${u.dataProviderBinding}]`
			blockLines.push(lineInfo)

			if (u.warnings) {
				for (const w of u.warnings) {
					blockLines.push(`    [warning] ${w}`)
				}
			}
		}
		if (item.usages.length > maxUsagesShown) {
			blockLines.push(`  … and ${item.usages.length - maxUsagesShown} more component usages`)
		}

		if (item.styles?.tokens && item.styles.tokens.length > 0) {
			blockLines.push(`  tokens: ${item.styles.tokens.join(', ')}`)
		}

		if (item.usedBy && item.usedBy.length > 0) {
			if (item.usedBy.length > 5) {
				blockLines.push(`  usedBy: ${item.usedBy.length} files (top 5: ${item.usedBy.slice(0, 5).join(', ')})`)
			} else {
				blockLines.push(`  usedBy: ${item.usedBy.join(', ')}`)
			}
		}

		const blockText = blockLines.join('\n')
		currentChars += blockText.length
		outputBlocks.push(blockText)
	}

	const remaining = truncatedCount > 0 ? truncatedCount : results.length - endIdx
	if (remaining > 0) {
		const suggestedTarget = target ? target : 'Component'
		outputBlocks.push(`… ${remaining} more (truncated) — narrow with target:"${suggestedTarget}" or pass offset=${endIdx}`)
	}

	return outputBlocks.join('\n')
}

