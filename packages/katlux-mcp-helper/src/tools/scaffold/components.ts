import { z } from 'zod'
import type { IScaffoldComponentOptions, IMcpToolResult } from '../../types.js'
import componentsData from '../../data/components.manifest.json' with { type: 'json' }
import type { SnippetBuilder } from './components/types.js'
import { dataDisplaySnippets } from './components/dataDisplaySnippets.js'
import { formAndLayoutSnippets } from './components/formAndLayoutSnippets.js'

export type { ComponentSnippetDef, SnippetBuilder } from './components/types.js'

export const scaffoldComponentSchema = {
	component: z
		.string()
		.min(1)
		.describe("Component name, e.g. 'KDatatable', 'KCombobox', 'KModal', 'KGantt', 'KDatePicker', 'KTabs', 'KButton'"),
	variant: z
		.string()
		.optional()
		.describe("Optional pattern variant, e.g. 'default', 'virtual', 'remote-search', 'range-mode', 'custom-cells'"),
	format: z
		.enum(['pug', 'html'])
		.optional()
		.default('pug')
		.describe("Template syntax: 'pug' (default) or 'html'"),
	density: z
		.enum(['minimal', 'full'])
		.optional()
		.default('minimal')
		.describe("Scaffolding density mode: 'minimal' (default, compact compile-safe code omitting redundant defaults and empty stubs) or 'full' (complete starter boilerplate with handlers, slots, and footers)")
}

const snippetBuilders: Record<string, SnippetBuilder> = {
	...dataDisplaySnippets,
	...formAndLayoutSnippets
}

/** Generate a single-component SFC snippet from curated builders or manifest examples. */
export function handleScaffoldComponent(args: IScaffoldComponentOptions): IMcpToolResult {
	const rawName = args.component.trim()
	const compName = rawName.startsWith('K') ? rawName : `K${rawName}`
	const format = args.format || 'pug'
	const variant = args.variant || 'default'
	const density = args.density || 'minimal'

	// If tailored builder exists, use it
	const builder = snippetBuilders[compName]
	if (builder) {
		const snippet = builder(variant, density)
		const template = format === 'pug' ? `<template lang="pug">\n${snippet.templatePug}\n</template>` : `<template>\n${snippet.templateHtml}\n</template>`
		const script = snippet.script ? `\n\n<script setup lang="ts">\n${snippet.script}\n</script>` : ''

		return {
			content: [
				{
					type: 'text' as const,
					text: `${template}${script}`
				}
			]
		}
	}

	// Dynamic fallback from components.manifest.json
	const manifest = componentsData as Record<string, { name: string; example?: string; props?: Array<{ name: string; type: string }> }>
	const matchKey = Object.keys(manifest).find(k => k.toLowerCase() === compName.toLowerCase())
	if (matchKey && manifest[matchKey]) {
		const entry = manifest[matchKey]
		const example = entry.example || `${entry.name}`
		const template = format === 'pug' ? `<template lang="pug">\n${example}\n</template>` : `<template>\n<${entry.name} />\n</template>`
		const script = density === 'minimal'
			? ''
			: `\n\n<script setup lang="ts">\n// Scaffolded snippet for ${entry.name}\n</script>`

		return {
			content: [
				{
					type: 'text' as const,
					text: `${template}${script}`
				}
			]
		}
	}

	return {
		isError: true,
		content: [
			{
				type: 'text' as const,
				text: `Component '${rawName}' not recognized. Available components include: KDatatable, KCombobox, KModal, KGantt, KDatePicker, KTabs, KTree, KButton, KBulkActions, KPanel.`
			}
		]
	}
}
