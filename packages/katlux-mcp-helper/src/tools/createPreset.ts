import { resolve } from 'node:path'
import { z } from 'zod'
import type { ICreatePresetOptions, IMcpToolResult } from '@katlux/mcp-helper/types'
import { WorkspaceFS, assertNotUncPath, assertSafeWorkspace, isDescendantOf } from '@katlux/mcp-core'

export const createPresetSchema = {
	name: z
		.string()
		.describe('Name of your new preset in kebab-case (e.g. "cyber-brand", "my-theme")'),
	base: z
		.string()
		.optional()
		.describe('Base preset to inherit from with zero-copy fallback (e.g. "modern", "dark")'),
	targetDir: z
		.string()
		.optional()
		.describe(
			'Explicit target directory to place the preset in (e.g. "layers/ui/presets/my-theme"). If omitted, auto-discovers standard locations ("presets/<name>", "app/presets/<name>", or "src/presets/<name>")'
		),
	previewOnly: z
		.boolean()
		.optional()
		.describe(
			'When true, returns the preset structure, CSS variables, and config snippet without writing files to disk (default: false)'
		),
	addScripts: z
		.boolean()
		.optional()
		.default(false)
		.describe(
			'When true, injects a cross-platform "ai:check" typecheck script into package.json if missing (default: false)'
		),
	cwd: z
		.string()
		.optional()
		.describe('Current working directory / project root path (defaults to process.cwd())')
}

export interface ICreatePresetResult {
	status: 'created' | 'preview'
	presetName: string
	basePreset: string | null
	targetDir: string
	assetsDir: string
	componentsDir: string
	cssVarsFile: string
	cssVarsContent: string
	previewOnly: boolean
	packageJsonUpdated: boolean
}

/**
 * Detects indentation style, EOL, and trailing newline of an existing JSON document.
 */
function detectJsonFormatting(raw: string): {
	indent: string | number
	eol: string
	trailingNewline: boolean
} {
	const eol = raw.includes('\r\n') ? '\r\n' : '\n'
	const trailingNewline = raw.endsWith('\n')
	const indentMatch = raw.match(/\r?\n([ \t]+)"/)
	const indent = indentMatch ? indentMatch[1] : 2
	return { indent, eol, trailingNewline }
}

/**
 * Self-contained preset scaffolding engine.
 * Creates the preset skeleton (assets/css-variables.scss and empty components/ folder).
 */
export function createPresetEngine({
	name,
	base = null,
	targetDir: customTargetDir,
	previewOnly = false,
	addScripts = false,
	cwd = process.cwd()
}: {
	name: string
	base?: string | null
	targetDir?: string
	previewOnly?: boolean
	addScripts?: boolean
	cwd?: string
}): ICreatePresetResult {
	if (!name || typeof name !== 'string') {
		throw new Error('Preset name is required.')
	}

	const trimmedName = name.trim().toLowerCase()
	if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(trimmedName)) {
		throw new Error(
			`Invalid preset name "${name}". Preset name must be kebab-case (e.g. "cyber-brand", "my-theme").`
		)
	}

	const resolvedCwd = assertSafeWorkspace(cwd)
	const wfs = new WorkspaceFS(resolvedCwd)
	let targetDir: string

	if (customTargetDir && typeof customTargetDir === 'string') {
		assertNotUncPath(customTargetDir)
		targetDir = resolve(resolvedCwd, customTargetDir)
	} else {
		// Follow standard Nuxt conventions
		const hasAppDir = wfs.exists('app')
		const baseDir = hasAppDir ? resolve(resolvedCwd, 'app', 'presets') : resolve(resolvedCwd, 'presets')
		targetDir = resolve(baseDir, trimmedName)
	}

	if (!isDescendantOf(resolvedCwd, targetDir)) {
		throw new Error('Security Error: Target path escapes workspace root.')
	}
	try {
		wfs.resolveConfined(targetDir)
	} catch {
		throw new Error('Security Error: Target path escapes workspace root.')
	}

	const assetsDir = resolve(targetDir, 'assets')
	const componentsDir = resolve(targetDir, 'components')
	const cssVarsFile = resolve(assetsDir, 'css-variables.scss')

	if (!previewOnly) {
		if (wfs.exists(targetDir)) {
			throw new Error(
				`Directory already exists at ${targetDir}. Please choose a different preset name or remove the existing directory.`
			)
		}

		wfs.mkdir(assetsDir, { recursive: true })
		wfs.mkdir(componentsDir, { recursive: true })
	}

	const scssContent = `// Katlux Preset: ${trimmedName}
// In Katlux, any preset can be token-only.
// When based on another preset, tokens & components cascade automatically via app.config.ts (Nuxt) or createKatlux() (Vue 3).
// Do not copy files from the base preset. Uncomment any tokens below to customize your theme.

[data-preset~="${trimmedName}"] {
	// 1. Primary Brand Palette
	// --primary-100: #e0e7ff;
	// --primary-300: #a5b4fc;
	// --primary-500: #6366f1;
	// --primary-700: #4338ca;
	// --primary-900: #312e81;
	// --primary-color: var(--primary-500);

	// 2. Neutral Palette
	// --neutral-50:  #f8fafc;
	// --neutral-100: #f1f5f9;
	// --neutral-200: #e2e8f0;
	// --neutral-500: #64748b;
	// --neutral-800: #1e293b;
	// --neutral-900: #0f172a;

	// 3. Status Colors
	// --success-color: #10b981;
	// --warning-color: #f59e0b;
	// --error-color: #f43f5e;
	// --info-color: #0ea5e9;

	// 4. Typography & Spacing
	// --font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
	// --font-size-md: 16px;
	// --gap-md: 16px;
	// --border-radius-md: 6px;
}
`

	let packageJsonUpdated = false

	if (!previewOnly) {
		wfs.writeFile(cssVarsFile, scssContent, 'utf-8')

		// Opt-in cross-platform ai:check helper injection into consumer package.json
		if (addScripts) {
			if (wfs.exists('package.json')) {
				try {
					const rawPkg = wfs.readFile('package.json', 'utf-8')
					const pkg = JSON.parse(rawPkg)
					if (!pkg.scripts || typeof pkg.scripts !== 'object') {
						pkg.scripts = {}
					}
					if (!pkg.scripts['ai:check']) {
						pkg.scripts['ai:check'] = 'vue-tsc --noEmit --pretty false'
						const { indent, eol, trailingNewline } = detectJsonFormatting(rawPkg)
						let formatted = JSON.stringify(pkg, null, indent)
						if (eol === '\r\n') {
							formatted = formatted.replace(/\n/g, '\r\n')
						}
						if (trailingNewline) {
							formatted += eol
						}
						wfs.writeFile('package.json', formatted, 'utf-8')
						packageJsonUpdated = true
					}
				} catch {
					// Preserve invalid/unreadable package.json untouched
				}
			}
		}
	}

	return {
		status: previewOnly ? 'preview' : 'created',
		presetName: trimmedName,
		basePreset: base ? base.trim().toLowerCase() : null,
		targetDir,
		assetsDir,
		componentsDir,
		cssVarsFile,
		cssVarsContent: scssContent,
		previewOnly: Boolean(previewOnly),
		packageJsonUpdated
	}
}

export function handleCreatePreset(args: ICreatePresetOptions): IMcpToolResult {
	try {
		const result = createPresetEngine({
			name: args.name,
			base: args.base,
			targetDir: args.targetDir,
			previewOnly: args.previewOnly,
			addScripts: args.addScripts,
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

		const vueConfigSnippet = result.basePreset
			? `app.use(createKatlux({
  katluxToolkit: {
    presetList: [
      { name: 'Default', value: 'default' },
      { name: '${toTitleCase(result.basePreset)}', value: '${result.basePreset}' },
      { name: '${toTitleCase(result.presetName)}', value: ['${result.presetName}', '${result.basePreset}'] }
    ],
    // Multi-preset priority cascade: ${result.presetName} -> ${result.basePreset} -> default
    activePreset: ['${result.presetName}', '${result.basePreset}']
  }
}))`
			: `app.use(createKatlux({
  katluxToolkit: {
    presetList: [
      { name: 'Default', value: 'default' },
      { name: '${toTitleCase(result.presetName)}', value: '${result.presetName}' }
    ],
    // Single preset: falls back directly to default
    activePreset: '${result.presetName}'
  }
}))`

		const payload = {
			status: result.status,
			presetName: result.presetName,
			basePreset: result.basePreset,
			targetDir: result.targetDir,
			cssVarsFile: result.cssVarsFile,
			componentsDir: result.componentsDir,
			cssVarsContent: result.cssVarsContent,
			packageJsonUpdated: result.packageJsonUpdated,
			configSnippet,
			vueConfigSnippet,
			instructions: 'Register your preset in app.config.ts (Nuxt) using configSnippet, or in src/main.ts (standalone Vue 3) using vueConfigSnippet.'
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
