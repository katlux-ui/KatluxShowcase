import { z } from 'zod'
import type { IGetTypeOptions, ITypeDefinition, IMcpToolResult } from '@katlux/mcp-helper/types'
import typesData from '../data/types.manifest.json' with { type: 'json' }

export const getTypeSchema = {
	name: z
		.union([
			z.string().min(1),
			z.array(z.string().min(1)).min(1)
		])
		.describe("Name or list of names of the TypeScript interface, type alias, or enum to inspect (e.g. 'IDataFilter', ['IDataFilter', 'ECacheStrategy', 'ITreeNode'])"),
	category: z
		.enum(['providers', 'encryption', 'toolkit', 'charts', 'ecommerce', 'all'])
		.optional()
		.describe("Optional category to filter results ('providers', 'encryption', 'toolkit', 'charts', 'ecommerce', 'all')")
}

function resolveSingleType(query: string, category: string | undefined, manifest: Record<string, ITypeDefinition>) {
	const queryClean = query.trim()
	const queryLower = queryClean.toLowerCase()

	// 1. Exact match (case-insensitive)
	const exactKey = Object.keys(manifest).find(k => k.toLowerCase() === queryLower)
	if (exactKey) {
		const entry = manifest[exactKey]
		if (!category || entry.category === category) {
			return { status: 'found' as const, entry }
		}
	}

	// 2. Filter candidates by name substring or category
	const candidateKeys = Object.keys(manifest).filter(k => {
		const entry = manifest[k]
		if (category && entry.category !== category) return false
		return k.toLowerCase().includes(queryLower)
	})

	if (candidateKeys.length === 1) {
		return { status: 'found' as const, entry: manifest[candidateKeys[0]] }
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
			status: 'multiple' as const,
			query: queryClean,
			matches,
			hint: "Multiple types matched. Re-call katlux_get_type with the exact 'name'."
		}
	}

	return {
		status: 'not_found' as const,
		query: queryClean
	}
}

export function handleGetType(args: IGetTypeOptions): IMcpToolResult {
	const category = args.category && args.category !== 'all' ? args.category : undefined
	const manifest = typesData as unknown as Record<string, ITypeDefinition>

	// Array input (Batch type query)
	if (Array.isArray(args.name)) {
		const results: ITypeDefinition[] = []
		const notFound: string[] = []
		const ambiguous: Array<{ query: string; matches: Array<{ name: string; kind: string; package: string }> }> = []

		for (const rawName of args.name) {
			const res = resolveSingleType(rawName, category, manifest)
			if (res.status === 'found') {
				results.push(res.entry)
			} else if (res.status === 'multiple') {
				ambiguous.push({ query: res.query, matches: res.matches })
			} else {
				notFound.push(res.query)
			}
		}

		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(
						{
							count: results.length,
							results,
							...(notFound.length > 0 ? { notFound } : {}),
							...(ambiguous.length > 0 ? { ambiguous } : {})
						},
						null,
						2
					)
				}
			]
		}
	}

	// Single item query
	const singleRes = resolveSingleType(args.name || '', category, manifest)

	if (singleRes.status === 'found') {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(singleRes.entry, null, 2)
				}
			]
		}
	}

	if (singleRes.status === 'multiple') {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(
						{
							query: singleRes.query,
							matches: singleRes.matches,
							hint: singleRes.hint
						},
						null,
						2
					)
				}
			]
		}
	}

	return {
		isError: true,
		content: [
			{
				type: 'text' as const,
				text: `Type '${singleRes.query}' not found. Available types include: ${Object.keys(manifest).slice(0, 15).join(', ')}...`
			}
		]
	}
}
