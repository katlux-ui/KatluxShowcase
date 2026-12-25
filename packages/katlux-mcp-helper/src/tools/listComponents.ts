import { z } from 'zod'
import type { IComponentDefinition, ComponentCategory, IMcpToolResult } from '@katlux/mcp-helper/types'
import componentsData from '../data/components.manifest.json' with { type: 'json' }

export const listComponentsSchema = {
	category: z
		.enum(['form', 'data', 'layout', 'navigation', 'feedback', 'charts', 'ecommerce'])
		.optional()
		.describe('Filter by component category'),
	query: z.string().optional().describe('Search filter for component name or description')
}

export function handleListComponents(args: { category?: ComponentCategory; query?: string }): IMcpToolResult {
	const components = componentsData as Record<string, IComponentDefinition>
	let list = Object.values(components)

	if (args.category) {
		list = list.filter(c => c.category === args.category)
	}

	if (args.query) {
		const q = args.query.toLowerCase()
		list = list.filter(c => c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
	}

	const result = list.map(c => ({
		name: c.name,
		category: c.category,
		description: c.description,
		propsCount: c.props.length,
		slotsCount: c.slots.length,
		eventsCount: c.events.length
	}))

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(result, null, 2)
			}
		]
	}
}
