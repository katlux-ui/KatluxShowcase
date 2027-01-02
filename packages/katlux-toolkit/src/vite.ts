import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import type { Plugin, UserConfig } from 'vite'
import type {
	IKatluxAutoImportEntry,
	IKatluxComponentEntry,
	IKatluxViteBlock,
	IKatluxViteOptions,
	IKatluxVitePreset
} from '../types'
import { syncAiReference } from './shared/aiReference'
import {
	buildKatluxDts,
	discoverUserPresetsDir,
	extractUnimportedIdentifiers,
	findUserPresetCssFiles,
	kebabToPascal,
	normalizePosixPath,
	resolveToolkitPaths,
	scanComponentsDir,
	scanComposablesExports
} from './shared/presetDiscovery'
import { PROVIDER_RUNTIME_EXPORTS } from './shared/providerExports'

export type { IKatluxViteBlock, IKatluxViteOptions, IKatluxVitePreset } from '../types'

const VIRTUAL_SETUP_ID = 'virtual:katlux/setup'
const RESOLVED_VIRTUAL_SETUP_ID = '\0' + VIRTUAL_SETUP_ID

function resolvePackageDir(pkgName: string, rootDir: string): string | null {
	try {
		const req = createRequire(join(rootDir, 'package.json'))
		const pkgJsonPath = req.resolve(`${pkgName}/package.json`)
		return dirname(pkgJsonPath)
	} catch {
		return null
	}
}

function resolvePresetEntry(entry: IKatluxVitePreset | string, rootDir: string, preferDist = false): IKatluxVitePreset | null {
	if (typeof entry !== 'string') return entry
	const pkgDir = resolvePackageDir(entry, rootDir)
	if (!pkgDir) {
		console.warn(`[Katlux] Could not resolve preset package "${entry}".`)
		return null
	}
	const srcRuntime = join(pkgDir, 'src', 'runtime')
	const distRuntime = join(pkgDir, 'dist', 'runtime')
	const runtimeDir = preferDist
		? (existsSync(distRuntime) ? distRuntime : srcRuntime)
		: (existsSync(srcRuntime) ? srcRuntime : distRuntime)
	const cssCandidates = [
		join(runtimeDir, 'assets/scss/index.scss'),
		join(runtimeDir, 'assets/scss/index.css'),
		join(runtimeDir, 'assets/css-variables.scss'),
		join(runtimeDir, 'assets/css-variables.css')
	]
	const cssPath = cssCandidates.find((p) => existsSync(p))
	const componentsDir = join(runtimeDir, 'components')
	const presetName = entry.replace(/^@katlux\/preset-/, '').replace(/^.*preset-/, '')
	return {
		name: presetName,
		packageName: entry,
		runtimeDir,
		cssPath,
		componentsDir: existsSync(componentsDir) ? componentsDir : undefined
	}
}

function resolveBlockEntry(entry: IKatluxViteBlock | string, rootDir: string, preferDist = false): IKatluxViteBlock | null {
	if (typeof entry !== 'string') return entry
	const pkgDir = resolvePackageDir(entry, rootDir)
	if (!pkgDir) {
		console.warn(`[Katlux] Could not resolve block package "${entry}".`)
		return null
	}
	const srcRuntime = join(pkgDir, 'src', 'runtime')
	const distRuntime = join(pkgDir, 'dist', 'runtime')
	const runtimeDir = preferDist
		? (existsSync(distRuntime) ? distRuntime : srcRuntime)
		: (existsSync(srcRuntime) ? srcRuntime : distRuntime)
	const shortName = entry.replace(/^@katlux\//, '')
	const aliases: Record<string, string> = {
		[`#${shortName}`]: runtimeDir
	}
	const typesPath = join(pkgDir, 'types.ts')
	if (existsSync(typesPath)) {
		aliases[`${entry}/types`] = typesPath
	}
	return {
		name: shortName,
		packageName: entry,
		runtimeDir,
		componentsDir: join(runtimeDir, 'components'),
		aliases
	}
}

function buildVirtualSetupModule(params: {
	defaultCssPath?: string
	presetCssPaths: string[]
	userPresetCssPaths: string[]
	resolvedPresets: IKatluxVitePreset[]
	userPresetsDir: string | null
	toolkitRuntimeDir: string
	globalComponents: boolean
	components: IKatluxComponentEntry[]
}): string {
	const lines: string[] = []
	const usePresetCompPath = normalizePosixPath(join(params.toolkitRuntimeDir, 'composables/usePresetComponent'))

	// 1. Base default preset CSS/SCSS
	if (params.defaultCssPath) {
		lines.push(`import ${JSON.stringify(normalizePosixPath(params.defaultCssPath))}`)
	}

	// 2. Installed preset package CSS/SCSS
	for (const cssPath of params.presetCssPaths) {
		lines.push(`import ${JSON.stringify(normalizePosixPath(cssPath))}`)
	}

	// 3. Local user preset CSS/SCSS
	for (const cssPath of params.userPresetCssPaths) {
		lines.push(`import ${JSON.stringify(normalizePosixPath(cssPath))}`)
	}

	// 4. Register preset package component loaders + local user presets
	const hasPresetPackages = params.resolvedPresets.length > 0
	const hasUserPresets = Boolean(params.userPresetsDir)
	if (hasPresetPackages || hasUserPresets) {
		lines.push(`import { registerPresetComponents } from ${JSON.stringify(usePresetCompPath)}`)
	}

	for (const preset of params.resolvedPresets) {
		const loaderEntries: string[] = []
		if (preset.loaders) {
			for (const [key, filePath] of Object.entries(preset.loaders)) {
				loaderEntries.push(`  ${JSON.stringify(key)}: () => import(${JSON.stringify(normalizePosixPath(filePath))})`)
			}
		} else if (preset.componentsDir && existsSync(preset.componentsDir)) {
			const comps = scanComponentsDir(preset.componentsDir)
			for (const comp of comps) {
				const relKey = `./components/${comp.name}/${comp.name}.vue`
				loaderEntries.push(`  ${JSON.stringify(relKey)}: () => import(${JSON.stringify(normalizePosixPath(comp.filePath))})`)
			}
		}
		lines.push(`registerPresetComponents(${JSON.stringify(preset.name)}, {\n${loaderEntries.join(',\n')}\n})`)
	}

	if (params.userPresetsDir && existsSync(params.userPresetsDir)) {
		try {
			const entries = readdirSync(params.userPresetsDir, { withFileTypes: true })
			for (const entry of entries) {
				if (!entry.isDirectory()) continue
				const presetName = entry.name
				const compsDir = join(params.userPresetsDir, presetName, 'components')
				if (!existsSync(compsDir)) continue
				const comps = scanComponentsDir(compsDir)
				if (comps.length === 0) continue
				const loaderEntries = comps.map((comp) => {
					const relKey = `./components/${comp.name}/${comp.name}.vue`
					return `  ${JSON.stringify(relKey)}: () => import(${JSON.stringify(normalizePosixPath(comp.filePath))})`
				})
				lines.push(`registerPresetComponents(${JSON.stringify(presetName)}, {\n${loaderEntries.join(',\n')}\n})`)
			}
		} catch (err) {
			console.warn('[Katlux] Failed to emit local user preset component loaders:', err)
		}
	}

	// 5. Optional global component registration (for dynamic <component :is="'KButton'">)
	if (params.globalComponents && params.components.length > 0) {
		const regLines: string[] = []
		params.components.forEach((comp, idx) => {
			const ident = `__katlux_g_${idx}`
			lines.push(`import ${ident} from ${JSON.stringify(normalizePosixPath(comp.filePath))}`)
			regLines.push(`  ${JSON.stringify(comp.name)}: ${ident}`)
		})
		lines.push(`globalThis.__katlux_global_components = { ...(globalThis.__katlux_global_components || {}),\n${regLines.join(',\n')}\n}`)
	}

	if (lines.length === 0) {
		lines.push('export {}')
	}

	return lines.join('\n') + '\n'
}

function injectImportsIntoCode(code: string, importLines: string[]): string {
	if (importLines.length === 0) return code
	return `${importLines.join('\n')}\n${code}`
}

function buildImportLines(identifiers: string[], importMap: Map<string, string>): string[] {
	const bySource = new Map<string, string[]>()
	for (const id of identifiers) {
		const from = importMap.get(id)
		if (!from) continue
		const bucket = bySource.get(from) || []
		bucket.push(id)
		bySource.set(from, bucket)
	}
	const lines: string[] = []
	for (const [from, names] of bySource.entries()) {
		lines.push(`import { ${names.join(', ')} } from ${JSON.stringify(from)}`)
	}
	return lines
}

function toRelativeImport(fromFile: string, targetPath: string): string {
	const rel = normalizePosixPath(relative(dirname(fromFile), targetPath))
	if (!rel) return '.'
	return rel.startsWith('.') ? rel : `./${rel}`
}

function rewriteKatluxAliasesForSfc(
	code: string,
	cleanId: string,
	aliasEntries: Array<{ prefix: string; target: string; exactOnly?: boolean }>
): string | null {
	let updated = code
	let changed = false
	for (const entry of aliasEntries) {
		const escaped = entry.prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
		const pattern = entry.exactOnly
			? new RegExp(`(['"])${escaped}\\1`, 'g')
			: new RegExp(`(['"])${escaped}(/[^'"]*)?\\1`, 'g')
		updated = updated.replace(pattern, (_full, quote: string, subpath?: string) => {
			changed = true
			const suffix = !entry.exactOnly && typeof subpath === 'string' ? subpath : ''
			const target = suffix ? `${entry.target}${suffix}` : entry.target
			return `${quote}${toRelativeImport(cleanId, target)}${quote}`
		})
	}
	return changed ? updated : null
}

function isInternalExcludedPath(cleanId: string): boolean {
	return /[\\/]packages[\\/]katlux-providers[\\/]/.test(cleanId) || cleanId.startsWith('\0')
}

function isNodeModulesExternal(cleanId: string): boolean {
	if (!/[\\/]node_modules[\\/]/.test(cleanId)) return false
	return !/[\\/]node_modules[\\/]@katlux[\\/](toolkit|preset-|block-)/.test(cleanId)
}

/**
 * Vite plugin delivering Nuxt-parity `.vue` DX for standalone Vue 3 + Vite (CSR) applications:
 * - Zero-import `K*` and block component resolution (with tree-shaking)
 * - Auto-imported composables and `@katlux/providers` runtime classes/ciphers/enums
 * - Generated global TypeScript declaration file (`GlobalComponents` + `declare global`)
 * - Automatic base/preset/local CSS & SCSS mixin injection (Pug/SCSS safe)
 * - `#toolkit` and block package aliases + `server.fs.allow`
 * - Local `presets/` directory auto-discovery & registration
 * - Opt-in `autoAiReference` sync during dev server startup
 */
export function katlux(options: IKatluxViteOptions = {}): Plugin[] {
	const toolkitPaths = resolveToolkitPaths(import.meta.url)
	const shouldAutoImport = options.autoImport !== false
	const shouldInjectMixins = options.injectMixins !== false
	const shouldInjectBaseCss = options.injectBaseCss !== false
	const shouldRegisterGlobal = options.globalComponents === true

	let rootDir = process.cwd()
	let userPresetsDir: string | null = null
	let resolvedPresets: IKatluxVitePreset[] = []
	let resolvedBlocks: IKatluxViteBlock[] = []
	let components: IKatluxComponentEntry[] = []
	let componentMap = new Map<string, string>()
	let composables: IKatluxAutoImportEntry[] = []
	let autoImportMap = new Map<string, string>()
	let autoImportNames = new Set<string>()
	const providersSpecifier = '@katlux/providers'

	function refreshMetadata(resolvedRoot: string, isServe: boolean) {
		rootDir = resolvedRoot
		const srcDir = options.srcDir ? resolve(rootDir, options.srcDir) : join(rootDir, 'src')
		userPresetsDir = discoverUserPresetsDir(rootDir, existsSync(srcDir) ? srcDir : undefined, options.presetsDir)

		const isDistRuntime = normalizePosixPath(toolkitPaths.runtimeDir).endsWith('/dist/runtime')
		resolvedPresets = (options.presets || [])
			.map((p) => resolvePresetEntry(p, rootDir, isDistRuntime))
			.filter((p): p is IKatluxVitePreset => p !== null)

		resolvedBlocks = (options.blocks || [])
			.map((b) => resolveBlockEntry(b, rootDir, isDistRuntime))
			.filter((b): b is IKatluxViteBlock => b !== null)

		// Collect auto-imported components (toolkit + blocks)
		components = scanComponentsDir(toolkitPaths.componentsDir)
		for (const block of resolvedBlocks) {
			if (block.componentsDir && existsSync(block.componentsDir)) {
				components.push(...scanComponentsDir(block.componentsDir, { prefix: block.componentPrefix, ignore: block.ignore }))
			}
		}

		// Also include preset components with their prefix if specified
		for (const preset of resolvedPresets) {
			if (preset.componentPrefix && preset.componentsDir && existsSync(preset.componentsDir)) {
				components.push(...scanComponentsDir(preset.componentsDir, { prefix: preset.componentPrefix }))
			}
		}

		componentMap = new Map<string, string>()
		for (const comp of components) {
			if (!componentMap.has(comp.name)) {
				componentMap.set(comp.name, normalizePosixPath(comp.filePath))
			}
		}

		// Collect composables + @katlux/providers runtime exports
		composables = scanComposablesExports(toolkitPaths.composablesDir)
		autoImportMap = new Map<string, string>()
		for (const entry of composables) {
			autoImportMap.set(entry.name, entry.from)
		}
		for (const name of PROVIDER_RUNTIME_EXPORTS) {
			autoImportMap.set(name, providersSpecifier)
		}
		autoImportNames = new Set(autoImportMap.keys())

		// Generate global TypeScript declaration file
		if (options.dts !== false) {
			const defaultDtsPath = existsSync(srcDir)
				? join(srcDir, 'katlux-auto-imports.d.ts')
				: join(rootDir, 'katlux-auto-imports.d.ts')
			const dtsPath = typeof options.dts === 'string'
				? resolve(rootDir, options.dts)
				: defaultDtsPath

			const dtsContent = buildKatluxDts({
				components,
				composables,
				providersSpecifier
			})
			const existing = existsSync(dtsPath) ? readFileSync(dtsPath, 'utf-8') : null
			if (existing !== dtsContent) {
				mkdirSync(dirname(dtsPath), { recursive: true })
				writeFileSync(dtsPath, dtsContent, 'utf-8')
			}
		}

		// Opt-in AI skills sync in dev mode
		if (isServe && options.autoAiReference === true) {
			try {
				const isMonorepo = existsSync(resolve(rootDir, 'packages/katlux-toolkit')) ||
					existsSync(resolve(rootDir, '../../packages/katlux-toolkit'))
				if (!isMonorepo) {
					syncAiReference(rootDir, (...parts) => resolve(...parts))
				}
			} catch (err) {
				console.warn('[Katlux] Failed to auto-sync AI skills:', err)
			}
		}
	}

	const corePlugin: Plugin = {
		name: 'katlux:core',

		config(userConfig, env): UserConfig {
			const resolvedRoot = userConfig.root ? resolve(userConfig.root) : process.cwd()
			refreshMetadata(resolvedRoot, env.command === 'serve')

			// Warn gently if pug is not resolvable for Pug SFC templates
			try {
				createRequire(import.meta.url).resolve('pug')
			} catch {
				console.warn('[Katlux] Optional package "pug" was not found. Install "pug" to compile Katlux Pug templates.')
			}

			// Aliases (#toolkit, @katlux/toolkit/types, block aliases)
			const aliases = [
				{
					find: /^#toolkit\/(.*)/,
					replacement: `${normalizePosixPath(toolkitPaths.runtimeDir)}/$1`
				},
				{
					find: '#toolkit',
					replacement: normalizePosixPath(toolkitPaths.runtimeDir)
				},
				{
					find: '@katlux/toolkit/types',
					replacement: normalizePosixPath(toolkitPaths.typesPath)
				}
			]

			for (const block of resolvedBlocks) {
				if (block.aliases) {
					for (const [aliasKey, aliasTarget] of Object.entries(block.aliases)) {
						const normalizedTarget = normalizePosixPath(aliasTarget)
						aliases.push({
							find: new RegExp(`^${aliasKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/(.*)`),
							replacement: `${normalizedTarget}/$1`
						})
						aliases.push({
							find: aliasKey,
							replacement: normalizedTarget
						})
					}
				}
			}

			// server.fs.allow
			const allowSet = new Set<string>([
				toolkitPaths.runtimeDir,
				toolkitPaths.packageDir
			])
			for (const preset of resolvedPresets) {
				allowSet.add(preset.runtimeDir)
			}
			for (const block of resolvedBlocks) {
				allowSet.add(block.runtimeDir)
			}
			if (userPresetsDir) {
				allowSet.add(userPresetsDir)
			}

			// SCSS mixin injection (avoiding circular @use inside default preset SCSS files)
			const existingAdditionalData = userConfig.css?.preprocessorOptions?.scss?.additionalData
			const normalizedMixinsPath = normalizePosixPath(toolkitPaths.mixinsPath)
			const toolkitScssUse = `@use "${normalizedMixinsPath}" as *;`

			const scssConfig = shouldInjectMixins && existsSync(toolkitPaths.mixinsPath)
				? {
						async additionalData(content: string, filename: string): Promise<string> {
							const normalizedFile = normalizePosixPath(filename)
							const rawBase = typeof existingAdditionalData === 'function'
								? await existingAdditionalData(content, filename)
								: (existingAdditionalData ? `${existingAdditionalData}\n${content}` : content)
							const base = typeof rawBase === 'string' ? rawBase : rawBase.content
							if (
								normalizedFile.includes('presets/default/assets/scss/') ||
								normalizedFile.endsWith('/assets/scss/mixins.scss') ||
								base.includes(normalizedMixinsPath)
							) {
								return base
							}
							return `${toolkitScssUse}\n${base}`
						}
					}
				: undefined

			return {
				resolve: {
					alias: aliases
				},
				server: {
					fs: {
						allow: Array.from(allowSet)
					}
				},
				css: scssConfig
					? {
							preprocessorOptions: {
								scss: scssConfig
							}
						}
					: undefined,
				optimizeDeps: {
					exclude: [
						'@katlux/toolkit',
						'@katlux/preset-modern',
						'@katlux/preset-dark',
						'@katlux/preset-flat',
						'@katlux/preset-glassmorphic',
						'@katlux/preset-old-school',
						'@katlux/block-charts',
						'@katlux/block-ecommerce'
					]
				}
			}
		},

		configResolved(config) {
			refreshMetadata(config.root, config.command === 'serve')
		},

		resolveId(id) {
			if (id === VIRTUAL_SETUP_ID) {
				return RESOLVED_VIRTUAL_SETUP_ID
			}
			return null
		},

		load(id) {
			if (id === RESOLVED_VIRTUAL_SETUP_ID) {
				const presetCssPaths = resolvedPresets
					.map((p) => p.cssPath)
					.filter((p): p is string => Boolean(p && existsSync(p)))
				const userPresetCssPaths = userPresetsDir ? findUserPresetCssFiles(userPresetsDir) : []

				return buildVirtualSetupModule({
					defaultCssPath: shouldInjectBaseCss && existsSync(toolkitPaths.defaultCssPath)
						? toolkitPaths.defaultCssPath
						: undefined,
					presetCssPaths,
					userPresetCssPaths,
					resolvedPresets,
					userPresetsDir,
					toolkitRuntimeDir: toolkitPaths.runtimeDir,
					globalComponents: shouldRegisterGlobal,
					components
				})
			}
			return null
		},

		transform(code, id) {
			const cleanId = id.split('?')[0]
			if (isInternalExcludedPath(cleanId) || isNodeModulesExternal(cleanId)) return null
			if (cleanId.includes('/packages/katlux-toolkit/src/') || cleanId.includes('/packages/katlux-toolkit/dist/')) {
				return null
			}
			if (!/\.(ts|mts|js|mjs|vue)$/.test(cleanId)) return null
			if (code.includes(VIRTUAL_SETUP_ID)) return null

			// Automatically load base/preset/user CSS & preset component registrations once at app entry
			if (/createKatlux\s*\(/.test(code) && /@katlux\/toolkit\/vue|['"]\.\/vue['"]/.test(code)) {
				return {
					code: `import ${JSON.stringify(VIRTUAL_SETUP_ID)};\n${code}`,
					map: null
				}
			}
			return null
		}
	}

	const autoImportPrePlugin: Plugin = {
		name: 'katlux:auto-import',
		enforce: 'pre',

		transform(code, id) {
			const cleanId = id.split('?')[0]
			if (isInternalExcludedPath(cleanId) || isNodeModulesExternal(cleanId)) return null

			// Rewrite #toolkit, @katlux/*/types, and block aliases to relative paths inside SFCs
			// BEFORE @vitejs/plugin-vue runs so @vue/compiler-sfc can resolve defineProps/defineEmits
			// imported types directly from the filesystem without consumer tsconfig path mappings.
			let workingCode = code
			let aliasesRewritten = false
			if (cleanId.endsWith('.vue')) {
				const aliasEntries: Array<{ prefix: string; target: string; exactOnly?: boolean }> = [
					{ prefix: '#toolkit', target: normalizePosixPath(toolkitPaths.runtimeDir) },
					{ prefix: '@katlux/toolkit/types', target: normalizePosixPath(toolkitPaths.typesPath), exactOnly: true }
				]
				for (const block of resolvedBlocks) {
					if (block.aliases) {
						for (const [aliasKey, aliasTarget] of Object.entries(block.aliases)) {
							aliasEntries.push({
								prefix: aliasKey,
								target: normalizePosixPath(aliasTarget),
								exactOnly: aliasKey.endsWith('/types')
							})
						}
					}
				}
				const rewritten = rewriteKatluxAliasesForSfc(workingCode, cleanId, aliasEntries)
				if (rewritten !== null) {
					workingCode = rewritten
					aliasesRewritten = true
				}
			}

			if (!shouldAutoImport || autoImportNames.size === 0 || cleanId.includes(normalizePosixPath(toolkitPaths.runtimeDir))) {
				return aliasesRewritten ? { code: workingCode, map: null } : null
			}

			// Plain JS/TS modules
			if (/\.(ts|mts|js|mjs)$/.test(cleanId) && !cleanId.endsWith('.d.ts')) {
				const missing = extractUnimportedIdentifiers(workingCode, autoImportNames)
				if (missing.length === 0) return null
				const lines = buildImportLines(missing, autoImportMap)
				return {
					code: injectImportsIntoCode(workingCode, lines),
					map: null
				}
			}

			// Vue SFCs: inject into <script setup> / <script> before @vitejs/plugin-vue compiles
			if (cleanId.endsWith('.vue')) {
				const scriptSetupMatch = workingCode.match(/<script\b[^>]*\bsetup\b[^>]*>([\s\S]*?)<\/script>/i)
				if (scriptSetupMatch) {
					const scriptContent = scriptSetupMatch[1]
					const missing = extractUnimportedIdentifiers(scriptContent, autoImportNames)
					if (missing.length === 0) return aliasesRewritten ? { code: workingCode, map: null } : null
					const lines = buildImportLines(missing, autoImportMap)
					const openTagEnd = scriptSetupMatch.index! + scriptSetupMatch[0].indexOf('>') + 1
					const updated = `${workingCode.slice(0, openTagEnd)}\n${lines.join('\n')}${workingCode.slice(openTagEnd)}`
					return { code: updated, map: null }
				}

				const scriptMatch = workingCode.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i)
				if (scriptMatch) {
					const scriptContent = scriptMatch[1]
					const missing = extractUnimportedIdentifiers(scriptContent, autoImportNames)
					if (missing.length === 0) return aliasesRewritten ? { code: workingCode, map: null } : null
					const lines = buildImportLines(missing, autoImportMap)
					const openTagEnd = scriptMatch.index! + scriptMatch[0].indexOf('>') + 1
					const updated = `${workingCode.slice(0, openTagEnd)}\n${lines.join('\n')}${workingCode.slice(openTagEnd)}`
					return { code: updated, map: null }
				}

				return aliasesRewritten ? { code: workingCode, map: null } : null
			}

			return null
		}
	}

	const componentsPostPlugin: Plugin = {
		name: 'katlux:components',
		enforce: 'post',

		transform(code, id) {
			if (!shouldAutoImport || componentMap.size === 0) return null
			const cleanId = id.split('?')[0]
			if (!cleanId.includes('.vue') || isNodeModulesExternal(cleanId)) return null
			if (!code.includes('resolveComponent(')) return null

			const imported = new Map<string, string>()
			const resolveRe = /\b_?resolveComponent\s*\(\s*(['"])([^'"]+)\1\s*\)/g
			const replaced = code.replace(resolveRe, (full, _quote: string, rawName: string) => {
				const pascalName = componentMap.has(rawName) ? rawName : kebabToPascal(rawName)
				const filePath = componentMap.get(pascalName)
				if (!filePath) return full
				// Avoid self-import recursion when a component wraps itself
				if (normalizePosixPath(cleanId) === filePath) return full
				const ident = `__katlux_comp_${pascalName}`
				imported.set(ident, filePath)
				return ident
			})

			if (imported.size === 0) return null
			const importLines = Array.from(imported.entries()).map(
				([ident, filePath]) => `import ${ident} from ${JSON.stringify(filePath)}`
			)
			return {
				code: `${importLines.join('\n')}\n${replaced}`,
				map: null
			}
		}
	}

	return [corePlugin, autoImportPrePlugin, componentsPostPlugin]
}

export default katlux
