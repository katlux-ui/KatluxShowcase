import { z } from 'zod'
import type { IProviderDefinition, IMcpToolResult } from '../types.js'
import providersData from '../data/providers.manifest.json' with { type: 'json' }

export const getProviderSchema = {
	name: z
		.string()
		.describe("Provider class name, e.g. 'CFlatClientDataProvider', 'CAPIFlatServerDataProvider', 'RequestProvider'")
}

export function handleGetProvider(args: { name: string }): IMcpToolResult {
	const providers = providersData as Record<string, IProviderDefinition>
	const target = args.name.trim()

	let provider = providers[target]
	if (!provider) {
		const lower = target.toLowerCase()
		const found = Object.keys(providers).find(k => k.toLowerCase() === lower || k.toLowerCase().includes(lower))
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
