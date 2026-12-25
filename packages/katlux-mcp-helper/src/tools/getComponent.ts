import { z } from 'zod'
import type { IComponentDefinition, IMcpToolResult } from '@katlux/mcp-helper/types'
import componentsData from '../data/components.manifest.json' with { type: 'json' }

export const getComponentSchema = {
	name: z.string().describe("Exact or partial component name (e.g. 'KDatatable', 'KButton', 'Modal')"),
	filter: z.string().optional().describe("Optional keyword filter to return only matching props, slots, or events (e.g. 'selection', 'virtual', 'modelValue') to minimize token consumption")
}

export function handleGetComponent(args: { name: string; filter?: string }): IMcpToolResult {
	const rawName = args.name.trim()
	const targetName = rawName.startsWith('K') ? rawName : `K${rawName}`

	const components = componentsData as Record<string, IComponentDefinition>
	
	// Exact match
	let component = components[targetName] || components[rawName]

	// Case-insensitive fallback
	if (!component) {
		const lower = targetName.toLowerCase()
		const foundKey = Object.keys(components).find(k => k.toLowerCase() === lower)
		if (foundKey) component = components[foundKey]
	}

	if (!component) {
		const suggestions = Object.keys(components)
			.filter(k => k.toLowerCase().includes(rawName.toLowerCase()))
			.slice(0, 5)

		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: `Component "${args.name}" not found in Katlux UI toolkit.${
						suggestions.length ? ` Did you mean: ${suggestions.join(', ')}?` : ''
					}`
				}
			]
		}
	}

	// If filter is provided, return only matching props, slots, and events for maximum token efficiency
	if (args.filter && args.filter.trim()) {
		const q = args.filter.trim().toLowerCase()
		const matchingProps = component.props.filter(p =>
			p.name.toLowerCase().includes(q) || (p.description && p.description.toLowerCase().includes(q))
		)
		const matchingSlots = component.slots.filter(s =>
			s.name.toLowerCase().includes(q) || (s.description && s.description.toLowerCase().includes(q))
		)
		const matchingEvents = component.events.filter(e =>
			e.name.toLowerCase().includes(q) || (e.description && e.description.toLowerCase().includes(q))
		)

		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify({
						component: component.name,
						filter: args.filter.trim(),
						matchedCount: matchingProps.length + matchingSlots.length + matchingEvents.length,
						props: matchingProps,
						slots: matchingSlots,
						events: matchingEvents
					}, null, 2)
				}
			]
		}
	}

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(component, null, 2)
			}
		]
	}
}
