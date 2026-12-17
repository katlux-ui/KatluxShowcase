import { z } from 'zod'
import type { ComponentCategory, IGetTypeOptions, IKatluxQueryArgs, IMcpToolResult } from '../types/index.js'
import componentsData from '../data/components.manifest.json' with { type: 'json' }
import providersData from '../data/providers.manifest.json' with { type: 'json' }
import composablesData from '../data/composables.manifest.json' with { type: 'json' }
import typesData from '../data/types.manifest.json' with { type: 'json' }
import iconsData from '../data/icons.manifest.json' with { type: 'json' }

import { handleGetType } from './getType.js'
import { handleGetComponent } from './getComponent.js'
import { handleListComponents } from './listComponents.js'
import { handleLookupProp } from './lookupProp.js'
import { handleGetProvider } from './getProvider.js'
import { handleGetComposable } from './getComposable.js'
import { handleGetTokens } from './getTokens.js'
import { handleListIcons } from './listIcons.js'
import { handleGetEncryption } from './getEncryption.js'
import { handleGetConfig, handleGetInit } from './getConfig.js'
import { handleGetPreset } from './getPreset.js'
import { handleGetMigration } from './getMigration.js'
import { formatCompactQuery } from './formatters/compactQueryFormatter.js'

export const querySchema = {
	query: z
		.string()
		.min(1)
		.describe(
			"Domain-prefixed query string or keyword to look up. Prefixes: 'type:<Name>', 'component:<Name>', 'prop:<Comp>.<Prop>', 'provider:<Name|all>', 'composable:<Name|all>', 'helper:<Name|all>', 'preset:<Target|Component>', 'init:<Topic>', 'config:<Section>', 'migration:<code|encryption>', 'token:<Category>', 'icon:<Name>', 'crypto:<Topic>'. Plain queries without prefix (e.g. 'IDataFilter', 'KDatatable', 'CAPIFlatServerDataProvider', 'useDataProvider', 'preset', 'init', 'migration', 'nuxt.config.ts', 'app.config.ts') are automatically resolved by smart domain matching."
		),
	filter: z
		.string()
		.optional()
		.describe(
			"Optional filter or sub-section to narrow down results: for components (filters props/slots/events), for preset:contracts or preset:<Component> (filters contracts/props/emits/slots/imports), for provider:all/composable:all/helper:all (filters by type/package/keyword), for migration:code/encryption (filters by version, kind, symbol, or step), for encryption ('reference', 'examples', 'instructions'), or for types (category filter)."
		),
	format: z
		.enum(['text', 'json'])
		.optional()
		.default('text')
		.describe(
			"Output format: 'text' (default, compact lossless TypeScript-style format saving ~35-40% tokens without losing any descriptions, types, or defaults) or 'json' (raw JSON payload)"
		)
}

type QueryDomain =
	| 'type'
	| 'component'
	| 'prop'
	| 'provider'
	| 'composable'
	| 'helper'
	| 'preset'
	| 'init'
	| 'config'
	| 'token'
	| 'icon'
	| 'crypto'
	| 'migration'

const PREFIX_MAP: Record<string, QueryDomain> = {
	type: 'type',
	types: 'type',
	component: 'component',
	components: 'component',
	comp: 'component',
	prop: 'prop',
	props: 'prop',
	property: 'prop',
	properties: 'prop',
	provider: 'provider',
	providers: 'provider',
	composable: 'composable',
	composables: 'composable',
	hook: 'composable',
	hooks: 'composable',
	helper: 'helper',
	helpers: 'helper',
	util: 'helper',
	utils: 'helper',
	utility: 'helper',
	utilities: 'helper',
	preset: 'preset',
	presets: 'preset',
	init: 'init',
	setup: 'init',
	config: 'config',
	configs: 'config',
	token: 'token',
	tokens: 'token',
	icon: 'icon',
	icons: 'icon',
	crypto: 'crypto',
	encryption: 'crypto',
	migration: 'migration',
	migrations: 'migration',
	migrate: 'migration',
	upgrade: 'migration'
}

const PRESET_KEYWORDS: Record<string, string> = {
	preset: 'overview',
	presets: 'overview',
	'create-preset': 'create',
	activepreset: 'cascade',
	presetlist: 'cascade'
}

const INIT_KEYWORDS: Record<string, string> = {
	init: 'overview',
	setup: 'overview',
	packages: 'packages',
	install: 'packages',
	'katlux-ai-init': 'ai',
	'ai-init': 'ai',
	'zero-import': 'zero-import',
	'zero-imports': 'zero-import',
	zeroimport: 'zero-import',
	'auto-import': 'zero-import',
	'auto-imports': 'zero-import',
	i18n: 'i18n',
	'@nuxtjs/i18n': 'i18n',
	pug: 'conventions',
	scss: 'conventions',
	conventions: 'conventions'
}

const CONFIG_KEYWORDS: Record<string, string> = {
	config: 'overview',
	configs: 'overview',
	'nuxt.config': 'nuxt',
	'nuxt.config.ts': 'nuxt',
	'app.config': 'app',
	'app.config.ts': 'app',
	katluxtoolkit: 'presets',
	katluxproviders: 'providers'
}

const COMPONENT_CATEGORIES = new Set(['form', 'data', 'layout', 'navigation', 'feedback', 'charts', 'ecommerce'])

interface DomainResolution {
	domain: QueryDomain
	value: string
}

function detectDomain(rawQuery: string): DomainResolution | null {
	const trimmed = rawQuery.trim()

	// 1. Check for explicit prefix (e.g. "type:IDataFilter", "prop:KDatatable.virtualScroll")
	const colonIdx = trimmed.indexOf(':')
	if (colonIdx > 0) {
		const prefix = trimmed.slice(0, colonIdx).toLowerCase()
		if (PREFIX_MAP[prefix]) {
			return { domain: PREFIX_MAP[prefix], value: trimmed.slice(colonIdx + 1).trim() }
		}
	}

	// 2. Check for prop lookup: Component.prop or Component:prop (e.g. KDatatable.virtualScroll)
	if (trimmed.includes('.')) {
		const dotIdx = trimmed.indexOf('.')
		const compPart = trimmed.slice(0, dotIdx).trim()
		const propPart = trimmed.slice(dotIdx + 1).trim()
		const compManifest = componentsData as Record<string, unknown>
		if (compPart.startsWith('K') || compManifest[compPart] || compManifest[`K${compPart}`]) {
			return { domain: 'prop', value: `${compPart}.${propPart}` }
		}
	}

	// 3. Components: starts with K followed by uppercase letter (e.g. KDatatable, KButton, KModal)
	if (/^K[A-Z]/.test(trimmed)) {
		return { domain: 'component', value: trimmed }
	}

	// 4. Data / Encryption Providers: starts with C followed by uppercase, A followed by uppercase, Request*, CacheProvider, or KatluxIndexedDB
	if (
		/^C[A-Z]/.test(trimmed) ||
		/^A[A-Z]/.test(trimmed) ||
		/^Request[A-Z]/.test(trimmed) ||
		/^CacheProvider/.test(trimmed) ||
		trimmed === 'KatluxIndexedDB' ||
		trimmed === 'QueueStorageFactory' ||
		trimmed === 'EncryptionProviderFactory' ||
		trimmed === 'EncryptionProvider'
	) {
		return { domain: 'provider', value: trimmed }
	}

	// 4b. Composables: prefixless auto-detection for use* composables (e.g. useDataProvider, useKatluxForm)
	if (/^use[A-Z]/.test(trimmed)) {
		return { domain: 'composable', value: trimmed }
	}

	// 5. Types / Enums: starts with I, E, or T followed by uppercase letter (e.g. IDataFilter, ECacheStrategy, TDataRow)
	if (/^[IET][A-Z]/.test(trimmed)) {
		return { domain: 'type', value: trimmed }
	}

	// 5b. List / category queries (e.g. 'components', 'providers', 'composables', 'helpers', 'form', 'data', 'charts')
	const trimmedLower = trimmed.toLowerCase()
	if (trimmedLower === 'components' || COMPONENT_CATEGORIES.has(trimmedLower)) {
		return { domain: 'component', value: trimmed }
	}
	if (trimmedLower === 'providers') {
		return { domain: 'provider', value: 'all' }
	}
	if (trimmedLower === 'composables') {
		return { domain: 'composable', value: 'all' }
	}
	if (trimmedLower === 'helpers' || trimmedLower === 'utilities') {
		return { domain: 'helper', value: 'all' }
	}

	// 6. Check exact matches in manifests
	const typesManifest = typesData as Record<string, unknown>
	const exactTypeKey = Object.keys(typesManifest).find(k => k.toLowerCase() === trimmedLower)
	if (exactTypeKey) {
		return { domain: 'type', value: exactTypeKey }
	}

	const compManifest = componentsData as Record<string, unknown>
	const exactCompKey = Object.keys(compManifest).find(
		k => k.toLowerCase() === trimmedLower || k.toLowerCase() === `k${trimmedLower}`
	)
	if (exactCompKey) {
		return { domain: 'component', value: exactCompKey }
	}

	const provManifest = providersData as Record<string, unknown>
	const exactProvKey = Object.keys(provManifest).find(k => k.toLowerCase() === trimmedLower)
	if (exactProvKey) {
		return { domain: 'provider', value: exactProvKey }
	}

	const composablesManifest = composablesData as Record<string, { kind?: 'composable' | 'helper' }>
	const exactComposableKey = Object.keys(composablesManifest).find(k => k.toLowerCase() === trimmedLower)
	if (exactComposableKey) {
		const entry = composablesManifest[exactComposableKey]
		return { domain: entry?.kind === 'helper' ? 'helper' : 'composable', value: exactComposableKey }
	}

	// 7. Tokens: category keywords or CSS variable starting with --
	const tokenCategories = ['color', 'surface', 'border', 'typography', 'button', 'input', 'table', 'other']
	if (tokenCategories.includes(trimmed.toLowerCase()) || trimmed.startsWith('--')) {
		return { domain: 'token', value: trimmed }
	}

	// 8. Crypto topics
	const cryptoTopics = [
		'overview',
		'symmetric',
		'hybrid',
		'ecdh',
		'rsa',
		'cbc',
		'aad',
		'security',
		'e2ee',
		'keymanagement',
		'searchindex',
		'persistencesearch',
		'threatmodel',
		'securityguarantees'
	]
	if (cryptoTopics.includes(trimmed.toLowerCase())) {
		return { domain: 'crypto', value: trimmed }
	}

	// 9. Icons: exact match in icons manifest
	const iconsList = iconsData as string[]
	if (iconsList.includes(trimmedLower)) {
		return { domain: 'icon', value: trimmed }
	}

	// 9b. Preset, Init, and Config domain keywords (before fallback substring matching)
	if (PRESET_KEYWORDS[trimmedLower]) {
		return { domain: 'preset', value: PRESET_KEYWORDS[trimmedLower] }
	}
	if (INIT_KEYWORDS[trimmedLower]) {
		return { domain: 'init', value: INIT_KEYWORDS[trimmedLower] }
	}
	if (CONFIG_KEYWORDS[trimmedLower]) {
		return { domain: 'config', value: CONFIG_KEYWORDS[trimmedLower] }
	}
	if (trimmedLower === 'migration' || trimmedLower === 'migrations') {
		return { domain: 'migration', value: 'overview' }
	}

	// 10. Fallback substring matching
	const typeCandidate = Object.keys(typesManifest).find(k => k.toLowerCase().includes(trimmed.toLowerCase()))
	if (typeCandidate) {
		return { domain: 'type', value: trimmed }
	}

	const compCandidate = Object.keys(compManifest).find(k => k.toLowerCase().includes(trimmed.toLowerCase()))
	if (compCandidate) {
		return { domain: 'component', value: trimmed }
	}

	const provCandidate = Object.keys(provManifest).find(k => k.toLowerCase().includes(trimmedLower))
	if (provCandidate) {
		return { domain: 'provider', value: trimmed }
	}

	const composableCandidate = Object.keys(composablesManifest).find(k => k.toLowerCase().includes(trimmedLower))
	if (composableCandidate) {
		const entry = composablesManifest[composableCandidate]
		return { domain: entry?.kind === 'helper' ? 'helper' : 'composable', value: trimmed }
	}

	const iconCandidate = iconsList.find(i => i.toLowerCase().includes(trimmedLower))
	if (iconCandidate) {
		return { domain: 'icon', value: trimmed }
	}

	return null
}

export function handleQuery(args: IKatluxQueryArgs): IMcpToolResult {
	if (!args || !args.query || !args.query.trim()) {
		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: "Query parameter is required. Examples: 'type:IDataFilter', 'component:KDatatable', 'prop:KDatatable.virtualScroll', 'provider:CAPIFlatServerDataProvider', 'composable:useDataProvider', 'helper:sanitizeHtml', 'preset:overview', 'preset:KButton', 'init:overview', 'config:app.config.ts', 'migration:code', 'migration:encryption', 'token:color', 'icon:arrow', 'crypto:overview'."
				}
			]
		}
	}

	const resolution = detectDomain(args.query)
	if (!resolution) {
		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: `Could not resolve query "${args.query}" to any Katlux domain. Use a prefix like 'type:', 'component:', 'prop:', 'provider:', 'composable:', 'helper:', 'preset:', 'init:', 'config:', 'migration:', 'token:', 'icon:', or 'crypto:'.`
				}
			]
		}
	}

	const { domain, value } = resolution
	let subResult: { content: Array<{ type: 'text'; text: string }>; isError?: boolean }

	switch (domain) {
		case 'type':
			subResult = handleGetType({ name: value, category: args.filter as IGetTypeOptions['category'] })
			break
		case 'component': {
			const valueLower = value.trim().toLowerCase()
			const filterLower = args.filter?.trim().toLowerCase()
			if (COMPONENT_CATEGORIES.has(valueLower)) {
				subResult = handleListComponents({
					category: valueLower as ComponentCategory,
					query: args.filter
				})
			} else if (valueLower === 'all' || valueLower === 'list' || valueLower === 'components' || valueLower === '') {
				subResult = handleListComponents({
					category: filterLower && COMPONENT_CATEGORIES.has(filterLower) ? (filterLower as ComponentCategory) : undefined,
					query: filterLower && !COMPONENT_CATEGORIES.has(filterLower) ? args.filter : undefined
				})
			} else {
				subResult = handleGetComponent({ name: value, filter: args.filter })
			}
			break
		}
		case 'prop': {
			let comp = ''
			let prop = ''
			if (value.includes('.')) {
				const dotIdx = value.indexOf('.')
				comp = value.slice(0, dotIdx).trim()
				prop = value.slice(dotIdx + 1).trim()
			} else if (value.includes(':')) {
				const colonIdx = value.indexOf(':')
				comp = value.slice(0, colonIdx).trim()
				prop = value.slice(colonIdx + 1).trim()
			} else {
				comp = value
				prop = args.filter || ''
			}

			if (!prop) {
				return {
					isError: true,
					content: [
						{
							type: 'text' as const,
							text: `Missing property name for prop query "${args.query}". Format: 'prop:ComponentName.propertyName' or 'ComponentName.propertyName'.`
						}
					]
				}
			}

			subResult = handleLookupProp({ component: comp, prop })
			break
		}
		case 'provider':
			subResult = handleGetProvider({ name: value, filter: args.filter })
			break
		case 'composable':
			subResult = handleGetComposable({ name: value, kind: 'composable', filter: args.filter })
			break
		case 'helper':
			subResult = handleGetComposable({ name: value, kind: 'helper', filter: args.filter })
			break
		case 'preset':
			subResult = handleGetPreset({ target: value, filter: args.filter })
			break
		case 'init':
			subResult = handleGetInit(value, args.filter)
			break
		case 'config':
			subResult = handleGetConfig(value, args.filter)
			break
		case 'token':
			subResult = handleGetTokens({ category: value === 'all' || !value ? (args.filter || undefined) : value })
			break
		case 'icon':
			subResult = handleListIcons({ query: value === 'all' || !value ? (args.filter || undefined) : value })
			break
		case 'crypto': {
			const section = ['all', 'reference', 'examples', 'instructions'].includes(args.filter || '')
				? (args.filter as 'all' | 'reference' | 'examples' | 'instructions')
				: undefined
			const query = !section ? args.filter : undefined
			subResult = handleGetEncryption({
				topic: value === 'all' || !value ? undefined : value,
				section,
				query
			})
			break
		}
		case 'migration':
			subResult = handleGetMigration({ target: value, filter: args.filter })
			break
	}

	if (subResult.isError) {
		return subResult
	}

	const rawText = subResult.content?.[0]?.text ?? ''
	let parsedData: unknown = rawText
	try {
		parsedData = JSON.parse(rawText)
	} catch {
		// Output is raw text/markdown
	}

	if (domain === 'prop' && parsedData && typeof parsedData === 'object') {
		const raw = parsedData as {
			component?: unknown
			matchType?: unknown
			definition?: {
				name?: unknown
				type?: unknown
				default?: unknown
				description?: unknown
			}
		}
		if (raw.definition) {
			parsedData = {
				component: raw.component,
				matchType: raw.matchType,
				prop: raw.definition.name,
				type: raw.definition.type,
				default: raw.definition.default,
				description: raw.definition.description,
				definition: raw.definition
			}
		}
	}

	if (args.format === 'json') {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(
						{
							domain,
							result: parsedData
						},
						null,
						2
					)
				}
			]
		}
	}

	return {
		content: [
			{
				type: 'text' as const,
				text: formatCompactQuery(domain, parsedData)
			}
		]
	}
}
