import { z } from 'zod'
import { createPreset as createPresetEngine } from '@katlux/toolkit/cli'
import type { ICreatePresetOptions } from '../types.js'

export const createPresetSchema = {
	name: z
		.string()
		.describe('Name of your new preset in kebab-case (e.g. "cyber-brand", "my-theme")'),
	base: z
		.string()
		.optional()
		.describe('Base preset to inherit from with zero-copy fallback (e.g. "modern", "dark")'),
	cwd: z
		.string()
		.optional()
		.describe('Current working directory / project root path (defaults to process.cwd())')
}

export function handleCreatePreset(args: ICreatePresetOptions) {
	try {
		const result = createPresetEngine({
			name: args.name,
			base: args.base,
			cwd: args.cwd || process.cwd()
		})

		const configSnippet = result.basePreset
			? `export default defineAppConfig({
  katluxToolkit: {
    presetList: [
      { name: 'Default', value: 'default' },
      { name: '${toTitleCase(result.basePreset)}', value: '${result.basePreset}' },
      { name: '${toTitleCase(result.presetName)}', value: ['${result.presetName}', '${result.basePreset}'] }
    ],
    // Multi-preset priority cascade: ${result.presetName} -> ${result.basePreset} -> default
    activePreset: ['${result.presetName}', '${result.basePreset}']
  }
})`
			: `export default defineAppConfig({
  katluxToolkit: {
    presetList: [
      { name: 'Default', value: 'default' },
      { name: '${toTitleCase(result.presetName)}', value: '${result.presetName}' }
    ],
    // Single preset: falls back directly to default
    activePreset: '${result.presetName}'
  }
})`

		const payload = {
			presetName: result.presetName,
			basePreset: result.basePreset,
			targetDir: result.targetDir,
			cssVarsFile: result.cssVarsFile,
			componentsDir: result.componentsDir,
			configSnippet
		}

		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(payload, null, 2)
				}
			]
		}
	} catch (err: unknown) {
		const message = err instanceof Error ? err.message : String(err)
		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: `Failed to scaffold preset: ${message}`
				}
			]
		}
	}
}

function toTitleCase(str: string): string {
	return str
		.split('-')
		.map((w) => w.charAt(0).toUpperCase() + w.slice(1))
		.join(' ')
}
