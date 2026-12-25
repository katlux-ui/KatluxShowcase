import { z } from 'zod'
import type { ITokenCategory, IMcpToolResult } from '@katlux/mcp-helper/types'
import tokensData from '../data/tokens.manifest.json' with { type: 'json' }

export const getTokensSchema = {
	category: z
		.enum(['color', 'surface', 'border', 'typography', 'button', 'input', 'table', 'other'])
		.optional()
		.describe('Filter tokens by category')
}

export function handleGetTokens(args: { category?: string }): IMcpToolResult {
	const categories = tokensData as ITokenCategory[]

	if (args.category) {
		const found = categories.find(c => c.category === args.category)
		if (!found) {
			return {
				isError: true,
				content: [
					{
						type: 'text' as const,
						text: `Category "${args.category}" not found. Available categories: ${categories.map(c => c.category).join(', ')}`
					}
				]
			}
		}

		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(found, null, 2)
				}
			]
		}
	}

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(categories, null, 2)
			}
		]
	}
}
