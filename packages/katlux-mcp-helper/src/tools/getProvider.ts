import { z } from 'zod'
import type { IProviderDefinition, IMcpToolResult } from '@katlux/mcp-helper/types'
import providersData from '../data/providers.manifest.json' with { type: 'json' }

export const getProviderSchema = {
	name: z
		.string()
		.describe("Provider class name, e.g. 'CFlatClientDataProvider', 'CAPIFlatServerDataProvider', 'RequestProvider'")
}

const PROVIDER_TYPES = new Set(['client', 'server', 'base', 'hybrid', 'composable', 'crypto'])

export function handleGetProvider(args: { name: string; filter?: string }): IMcpToolResult {
	const providers = providersData as Record<string, IProviderDefinition>
	const target = args.name.trim()
	const lower = target.toLowerCase()

	if (!target || lower === 'all' || lower === 'list') {
		let list = Object.values(providers)
		if (args.filter && args.filter.trim()) {
			const f = args.filter.trim().toLowerCase()
			list = PROVIDER_TYPES.has(f)
				? list.filter(p => p.type.toLowerCase() === f)
				: list.filter(p => p.name.toLowerCase().includes(f) || p.description.toLowerCase().includes(f))
		}
		const summary = list.map(p => ({
			name: p.name,
			type: p.type,
			description: p.description,
			cachingSupported: p.cachingSupported,
			encryptionSupported: p.encryptionSupported
		}))
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify({ count: summary.length, providers: summary }, null, 2)
				}
			]
		}
	}

	let provider = providers[target]
	if (!provider) {
		const found =
			Object.keys(providers).find(k => k.toLowerCase() === lower) ||
			(lower === 'cacheprovider' ? 'CacheProviderFactory' : undefined) ||
			Object.keys(providers).find(k => k.toLowerCase().includes(lower))
		if (found) provider = providers[found]
	}

	if (!provider) {
		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: `Provider "${args.name}" not found. Available providers: ${Object.keys(providers).join(', ')}`
				}
			]
		}
	}

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(provider, null, 2)
			}
		]
	}
}
