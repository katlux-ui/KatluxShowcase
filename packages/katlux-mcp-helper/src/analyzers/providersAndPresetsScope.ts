/**
 * Handlers for Katlux-specific 'providers' and 'presets' scopes of katlux_inspect_project.
 */

import { getScopeCharBudget, type IWorkspaceIndex, type IProviderFact } from '@katlux/mcp-core'
import { analyzePresets } from './presetAnalyzer.js'

export function handleProvidersScope(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const results: Array<{
		filePath: string
		providers: IProviderFact[]
	}> = []

	const targetLower = target?.toLowerCase()
	const sortedPaths = Array.from(index.files.keys()).sort()

	for (const relPath of sortedPaths) {
		const record = index.files.get(relPath)!
		if (record.facts.kind === 'test' || record.facts.kind === 'todo') continue
		if (!record.facts.providers || record.facts.providers.length === 0) continue

		const matchedProviders = record.facts.providers.filter(p => {
			if (!targetLower) return true
			return (
				p.name.toLowerCase().includes(targetLower) ||
				p.type.toLowerCase().includes(targetLower) ||
				(p.apiUrl?.url && p.apiUrl.url.toLowerCase().includes(targetLower)) ||
				relPath.toLowerCase().includes(targetLower)
			)
		})

		if (matchedProviders.length > 0) {
			results.push({
				filePath: relPath,
				providers: matchedProviders
			})
		}
	}

	if (results.length === 0) {
		return `No providers matched target: "${target || ''}".`
	}

	const startIdx = Math.min(offset, results.length)
	const endIdx = Math.min(offset + limit, results.length)
	const sliced = results.slice(startIdx, endIdx)

	if (format === 'json') {
		return JSON.stringify(
			{
				total: results.length,
				offset,
				limit,
				providers: sliced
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
		? `[providers] Matched providers for "${target}": ${results.length}${showingRange}`
		: `[providers] Matched providers: ${results.length}${showingRange}`
	outputBlocks.push(header)

	const charBudget = getScopeCharBudget('providers', false)
	let currentChars = header.length
	let truncatedCount = 0

	for (let i = 0; i < sliced.length; i++) {
		if (currentChars >= charBudget) {
			truncatedCount = results.length - (startIdx + i)
			break
		}

		const item = sliced[i]
		const blockLines: string[] = [`[providers] ${item.filePath}`]

		for (const p of item.providers) {
			const optsStr = p.options ? JSON.stringify(p.options).replace(/"/g, '') : '{}'
			blockLines.push(`  L${p.lineStart ?? 1}-L${p.lineEnd ?? 1} ${p.name} = ${p.type} ${optsStr}`)

			if (p.apiUrl) {
				const conf = p.apiUrl.confidence
				if (p.apiUrl.routeFilePath) {
					blockLines.push(
						`    apiUrl ${conf} '${p.apiUrl.url}' -> ${p.apiUrl.routeFilePath} L${p.apiUrl.routeLineStart ?? 1}-L${p.apiUrl.routeLineEnd ?? 1}`
					)
				} else if (p.apiUrl.candidates && p.apiUrl.candidates.length > 0) {
					blockLines.push(
						`    apiUrl ${conf} '${p.apiUrl.url}' -> candidates: ${p.apiUrl.candidates.join(', ')}`
					)
				} else {
					blockLines.push(`    apiUrl ${conf} '${p.apiUrl.url}'`)
				}
			}

			if (p.deprecated) {
				blockLines.push(`    [deprecated] ${p.deprecated}`)
			}

			const provSymbolId = `${item.filePath}#${p.name}`
			const node = index.graph.getNode(provSymbolId)
			if (node && node.usedBy.size > 0) {
				const usedByList = Array.from(node.usedBy).sort()
				blockLines.push(`    usedBy: ${usedByList.join(', ')}`)
			}
		}

		const blockText = blockLines.join('\n')
		currentChars += blockText.length
		outputBlocks.push(blockText)
	}

	const remaining = truncatedCount > 0 ? truncatedCount : results.length - endIdx
	if (remaining > 0) {
		const suggestedTarget = target ? target : 'orders'
		outputBlocks.push(`… ${remaining} more (truncated) — narrow with target:"${suggestedTarget}" or pass offset=${endIdx}`)
	}

	return outputBlocks.join('\n')
}

export function handlePresetsScope(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const analysis = analyzePresets(index.files)
	const targetLower = target?.toLowerCase()

	let overrides = analysis.presets.flatMap(p =>
		p.overrides.map(o => ({ preset: p.name, override: o }))
	)
	if (targetLower) {
		overrides = overrides.filter(
			item =>
				item.override.componentName.toLowerCase().includes(targetLower) ||
				item.override.filePath.toLowerCase().includes(targetLower) ||
				item.preset.toLowerCase().includes(targetLower)
		)
	}

	let tokens = Array.from(analysis.tokenUsage.entries())
	if (targetLower) {
		tokens = tokens.filter(
			([tok, info]) =>
				tok.toLowerCase().includes(targetLower) ||
				info.definedIn.some(f => f.toLowerCase().includes(targetLower)) ||
				info.usedIn.some(f => f.toLowerCase().includes(targetLower))
		)
	}

	const startO = Math.min(offset, overrides.length)
	const endO = Math.min(offset + limit, overrides.length)
	const startT = Math.min(offset, tokens.length)
	const endT = Math.min(offset + limit, tokens.length)

	if (format === 'json') {
		return JSON.stringify(
			{
				activePreset: analysis.activePreset,
				cascade: analysis.cascade,
				presets: analysis.presets,
				totalOverrides: overrides.length,
				totalTokens: tokens.length,
				offset,
				limit,
				overrides: overrides.slice(startO, endO),
				tokens: Object.fromEntries(tokens.slice(startT, endT)),
				unknownTokens: Object.fromEntries(analysis.unknownTokens)
			},
			null,
			2
		)
	}

	const lines: string[] = [
		`Active Preset: ${analysis.activePreset} (cascade: ${analysis.cascade.join(' -> ')})`,
		`Presets (${analysis.presets.length}):`
	]

	for (const p of analysis.presets) {
		lines.push(`  - ${p.name}: ${p.path}${p.isWorkspacePackage ? ' (workspace package)' : ''}`)
	}

	const showingOStr = (offset > 0 || overrides.length > limit) ? ` (showing ${startO + 1}–${endO} of ${overrides.length})` : ''
	lines.push(`\nPreset Overrides (${overrides.length}${showingOStr}):`)
	if (overrides.length === 0) {
		lines.push(`  None`)
	} else {
		for (const item of overrides.slice(startO, endO)) {
			const o = item.override
			lines.push(`  [presets/${item.preset}] ${o.filePath} L${o.lineStart}-L${o.lineEnd} <${o.componentName}>`)
			lines.push(`    status: ${o.status}`)
			if (o.driftWarnings && o.driftWarnings.length > 0) {
				for (const w of o.driftWarnings) {
					lines.push(`    ! contract drift: ${w}`)
				}
			}
		}
		if (endO < overrides.length) {
			lines.push(`  … ${overrides.length - endO} more overrides (truncated) — pass offset=${endO}`)
		}
	}

	const showingTStr = (offset > 0 || tokens.length > limit) ? ` (showing ${startT + 1}–${endT} of ${tokens.length})` : ''
	lines.push(`\nDesign Tokens (${tokens.length}${showingTStr}):`)
	if (tokens.length === 0) {
		lines.push(`  None`)
	} else {
		for (const [tok, info] of tokens.slice(startT, endT)) {
			let line = `  ${tok}`
			if (info.definedIn.length > 0) {
				line += ` (defined in ${info.definedIn.join(', ')})`
			}
			if (info.usedIn.length > 0) {
				line += ` -> used by ${info.usedIn.length} file(s)`
			}
			lines.push(line)
		}
		if (endT < tokens.length) {
			lines.push(`  … ${tokens.length - endT} more tokens (truncated) — pass offset=${endT}`)
		}
	}

	let unknownTokens = Array.from(analysis.unknownTokens.entries())
	if (targetLower) {
		unknownTokens = unknownTokens.filter(([tok]) => tok.toLowerCase().includes(targetLower))
	}

	if (unknownTokens.length > 0) {
		lines.push(`\n! Unknown Design Tokens (${unknownTokens.length}) [not in tokens.manifest.json]:`)
		for (const [tok, files] of unknownTokens.slice(0, 10)) {
			lines.push(`  ${tok} (used in: ${files.slice(0, 3).join(', ')})`)
		}
		if (unknownTokens.length > 10) {
			lines.push(`  … ${unknownTokens.length - 10} more unknown tokens (truncated)`)
		}
	}

	return lines.join('\n')
}

