import { defineNuxtModule, addComponentsDir, addImports, addImportsDir, addServerImports, addPlugin, addPluginTemplate, addServerHandler, addTypeTemplate, createResolver, resolvePath, resolveModule, hasNuxtModule, installModule } from '@nuxt/kit'
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'

export interface ModuleOptions {
	autoAiReference?: boolean
	[key: string]: any
}

export default defineNuxtModule<ModuleOptions>({
	meta: {
		name: '@katlux/toolkit',
		configKey: 'katluxToolkit'
	},
	defaults: {
		autoAiReference: true
	},
	async setup(options, nuxt) {
		const { resolve } = createResolver(import.meta.url)
		const runtimePath = resolve('./runtime')
		nuxt.options.build.transpile.push(runtimePath)
		nuxt.options.build.transpile.push('@katlux/toolkit')
		// Resolve default preset CSS/SCSS (SCSS is preferred if it exists)
		const scssPath = resolve('./runtime/presets/default/assets/scss/index.scss')
		const cssPath = resolve('./runtime/presets/default/assets/scss/index.css')
		const finalCssPath = existsSync(scssPath) ? scssPath : cssPath
		nuxt.options.css.push(finalCssPath)

		// Ensure Vite can access assets from the toolkit's runtime directory (important for linked packages)
		nuxt.hook('vite:extendConfig', (config: any) => {
			const server = config.server || (config.server = {})
			const fs = server.fs || (server.fs = {})
			const allow = fs.allow || (fs.allow = [])
			if (!allow.includes(runtimePath)) {
				allow.push(runtimePath)
			}

			// Configure SSR to include this package for asset processing
			const ssr = config.ssr || (config.ssr = {})
			const noExternal = ssr.noExternal || (ssr.noExternal = [])
			if (Array.isArray(noExternal) && !noExternal.includes('@katlux/toolkit')) {
				noExternal.push('@katlux/toolkit')
			}
		})

		// 1. Auto-import components
		addComponentsDir({
			path: resolve('./runtime/components'),
			pathPrefix: false,
			extensions: ['vue'],
			global: true
		})

		// 2. Auto-import composables
		addImportsDir(resolve('./runtime/composables'))

		// 2.1 Auto-import @katlux/providers classes, ciphers, and runtime enums
		const providerRuntimeExports = [
			// Data Providers
			'CFlatClientDataProvider',
			'CFlatServerDataProvider',
			'CAPIFlatClientDataProvider',
			'CAPIFlatServerDataProvider',
			'CTreeClientDataProvider',
			'CTreeServerDataProvider',
			'CAPITreeClientDataProvider',
			'CAPITreeServerDataProvider',
			'ADataProvider',
			'AEncryptedClientProvider',
			'AAPIDataProvider',
			// Encryption & Security
			'CWebCryptoEncryptionProvider',
			'CWebCryptoAESCBCProvider',
			'CECDHEncryptionProvider',
			'CRSAEncryptionProvider',
			'CNodeCryptoEncryptionProvider',
			'AEncryptionProvider',
			'CKeyManager',
			'CSearchIndex',
			'CWebCryptoStreamCipher',
			'CKeyPinningStore',
			'isEncrypted',
			'createEncryptionProvider',
			'rewriteEncryptedFilters',
			'reencryptDataset',
			// HTTP, Cache & Queue Providers
			'RequestProvider',
			'RequestQueue',
			'RequestProviderRegistry',
			'QueueStorageFactory',
			'CApplicationCache',
			'CBrowserSessionCache',
			'CServerSessionCache',
			'CMemoryCache',
			'CLocalStorageCache',
			'CIndexedDBCache',
			'CCookieCache',
			'CacheProviderFactory',
			'KatluxIndexedDB',
			// Runtime Enums
			'ECacheStrategy',
			'EDataFilterOperator',
			'EQueueStorage'
		]

		let providersImportPath = '@katlux/providers'
		try {
			providersImportPath = await resolvePath('@katlux/providers')
		} catch {
			try {
				providersImportPath = resolveModule('@katlux/providers')
			} catch {}
		}

		addImports(
			providerRuntimeExports.map((name) => ({
				name,
				as: name,
				from: providersImportPath
			}))
		)

		// Prevent auto-import transform from injecting imports into internal library source files
		nuxt.options.imports = nuxt.options.imports || {}
		nuxt.options.imports.transform = nuxt.options.imports.transform || {}
		nuxt.options.imports.transform.exclude = nuxt.options.imports.transform.exclude || []
		nuxt.options.imports.transform.exclude.push(/[\\/]packages[\\/]katlux-providers[\\/]/)

		// 2.2 Server auto-imports for Nitro server routes
		addServerImports(
			providerRuntimeExports.map((name) => ({
				name,
				as: name,
				from: '@katlux/providers'
			}))
		)

		// 2.3 Global ambient types for @katlux/providers
		addTypeTemplate({
			filename: 'types/katlux-providers-global.d.ts',
			getContents: () => `
import type {
	IDataFilter as _IDataFilter,
	IDataSort as _IDataSort,
	IDataResult as _IDataResult,
	IDataProviderOptions as _IDataProviderOptions,
	IDataProviderState as _IDataProviderState,
	TDataRow as _TDataRow,
	TPageDataHandler as _TPageDataHandler,
	TDataProviderListener as _TDataProviderListener,
	TUnsubscribe as _TUnsubscribe,
	ITreeNode as _ITreeNode,
	ITreeNodeStatic as _ITreeNodeStatic,
	ITreeDataProvider as _ITreeDataProvider,
	ITreeDataProviderOptions as _ITreeDataProviderOptions,
	TreePaginationMode as _TreePaginationMode,
	TTreeRow as _TTreeRow,
	IKDatatableAction as _IKDatatableAction,
	KProductItemData as _KProductItemData,
	KProductRowAction as _KProductRowAction,
	ICacheEntry as _ICacheEntry,
	ICacheQuotaOptions as _ICacheQuotaOptions,
	ICookieCacheOptions as _ICookieCacheOptions,
	IRequestOptions as _IRequestOptions,
	IQueuedOperation as _IQueuedOperation,
	IDeadLetterItem as _IDeadLetterItem,
	IFlushOptions as _IFlushOptions,
	IEncryptedPayload as _IEncryptedPayload,
	IEncryptionContext as _IEncryptionContext,
	IFieldEncryptionConfig as _IFieldEncryptionConfig,
	IHybridKeyExport as _IHybridKeyExport,
	IExportedKeyStore as _IExportedKeyStore,
	ISearchIndexDump as _ISearchIndexDump
} from '@katlux/providers'

declare global {
	type IDataFilter = _IDataFilter
	type IDataSort = _IDataSort
	type IDataResult<TRow = _TDataRow> = _IDataResult<TRow>
	type IDataProviderOptions<TRow = _TDataRow> = _IDataProviderOptions
	type IDataProviderState<TRow = _TDataRow> = _IDataProviderState<TRow>
	type TDataRow = _TDataRow
	type TPageDataHandler<TRow = _TDataRow> = _TPageDataHandler<TRow>
	type TDataProviderListener<T = unknown> = _TDataProviderListener<T>
	type TUnsubscribe = _TUnsubscribe
	type ITreeNode<TRow = _TDataRow> = _ITreeNode<TRow>
	type ITreeNodeStatic<TRow = _TDataRow> = _ITreeNodeStatic<TRow>
	type ITreeDataProvider<TRow = _TDataRow> = _ITreeDataProvider<TRow>
	type ITreeDataProviderOptions = _ITreeDataProviderOptions
	type TreePaginationMode = _TreePaginationMode
	type TTreeRow<TRow = _TDataRow> = _TTreeRow<TRow>
	type IKDatatableAction = _IKDatatableAction
	type KProductItemData = _KProductItemData
	type KProductRowAction = _KProductRowAction
	type ICacheEntry<T = any> = _ICacheEntry<T>
	type ICacheQuotaOptions = _ICacheQuotaOptions
	type ICookieCacheOptions = _ICookieCacheOptions
	type IRequestOptions = _IRequestOptions
	type IQueuedOperation = _IQueuedOperation
	type IDeadLetterItem = _IDeadLetterItem
	type IFlushOptions = _IFlushOptions
	type IEncryptedPayload = _IEncryptedPayload
	type IEncryptionContext = _IEncryptionContext
	type IFieldEncryptionConfig = _IFieldEncryptionConfig
	type IHybridKeyExport = _IHybridKeyExport
	type IExportedKeyStore = _IExportedKeyStore
	type ISearchIndexDump = _ISearchIndexDump
}

export {}
`
		})

		// 3. Register plugins
		addPlugin(resolve('./runtime/plugins/registerDirectives'))
		addPlugin(resolve('./runtime/plugins/PresetPlugin'))
		addPlugin(resolve('./runtime/plugins/nuxtCompatPlugin'))
		addPlugin(resolve('./runtime/plugins/toastPlugin.client'))

		// 3.1 Register SSR session isolation middleware
		addServerHandler({
			handler: resolve('./runtime/server/middleware/session')
		})

		// 4. Add aliases for easier internal imports
		nuxt.options.alias['#toolkit'] = resolve('./runtime')
		nuxt.options.alias['#toolkit/*'] = resolve('./runtime/*')



		// 5. User Preset Auto-Discovery & Auto-Registration
		// Automatically scan for custom user presets in presets/ directory (e.g. app/presets/* or presets/*)
		const userSrcDir = nuxt.options.srcDir || nuxt.options.rootDir
		const possiblePresetsDirs = [
			resolve(userSrcDir, 'presets'),
			resolve(nuxt.options.rootDir, 'presets')
		]

		let foundPresetsDir: string | null = null
		for (const pDir of possiblePresetsDirs) {
			if (existsSync(pDir)) {
				foundPresetsDir = pDir
				break
			}
		}

		if (foundPresetsDir) {
			// Auto-inject CSS variables for any user preset (e.g. presets/<preset-name>/assets/css-variables.css or scss)
			const fs = createRequire(import.meta.url)('fs')
			try {
				const presets = fs.readdirSync(foundPresetsDir, { withFileTypes: true })
				for (const presetItem of presets) {
					if (presetItem.isDirectory()) {
						const presetName = presetItem.name
						const cssCandidates = [
							resolve(foundPresetsDir, presetName, 'assets/css-variables.css'),
							resolve(foundPresetsDir, presetName, 'assets/css-variables.scss'),
							resolve(foundPresetsDir, presetName, 'assets/scss/index.scss'),
							resolve(foundPresetsDir, presetName, 'assets/scss/index.css')
						]
						for (const candidate of cssCandidates) {
							if (existsSync(candidate) && !nuxt.options.css.includes(candidate)) {
								nuxt.options.css.push(candidate)
								break
							}
						}
					}
				}
			} catch (e) {
				console.warn('[Katlux] Failed to auto-scan user presets directory:', e)
			}

			// Automatically register user preset components via dynamic plugin template
			addPluginTemplate({
				filename: 'katlux-user-presets-plugin.mjs',
				getContents() {
					return `
import { defineNuxtPlugin } from '#app'
import { registerPresetComponents } from '#toolkit/composables/usePresetComponent'

export default defineNuxtPlugin(() => {
  const userPresetLoaders = import.meta.glob([
    '~/presets/**/components/*/*.vue',
    '~/app/presets/**/components/*/*.vue'
  ])

  const loadersByPreset = {}
  for (const [path, loader] of Object.entries(userPresetLoaders)) {
    const match = path.match(/presets\\/([^/]+)\\/components\\/([^/]+)\\/([^/]+)\\.vue$/)
    if (match) {
      const [, presetName, componentDir, componentFile] = match
      if (!loadersByPreset[presetName]) loadersByPreset[presetName] = {}
      loadersByPreset[presetName][\`./components/\${componentDir}/\${componentFile}.vue\`] = loader
    }
  }

  for (const [presetName, loaders] of Object.entries(loadersByPreset)) {
    registerPresetComponents(presetName, loaders)
  }
})
`
				}
			})
		}

		// 6. Inject TypeScript compilerOptions and global type references into generated tsconfig.json
		nuxt.hook('prepare:types', (options) => {
			options.tsConfig.compilerOptions = options.tsConfig.compilerOptions || {}
			options.tsConfig.compilerOptions.allowArbitraryExtensions = true
			if (!options.references.some((ref: any) => ref?.types === '@katlux/providers/global')) {
				options.references.push({ types: '@katlux/providers/global' })
			}
			if (!options.references.some((ref: any) => ref?.path?.includes('katlux-providers-global.d.ts'))) {
				options.references.push({ path: './types/katlux-providers-global.d.ts' })
			}
		})

		// 7. Auto-sync Katlux AI Skills and MCP configuration in development
		if (nuxt.options.dev && options.autoAiReference !== false) {
			try {
				const isMonorepo = existsSync(resolve(nuxt.options.rootDir, 'packages/katlux-toolkit')) ||
					existsSync(resolve(nuxt.options.rootDir, '../../packages/katlux-toolkit'))

				if (!isMonorepo) {
					syncAiReference(nuxt.options.rootDir, resolve)
				}
			} catch (e) {
				console.warn('[Katlux] Failed to auto-sync AI skills:', e)
			}
		}
	}
})

function syncAiReference(rootDir: string, resolve: (...paths: string[]) => string) {
	const possibleSkillsDirs = [
		resolve('./skills'),
		resolve('../dist/skills'),
		resolve('../../.agents/skills')
	]

	let packagedSkillsDir: string | null = null
	for (const dir of possibleSkillsDirs) {
		if (existsSync(join(dir, 'KATLUX_INDEX.md'))) {
			packagedSkillsDir = dir
			break
		}
	}

	if (!packagedSkillsDir) return

	let packageVersion = '0.0.0'
	try {
		const pkgPath = resolve('../package.json')
		if (existsSync(pkgPath)) {
			packageVersion = JSON.parse(readFileSync(pkgPath, 'utf-8')).version || '0.0.0'
		}
	} catch {}

	const agentsDir = resolve(rootDir, '.agents')
	const skillsDir = resolve(agentsDir, 'skills')
	const rulesDir = resolve(agentsDir, 'rules')
	const versionFile = resolve(skillsDir, '.katlux-version')

	// If already synced for this exact version and index exists, no-op
	if (existsSync(versionFile) && existsSync(resolve(skillsDir, 'KATLUX_INDEX.md'))) {
		try {
			const recordedVersion = readFileSync(versionFile, 'utf-8').trim()
			if (recordedVersion === packageVersion) {
				return
			}
		} catch {}
	}

	if (!existsSync(skillsDir)) mkdirSync(skillsDir, { recursive: true })
	if (!existsSync(rulesDir)) mkdirSync(rulesDir, { recursive: true })

	function copyDirRecursive(src: string, dest: string) {
		if (!existsSync(dest)) mkdirSync(dest, { recursive: true })
		const entries = readdirSync(src, { withFileTypes: true })
		let count = 0
		for (const entry of entries) {
			const srcPath = join(src, entry.name)
			const destPath = join(dest, entry.name)
			if (entry.isDirectory()) {
				count += copyDirRecursive(srcPath, destPath)
			} else if (entry.name.endsWith('.md')) {
				writeFileSync(destPath, readFileSync(srcPath, 'utf-8'), 'utf-8')
				count++
			}
		}
		return count
	}

	const copied = copyDirRecursive(packagedSkillsDir, skillsDir)
	writeFileSync(versionFile, packageVersion, 'utf-8')

	// Scaffold AGENTS.md if missing
	const agentsMdPath = resolve(rootDir, 'AGENTS.md')
	if (!existsSync(agentsMdPath)) {
		writeFileSync(agentsMdPath, `# Agent Context and Guidelines

This file serves as the main entry point for AI agents to understand the workspace structure and guidelines.

- [Project Rules](.agents/rules/rules.md)
- [Katlux Skills Index](.agents/skills/KATLUX_INDEX.md)
`, 'utf-8')
	}

	// Scaffold .agents/rules/rules.md if missing
	const rulesMdPath = resolve(rulesDir, 'rules.md')
	if (!existsSync(rulesMdPath)) {
		writeFileSync(rulesMdPath, `# Agent Rules

## Project-Specific Rules

<!-- Add your own project rules here. -->
<!-- Example: always use the "users" Pinia store for auth state. -->

## Katlux Code Standards

1. **Zero-Import Standard**: All \`K*\` components (\`KDatatable\`, \`KModal\`, etc.), \`C*\` provider classes (\`CAPIFlatServerDataProvider\`, \`CFlatClientDataProvider\`, etc.), and \`E*\` enums (\`ECacheStrategy\`, \`EDataFilterOperator\`) are globally auto-imported by the Nuxt module. **DO NOT generate top-level import statements for Katlux components, providers, or enums in Vue SFC files.**
2. **Template**: Always use **Pug** (\`lang="pug"\`). Use **Tabs** for indentation.
3. **Styling**: Use CSS variables (e.g. \`var(--primary-500)\`, \`var(--border-radius-md)\`). Never hardcode colors or sizes.
4. **Preset Selectors**: Scope CSS rules under \`[data-preset~="preset-name"]\`. Avoid \`!important\`.
5. **Imports**: Use workspace aliases (e.g. \`#toolkit/composables/...\`). Avoid deep relative imports.
6. **i18n**: Use \`t('...')\` for all user-facing strings and ARIA labels.
`, 'utf-8')
	}

	// Auto-configure MCP in .agents/mcp_config.json, .cursor/mcp.json, .vscode/mcp.json
	const KATLUX_MCP_SERVER = { command: 'npx', args: ['-y', '@katlux/mcp'] }

	function updateMcpConfig(filePath: string) {
		let config: any = {}
		if (existsSync(filePath)) {
			try {
				config = JSON.parse(readFileSync(filePath, 'utf-8'))
			} catch {
				config = {}
			}
		}
		if (!config.mcpServers) config.mcpServers = {}
		config.mcpServers.katlux = KATLUX_MCP_SERVER
		writeFileSync(filePath, JSON.stringify(config, null, 2), 'utf-8')
	}

	updateMcpConfig(resolve(agentsDir, 'mcp_config.json'))

	const cursorDir = resolve(rootDir, '.cursor')
	if (existsSync(cursorDir)) {
		updateMcpConfig(resolve(cursorDir, 'mcp.json'))
	}

	const vscodeDir = resolve(rootDir, '.vscode')
	if (existsSync(vscodeDir)) {
		updateMcpConfig(resolve(vscodeDir, 'mcp.json'))
	}

	// Auto-inject ai:check in consumer package.json if absent
	const pkgJsonPath = resolve(rootDir, 'package.json')
	if (existsSync(pkgJsonPath)) {
		try {
			const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
			if (!pkg.scripts) pkg.scripts = {}
			if (!pkg.scripts['ai:check']) {
				pkg.scripts['ai:check'] = "vue-tsc --noEmit --pretty false | grep -E 'error TS' | head -n 15"
				writeFileSync(pkgJsonPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8')
			}
		} catch {}
	}

	console.log(`[Katlux] Auto-synced ${copied} AI skills and MCP server configuration (v${packageVersion}) to .agents/`)
	console.log(`[Katlux] 💡 AI Token Tip: When AI pairing, use compact test reporters (e.g. Vitest --reporter=agent, Jest --reporters=summary) or git-changed flags (-o / --changed) to prevent log noise and save context tokens.`)
}
