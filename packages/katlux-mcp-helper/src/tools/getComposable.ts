import type { IComposableDefinition, IGetComposableArgs, IMcpToolResult } from '@katlux/mcp-helper/types'
import composablesData from '../data/composables.manifest.json' with { type: 'json' }

export function handleGetComposable(args: IGetComposableArgs): IMcpToolResult {
	const entries = composablesData as Record<string, IComposableDefinition>
	const target = args.name.trim()
	const lower = target.toLowerCase()
	const label = args.kind === 'helper' ? 'Helper' : 'Composable'

	if (!target || lower === 'all' || lower === 'list') {
		let list = Object.values(entries)
		if (args.kind) {
			list = list.filter(item => item.kind === args.kind)
		}
		if (args.filter && args.filter.trim()) {
			const f = args.filter.trim().toLowerCase()
			list = list.filter(
				item =>
					item.name.toLowerCase().includes(f) ||
					item.package.toLowerCase().includes(f) ||
					item.description.toLowerCase().includes(f)
			)
		}
		const items = list.map(item => ({
			name: item.name,
			kind: item.kind,
			package: item.package,
			importPath: item.importPath,
			autoImported: item.autoImported,
			signature: item.signature,
			description: item.description
		}))
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify({ kind: args.kind ?? 'all', count: items.length, items }, null, 2)
				}
			]
		}
	}

	// 1. Exact match (case-sensitive then case-insensitive)
	if (entries[target]) {
		return {
			content: [{ type: 'text' as const, text: JSON.stringify(entries[target], null, 2) }]
		}
	}
	const exactKey = Object.keys(entries).find(k => k.toLowerCase() === lower)
	if (exactKey) {
		return {
			content: [{ type: 'text' as const, text: JSON.stringify(entries[exactKey], null, 2) }]
		}
	}

	// 2. Substring match (prefer requested kind when provided)
	const allMatches = Object.values(entries).filter(
		item => item.name.toLowerCase().includes(lower) || item.description.toLowerCase().includes(lower)
	)
	const kindMatches = args.kind ? allMatches.filter(item => item.kind === args.kind) : allMatches
	const candidates = kindMatches.length > 0 ? kindMatches : allMatches

	if (candidates.length === 1) {
		return {
			content: [{ type: 'text' as const, text: JSON.stringify(candidates[0], null, 2) }]
		}
	}

	if (candidates.length > 1) {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(
						{
							query: target,
							kind: args.kind ?? 'all',
							matches: candidates.map(item => ({
								name: item.name,
								kind: item.kind,
								package: item.package,
								signature: item.signature,
								description: item.description
							})),
							hint: `Multiple ${label.toLowerCase()}s matched "${target}". Re-query with the exact name.`
						},
						null,
						2
					)
				}
			]
		}
	}

	const available = Object.values(entries)
		.filter(e => !args.kind || e.kind === args.kind)
		.map(e => e.name)
		.slice(0, 20)
		.join(', ')

	return {
		isError: true,
		content: [
			{
				type: 'text' as const,
				text: `${label} "${args.name}" not found. Available ${label.toLowerCase()}s include: ${available}`
			}
		]
	}
}
