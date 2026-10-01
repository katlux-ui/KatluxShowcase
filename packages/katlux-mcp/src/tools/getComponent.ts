import { z } from 'zod'
import type { IComponentDefinition } from '../types.js'
import componentsData from '../data/components.manifest.json' with { type: 'json' }

export const getComponentSchema = {
	name: z.string().describe("Exact or partial component name (e.g. 'KDatatable', 'KButton', 'Modal')")
}

export function handleGetComponent(args: { name: string }) {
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

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(component, null, 2)
			}
		]
	}
}
