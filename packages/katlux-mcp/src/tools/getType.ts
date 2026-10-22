import { z } from 'zod'
import type { IGetTypeOptions, ITypeDefinition } from '../types/index.js'
import typesData from '../data/types.manifest.json' with { type: 'json' }

export const getTypeSchema = {
	name: z
		.string()
		.min(1)
		.describe("Name of the TypeScript interface, type alias, or enum to inspect (e.g. 'IDataFilter', 'ITreeNode', 'IEncryptedPayload', 'ECacheStrategy')"),
	category: z
		.enum(['providers', 'encryption', 'toolkit', 'charts', 'ecommerce', 'all'])
		.optional()
		.describe("Optional category to filter results ('providers', 'encryption', 'toolkit', 'charts', 'ecommerce', 'all')")
}

export function handleGetType(args: IGetTypeOptions) {
	const query = (args.name || '').trim()
	const queryLower = query.toLowerCase()
	const category = args.category && args.category !== 'all' ? args.category : undefined

	const manifest = typesData as unknown as Record<string, ITypeDefinition>

	// 1. Exact match (case-insensitive)
	const exactKey = Object.keys(manifest).find(k => k.toLowerCase() === queryLower)
	if (exactKey) {
		const entry = manifest[exactKey]
		if (!category || entry.category === category) {
			return {
				content: [
					{
						type: 'text' as const,
						text: JSON.stringify(entry, null, 2)
					}
				]
			}
		}
	}

	// 2. Filter candidate matches by name substring or category
	const candidateKeys = Object.keys(manifest).filter(k => {
		const entry = manifest[k]
		if (category && entry.category !== category) return false
		return k.toLowerCase().includes(queryLower)
	})

	if (candidateKeys.length === 1) {
		const entry = manifest[candidateKeys[0]]
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(entry, null, 2)
				}
			]
		}
	}

	if (candidateKeys.length > 1) {
		const matches = candidateKeys.map(k => {
			const entry = manifest[k]
			return {
				name: entry.name,
				kind: entry.kind,
				package: entry.package,
				category: entry.category,
				description: entry.description
			}
		})

		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(
						{
							query,
							matches,
							hint: "Multiple types matched. Re-call katlux_get_type with the exact 'name'."
						},
						null,
						2
					)
				}
			]
		}
	}

	// 3. Not found
	return {
		isError: true,
		content: [
			{
				type: 'text' as const,
				text: `Type '${query}' not found. Available types include: ${Object.keys(manifest).slice(0, 15).join(', ')}...`
			}
		]
	}
}
