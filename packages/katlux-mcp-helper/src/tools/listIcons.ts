import { z } from 'zod'
import type { IMcpToolResult } from '@katlux/mcp-helper/types'
import iconsData from '../data/icons.manifest.json' with { type: 'json' }

export const listIconsSchema = {
	query: z.string().optional().describe("Fuzzy search term for icons, e.g. 'arrow', 'check', 'user', 'menu'")
}

export function handleListIcons(args: { query?: string }): IMcpToolResult {
	const icons = iconsData as string[]

	if (!args.query) {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify({ total: icons.length, icons }, null, 2)
				}
			]
		}
	}

	const q = args.query.toLowerCase()
	const filtered = icons.filter(icon => icon.toLowerCase().includes(q))

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(
					{
						query: args.query,
						matchedCount: filtered.length,
						icons: filtered,
						hint: filtered.length === 0 ? 'No matching icons found. Call with no query to see all available icons.' : undefined
					},
					null,
					2
				)
			}
		]
	}
}
