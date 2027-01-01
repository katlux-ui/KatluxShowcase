import { z } from 'zod'
import type { ComponentCategory, IGetTypeOptions, IKatluxQueryArgs, IMcpToolResult } from '@katlux/mcp-helper/types'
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
import { findBestFuzzyMatch } from '../utils/fuzzy.js'

export const querySchema = {
	query: z
		.string()
		.min(1)
		.describe(
			"Domain-prefixed query string or keyword to look up. Prefixes: 'type:<Name>', 'component:<Name>', 'prop:<Comp>.<Prop>', 'provider:<Name|all>', 'composable:<Name|all>', 'helper:<Name|all>', 'preset:<Target|Component>', 'init:<Topic>', 'config:<Section>', 'migration:<code|encryption>', 'token:<Category>', 'icon:<Name>', 'crypto:<Topic>'. Plain queries without prefix (e.g. 'IDataFilter', 'KDatatable', 'CAPIFlatServerDataProvider', 'useDataProvider', 'preset', 'init', 'migration', 'vite.config.ts', 'nuxt.config.ts', 'app.config.ts', 'differences') are automatically resolved by smart domain matching."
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
	interface: 'type',
	interfaces: 'type',
	enum: 'type',
	enums: 'type',
	typedef: 'type',
	component: 'component',
	components: 'component',
	comp: 'component',
	cmp: 'component',
	ui: 'component',
	widget: 'component',
	widgets: 'component',
	prop: 'prop',
	props: 'prop',
	property: 'prop',
	properties: 'prop',
	attr: 'prop',
	attribute: 'prop',
	attributes: 'prop',
	slot: 'prop',
	slots: 'prop',
	event: 'prop',
	events: 'prop',
	provider: 'provider',
	providers: 'provider',
	dataprovider: 'provider',
	dataproviders: 'provider',
	'data-provider': 'provider',
	'data-providers': 'provider',
	store: 'provider',
	cache: 'provider',
	queue: 'provider',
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
	fn: 'helper',
	func: 'helper',
	function: 'helper',
	functions: 'helper',
	preset: 'preset',
	presets: 'preset',
	theme: 'preset',
	themes: 'preset',
	theming: 'preset',
	init: 'init',
	setup: 'init',
	config: 'config',
	configs: 'config',
	token: 'token',
	tokens: 'token',
	css: 'token',
	var: 'token',
	vars: 'token',
	cssvar: 'token',
	cssvars: 'token',
	'design-token': 'token',
	'design-tokens': 'token',
	icon: 'icon',
	icons: 'icon',
	svg: 'icon',
	svgs: 'icon',
	crypto: 'crypto',
	encrypt: 'crypto',
	encryption: 'crypto',
	cipher: 'crypto',
	e2ee: 'crypto',
	migration: 'migration',
	migrations: 'migration',
	migrate: 'migration',
	upgrade: 'migration',
	changelog: 'migration',
	breaking: 'migration'
}

const COMPONENT_SYNONYMS: Record<string, string> = {
	table: 'KDatatable',
	datatable: 'KDatatable',
	datagrid: 'KDatatable',
	dialog: 'KModal',
	modal: 'KModal',
	popup: 'KModal',
	dropdown: 'KDropdown',
	popover: 'KDropdown',
	combobox: 'KCombobox',
	autocomplete: 'KCombobox',
	multiselect: 'KCombobox',
	select: 'KCombobox',
	textbox: 'KTextbox',
	textfield: 'KTextbox',
	input: 'KTextbox',
	textarea: 'KTextarea',
	multiline: 'KTextarea',
	maskinput: 'KMaskTextbox',
	maskedinput: 'KMaskTextbox',
	datepicker: 'KDatePicker',
	date: 'KDatePicker',
	timepicker: 'KHourPicker',
	hourpicker: 'KHourPicker',
	hourselect: 'KHourSelect',
	treeview: 'KTree',
	tree: 'KTree',
	treeselect: 'KTreePicker',
	treepicker: 'KTreePicker',
	snackbar: 'KToast',
	notification: 'KToast',
	toast: 'KToast',
	spinner: 'KLoader',
	loader: 'KLoader',
	pager: 'KPagination',
	pagination: 'KPagination',
	tab: 'KTabs',
	tabs: 'KTabs',
	tabitem: 'KTabItem',
	accordion: 'KAccordion',
	collapse: 'KAccordion',
	card: 'KPanel',
	panel: 'KPanel',
	grid: 'KGrid',
	flex: 'KGrid',
	layout: 'KLayout',
	shell: 'KLayout',
	linechart: 'KLineChart',
	barchart: 'KBarChart',
	areachart: 'KAreaChart',
	piechart: 'KPieChart',
	donut: 'KPieChart',
	scatterchart: 'KScatterChart',
	bubble: 'KScatterChart',
	heatmap: 'KHeatMap',
	gantt: 'KGantt',
	timeline: 'KGantt',
	schedule: 'KGantt',
	productlist: 'KProductList',
	products: 'KProductList',
	catalog: 'KProductList',
	bulkactions: 'KBulkActions',
	btn: 'KButton',
	button: 'KButton',
	checkbox: 'KCheckbox',
	radiobox: 'KRadiobox',
	radio: 'KRadiobox',
	slider: 'KSlider',
	rangeslider: 'KRangeSlider',
	alert: 'KAlert',
	banner: 'KAlert',
	tooltip: 'KTooltip',
	contextmenu: 'KContextMenu',
	iterator: 'KDataIterator',
	dataiterator: 'KDataIterator',
	compositeinput: 'KCompositeInput',
	calendar: 'KCalendar',
	multitabs: 'KMultiTabs',
	svgicon: 'KIcon'
}

const PROVIDER_SYNONYMS: Record<string, string> = {
	clientdataprovider: 'CFlatClientDataProvider',
	clientprovider: 'CFlatClientDataProvider',
	flatclient: 'CFlatClientDataProvider',
	flatclientprovider: 'CFlatClientDataProvider',
	serverdataprovider: 'CAPIFlatServerDataProvider',
	serverprovider: 'CAPIFlatServerDataProvider',
	apiprovider: 'CAPIFlatServerDataProvider',
	apiserverprovider: 'CAPIFlatServerDataProvider',
	apiflatserver: 'CAPIFlatServerDataProvider',
	apiclientprovider: 'CAPIFlatClientDataProvider',
	apiflatclient: 'CAPIFlatClientDataProvider',
	treeprovider: 'CTreeClientDataProvider',
	treeclientprovider: 'CTreeClientDataProvider',
	treeserverprovider: 'CAPITreeServerDataProvider',
	apitreeserver: 'CAPITreeServerDataProvider',
	apitreeclient: 'CAPITreeClientDataProvider',
	basedataprovider: 'ADataProvider',
	dataprovider: 'ADataProvider',
	http: 'RequestProvider',
	request: 'RequestProvider',
	requestprovider: 'RequestProvider',
	cacheprovider: 'CacheProviderFactory',
	webcrypto: 'CWebCryptoEncryptionProvider',
	ecdh: 'CECDHEncryptionProvider',
	nodecrypto: 'CNodeCryptoEncryptionProvider',
	keymanager: 'CKeyManager',
	pinning: 'CKeyPinningStore',
	tofu: 'CKeyPinningStore',
	indexeddb: 'KatluxIndexedDB',
	searchindex: 'CSearchIndex'
}

const COMPOSABLE_SYNONYMS: Record<string, string> = {
	form: 'useKatluxForm',
	katluxform: 'useKatluxForm',
	i18n: 'useKatluxI18n',
	translation: 'useKatluxI18n',
	translate: 'useKatluxI18n',
	virtual: 'useVirtualDataset',
	virtualdataset: 'useVirtualDataset',
	chartdata: 'useChartData',
	requestprovider: 'useRequestProvider',
	requestqueue: 'useRequestQueue',
	debounce: 'useDebounce',
	filterlogic: 'useFilterLogic',
	sortlogic: 'useSortLogic'
}

const TYPE_SYNONYMS: Record<string, string> = {
	filter: 'IDataFilter',
	datafilter: 'IDataFilter',
	filteroperator: 'EDataFilterOperator',
	sort: 'IDataSort',
	datasort: 'IDataSort',
	cachestrategy: 'ECacheStrategy',
	provideroptions: 'IDataProviderOptions',
	encryptionoptions: 'IProviderEncryptionOptions',
	treenode: 'ITreeNode',
	datarow: 'TDataRow',
	dataresult: 'IDataResult'
}

const TOKEN_SYNONYMS: Record<string, string> = {
	colors: 'color',
	palette: 'color',
	surfaces: 'surface',
	backgrounds: 'surface',
	bg: 'surface',
	borders: 'border',
	radius: 'border',
	fonts: 'typography',
	font: 'typography',
	text: 'typography',
	buttons: 'button',
	inputs: 'input',
	tables: 'table',
	datatable: 'table'
}

const CRYPTO_SYNONYMS: Record<string, string> = {
	encrypt: 'overview',
	encryption: 'overview',
	cipher: 'overview',
	aes: 'symmetric',
	aesgcm: 'symmetric',
	gcm: 'symmetric',
	aescbc: 'cbc',
	reencrypt: 'migration',
	reencryptdataset: 'migration'
}

const MIGRATION_SYNONYMS: Record<string, string> = {
	breaking: 'code',
	changelog: 'code',
	deprecated: 'code',
	upgrade: 'code',
	e2ee: 'encryption',
	reencrypt: 'encryption',
	data: 'encryption'
}

const TOKEN_CATEGORIES = ['color', 'surface', 'border', 'typography', 'button', 'input', 'table', 'other']
const CRYPTO_TOPICS = [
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
const PRESET_TOPICS = ['overview', 'builtin', 'default', 'modern', 'dark', 'cascade', 'create', 'contracts']
const INIT_TOPICS = ['overview', 'packages', 'vue', 'nuxt', 'differences', 'ai', 'zero-import', 'i18n', 'conventions']
const CONFIG_TOPICS = ['overview', 'vue', 'nuxt', 'app', 'differences', 'presets', 'providers']
const MIGRATION_TOPICS = ['overview', 'code', 'encryption']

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
	vue: 'vue',
	vue3: 'vue',
	vite: 'vue',
	differences: 'differences',
	'nuxt-vs-vue': 'differences',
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
	'vite.config': 'vue',
	'vite.config.ts': 'vue',
	'main.ts': 'vue',
	createkatlux: 'vue',
	'nuxt.config': 'nuxt',
	'nuxt.config.ts': 'nuxt',
	'app.config': 'app',
	'app.config.ts': 'app',
	differences: 'differences',
	'nuxt-vs-vue': 'differences',
	katluxtoolkit: 'presets',
	katluxproviders: 'providers'
}

const COMPONENT_CATEGORIES = new Set(['form', 'data', 'layout', 'navigation', 'feedback', 'charts', 'ecommerce'])

interface DomainResolution {
	domain: QueryDomain
	value: string
}

function normalizeToken(raw: string): string {
	return raw.trim().toLowerCase().replace(/[-_\s]/g, '')
}

function resolveComponentName(raw: string): string | null {
	const trimmed = raw.trim()
	if (!trimmed) return null
	const compManifest = componentsData as Record<string, unknown>
	const keys = Object.keys(compManifest)
	const norm = normalizeToken(trimmed)

	const exact = keys.find(k => {
		const kn = normalizeToken(k)
		return kn === norm || kn === `k${norm}`
	})
	if (exact) return exact

	if (COMPONENT_SYNONYMS[norm]) {
		return COMPONENT_SYNONYMS[norm]
	}

	const directFuzzy = findBestFuzzyMatch(trimmed, keys, { maxDist: 2, maxRatio: 0.3 })
	if (directFuzzy) return directFuzzy

	if (!norm.startsWith('k')) {
		const kFuzzy = findBestFuzzyMatch(`K${trimmed}`, keys, { maxDist: 2, maxRatio: 0.3 })
		if (kFuzzy) return kFuzzy
	}

	return null
}

function resolveProviderName(raw: string): string | null {
	const trimmed = raw.trim()
	if (!trimmed) return null
	const provManifest = providersData as Record<string, unknown>
	const keys = Object.keys(provManifest)
	const norm = normalizeToken(trimmed)

	const exact = keys.find(k => normalizeToken(k) === norm)
	if (exact) return exact

	if (PROVIDER_SYNONYMS[norm]) {
		return PROVIDER_SYNONYMS[norm]
	}

	return findBestFuzzyMatch(trimmed, keys, { maxDist: trimmed.length >= 14 ? 4 : 2, maxRatio: 0.28 })
}

function resolveTypeName(raw: string): string | null {
	const trimmed = raw.trim()
	if (!trimmed) return null
	const typesManifest = typesData as Record<string, unknown>
	const keys = Object.keys(typesManifest)
	const norm = normalizeToken(trimmed)

	const exact = keys.find(k => normalizeToken(k) === norm)
	if (exact) return exact

	if (TYPE_SYNONYMS[norm]) {
		return TYPE_SYNONYMS[norm]
	}

	return findBestFuzzyMatch(trimmed, keys, { maxDist: 2, maxRatio: 0.28 })
}

function resolveComposableOrHelper(raw: string, expectedKind?: 'composable' | 'helper'): { kind: 'composable' | 'helper'; name: string } | null {
	const trimmed = raw.trim()
	if (!trimmed) return null
	const manifest = composablesData as Record<string, { kind?: 'composable' | 'helper' }>
	const keys = Object.keys(manifest).filter(k => !expectedKind || (manifest[k]?.kind ?? 'composable') === expectedKind)
	const norm = normalizeToken(trimmed)

	const exact = keys.find(k => normalizeToken(k) === norm)
	if (exact) {
		return { kind: manifest[exact]?.kind === 'helper' ? 'helper' : 'composable', name: exact }
	}

	if ((!expectedKind || expectedKind === 'composable') && COMPOSABLE_SYNONYMS[norm]) {
		const mapped = COMPOSABLE_SYNONYMS[norm]
		return { kind: manifest[mapped]?.kind === 'helper' ? 'helper' : 'composable', name: mapped }
	}

	const fuzzy = findBestFuzzyMatch(trimmed, keys, { maxDist: 2, maxRatio: 0.28 })
	if (fuzzy) {
		return { kind: manifest[fuzzy]?.kind === 'helper' ? 'helper' : 'composable', name: fuzzy }
	}

	if ((!expectedKind || expectedKind === 'composable') && !norm.startsWith('use')) {
		const useFuzzy = findBestFuzzyMatch(`use${trimmed}`, keys, { maxDist: 2, maxRatio: 0.28 })
		if (useFuzzy) {
			return { kind: manifest[useFuzzy]?.kind === 'helper' ? 'helper' : 'composable', name: useFuzzy }
		}
	}

	return null
}

function resolveDomainValue(domain: QueryDomain, rawValue: string): string {
	const trimmed = rawValue.trim()
	if (!trimmed) return trimmed
	const lower = trimmed.toLowerCase()
	const norm = normalizeToken(trimmed)

	switch (domain) {
		case 'component': {
			if (lower === 'all' || lower === 'list' || lower === 'components' || COMPONENT_CATEGORIES.has(lower)) {
				return trimmed
			}
			return resolveComponentName(trimmed) ?? trimmed
		}
		case 'provider': {
			if (lower === 'all' || lower === 'list' || ['client', 'server', 'base', 'hybrid', 'composable', 'crypto'].includes(lower)) {
				return trimmed
			}
			return resolveProviderName(trimmed) ?? trimmed
		}
		case 'type':
			return resolveTypeName(trimmed) ?? trimmed
		case 'composable':
		case 'helper': {
			if (lower === 'all' || lower === 'list') return trimmed
			return resolveComposableOrHelper(trimmed, domain)?.name ?? trimmed
		}
		case 'token': {
			if (lower === 'all' || trimmed.startsWith('--')) return trimmed
			if (TOKEN_CATEGORIES.includes(lower)) return lower
			if (TOKEN_SYNONYMS[norm]) return TOKEN_SYNONYMS[norm]
			return findBestFuzzyMatch(trimmed, TOKEN_CATEGORIES, { maxDist: 2, maxRatio: 0.35 }) ?? trimmed
		}
		case 'crypto': {
			if (lower === 'all' || CRYPTO_TOPICS.includes(lower) || lower === 'migration' || lower === 'reencryptdataset') {
				return trimmed
			}
			if (CRYPTO_SYNONYMS[norm]) return CRYPTO_SYNONYMS[norm]
			return findBestFuzzyMatch(trimmed, [...CRYPTO_TOPICS, 'migration'], { maxDist: 2, maxRatio: 0.3 }) ?? trimmed
		}
		case 'preset': {
			if (PRESET_TOPICS.includes(lower)) return lower
			if (PRESET_KEYWORDS[lower]) return PRESET_KEYWORDS[lower]
			const resolvedComp = resolveComponentName(trimmed)
			if (resolvedComp && (trimmed.startsWith('K') || trimmed.startsWith('k') || norm === normalizeToken(resolvedComp))) {
				return resolvedComp
			}
			return findBestFuzzyMatch(trimmed, PRESET_TOPICS, { maxDist: 2, maxRatio: 0.3 }) ?? trimmed
		}
		case 'init': {
			if (INIT_TOPICS.includes(lower)) return lower
			if (INIT_KEYWORDS[lower]) return INIT_KEYWORDS[lower]
			const matchedKey = findBestFuzzyMatch(trimmed, Object.keys(INIT_KEYWORDS), { maxDist: 2, maxRatio: 0.3 })
			return matchedKey ? INIT_KEYWORDS[matchedKey] : trimmed
		}
		case 'config': {
			if (CONFIG_TOPICS.includes(lower)) return lower
			if (CONFIG_KEYWORDS[lower]) return CONFIG_KEYWORDS[lower]
			const matchedKey = findBestFuzzyMatch(trimmed, Object.keys(CONFIG_KEYWORDS), { maxDist: 2, maxRatio: 0.3 })
			return matchedKey ? CONFIG_KEYWORDS[matchedKey] : trimmed
		}
		case 'migration': {
			if (MIGRATION_TOPICS.includes(lower) || lower.includes('@')) return trimmed
			if (MIGRATION_SYNONYMS[norm]) return MIGRATION_SYNONYMS[norm]
			return findBestFuzzyMatch(trimmed, MIGRATION_TOPICS, { maxDist: 2, maxRatio: 0.35 }) ?? trimmed
		}
		case 'prop': {
			const sepIdx = trimmed.indexOf('.') !== -1 ? trimmed.indexOf('.') : trimmed.indexOf(':')
			if (sepIdx > 0) {
				const compPart = trimmed.slice(0, sepIdx).trim()
				const propPart = trimmed.slice(sepIdx + 1).trim()
				const resolvedComp = resolveComponentName(compPart)
				if (resolvedComp && propPart) {
					return `${resolvedComp}.${propPart}`
				}
			}
			return trimmed
		}
		default:
			return trimmed
	}
}

export function detectDomain(rawQuery: string): DomainResolution | null {
	const trimmed = rawQuery.trim()
	const trimmedLower = trimmed.toLowerCase()
	const norm = normalizeToken(trimmed)

	// 1. Check for explicit prefix (or fuzzy prefix typo like "componet:KDatatable")
	const colonIdx = trimmed.indexOf(':')
	if (colonIdx > 0) {
		const prefix = trimmed.slice(0, colonIdx).toLowerCase()
		const rawVal = trimmed.slice(colonIdx + 1).trim()
		const mappedDomain =
			PREFIX_MAP[prefix] ??
			(() => {
				const fuzzyPrefix = findBestFuzzyMatch(prefix, Object.keys(PREFIX_MAP), {
					maxDist: 2,
					maxRatio: 0.35
				})
				return fuzzyPrefix ? PREFIX_MAP[fuzzyPrefix] : undefined
			})()
		if (mappedDomain) {
			return { domain: mappedDomain, value: resolveDomainValue(mappedDomain, rawVal) }
		}

		// Handle "Component:prop" colon syntax
		const compFromColon = resolveComponentName(trimmed.slice(0, colonIdx))
		if (compFromColon && rawVal) {
			return { domain: 'prop', value: `${compFromColon}.${rawVal}` }
		}
	}

	// 1b. Exact config / init / preset file keywords before dot-prop split (e.g. "nuxt.config.ts")
	if (CONFIG_KEYWORDS[trimmedLower]) {
		return { domain: 'config', value: CONFIG_KEYWORDS[trimmedLower] }
	}
	if (INIT_KEYWORDS[trimmedLower]) {
		return { domain: 'init', value: INIT_KEYWORDS[trimmedLower] }
	}
	if (PRESET_KEYWORDS[trimmedLower]) {
		return { domain: 'preset', value: PRESET_KEYWORDS[trimmedLower] }
	}

	// 2. Check for prop lookup: Component.prop (e.g. KDatatable.virtualScroll or datatable.virtualScroll)
	if (trimmed.includes('.')) {
		const dotIdx = trimmed.indexOf('.')
		const compPart = trimmed.slice(0, dotIdx).trim()
		const propPart = trimmed.slice(dotIdx + 1).trim()
		const compManifest = componentsData as Record<string, unknown>
		const resolvedComp = resolveComponentName(compPart)
		if (resolvedComp || compPart.startsWith('K') || compManifest[compPart] || compManifest[`K${compPart}`]) {
			return { domain: 'prop', value: `${resolvedComp ?? compPart}.${propPart}` }
		}
	}

	// 3. Components: starts with K followed by uppercase letter (with synonym/fuzzy correction)
	if (/^K[A-Z]/.test(trimmed)) {
		return { domain: 'component', value: resolveComponentName(trimmed) ?? trimmed }
	}

	// 4. Data / Encryption Providers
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
		return { domain: 'provider', value: resolveProviderName(trimmed) ?? trimmed }
	}

	// 4b. Composables: prefixless auto-detection for use* composables
	if (/^use[A-Z]/.test(trimmed)) {
		const resolved = resolveComposableOrHelper(trimmed, 'composable')
		return { domain: 'composable', value: resolved?.name ?? trimmed }
	}

	// 5. Types / Enums: starts with I, E, or T followed by uppercase letter
	if (/^[IET][A-Z]/.test(trimmed)) {
		return { domain: 'type', value: resolveTypeName(trimmed) ?? trimmed }
	}

	// 5b. List / category queries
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
	if (trimmedLower === 'migration' || trimmedLower === 'migrations') {
		return { domain: 'migration', value: 'overview' }
	}

	// 6. Check exact / normalized matches & synonyms across manifests
	const typesManifest = typesData as Record<string, unknown>
	const exactTypeKey = Object.keys(typesManifest).find(k => normalizeToken(k) === norm)
	if (exactTypeKey) {
		return { domain: 'type', value: exactTypeKey }
	}

	const compManifest = componentsData as Record<string, unknown>
	const exactCompKey = Object.keys(compManifest).find(
		k => normalizeToken(k) === norm || normalizeToken(k) === `k${norm}`
	)
	if (exactCompKey) {
		return { domain: 'component', value: exactCompKey }
	}

	const provManifest = providersData as Record<string, unknown>
	const exactProvKey = Object.keys(provManifest).find(k => normalizeToken(k) === norm)
	if (exactProvKey) {
		return { domain: 'provider', value: exactProvKey }
	}

	const composablesManifest = composablesData as Record<string, { kind?: 'composable' | 'helper' }>
	const exactComposableKey = Object.keys(composablesManifest).find(k => normalizeToken(k) === norm)
	if (exactComposableKey) {
		const entry = composablesManifest[exactComposableKey]
		return { domain: entry?.kind === 'helper' ? 'helper' : 'composable', value: exactComposableKey }
	}

	if (COMPONENT_SYNONYMS[norm]) {
		return { domain: 'component', value: COMPONENT_SYNONYMS[norm] }
	}
	if (PROVIDER_SYNONYMS[norm]) {
		return { domain: 'provider', value: PROVIDER_SYNONYMS[norm] }
	}
	if (COMPOSABLE_SYNONYMS[norm]) {
		const mapped = COMPOSABLE_SYNONYMS[norm]
		const entry = composablesManifest[mapped]
		return { domain: entry?.kind === 'helper' ? 'helper' : 'composable', value: mapped }
	}
	if (TYPE_SYNONYMS[norm]) {
		return { domain: 'type', value: TYPE_SYNONYMS[norm] }
	}

	// 7. Tokens: category keywords, synonyms, or CSS variable starting with --
	if (TOKEN_CATEGORIES.includes(trimmedLower) || trimmed.startsWith('--')) {
		return { domain: 'token', value: trimmed }
	}
	if (TOKEN_SYNONYMS[norm]) {
		return { domain: 'token', value: TOKEN_SYNONYMS[norm] }
	}

	// 8. Crypto topics & synonyms
	if (CRYPTO_TOPICS.includes(trimmedLower)) {
		return { domain: 'crypto', value: trimmed }
	}
	if (CRYPTO_SYNONYMS[norm]) {
		return { domain: 'crypto', value: CRYPTO_SYNONYMS[norm] }
	}

	// 9. Icons: exact match in icons manifest
	const iconsList = iconsData as string[]
	if (iconsList.includes(trimmedLower)) {
		return { domain: 'icon', value: trimmed }
	}

	// 10. Bounded Levenshtein fuzzy match on primary manifests BEFORE broad substring match
	// (avoids substring matches on short fragments stealing near-miss component/provider/type typos)
	const fuzzyComp = resolveComponentName(trimmed)
	if (fuzzyComp) {
		return { domain: 'component', value: fuzzyComp }
	}
	const fuzzyProv = resolveProviderName(trimmed)
	if (fuzzyProv) {
		return { domain: 'provider', value: fuzzyProv }
	}
	const fuzzyComposable = resolveComposableOrHelper(trimmed)
	if (fuzzyComposable) {
		return { domain: fuzzyComposable.kind, value: fuzzyComposable.name }
	}
	const fuzzyType = resolveTypeName(trimmed)
	if (fuzzyType) {
		return { domain: 'type', value: fuzzyType }
	}

	// 11. Fallback substring matching
	const typeCandidate = Object.keys(typesManifest).find(k => k.toLowerCase().includes(trimmedLower))
	if (typeCandidate) {
		return { domain: 'type', value: trimmed }
	}

	const compCandidate = Object.keys(compManifest).find(k => k.toLowerCase().includes(trimmedLower))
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

	// 12. Fuzzy fallback on keywords & icons
	const fuzzyConfig = findBestFuzzyMatch(trimmed, Object.keys(CONFIG_KEYWORDS), { maxDist: 2, maxRatio: 0.28 })
	if (fuzzyConfig) {
		return { domain: 'config', value: CONFIG_KEYWORDS[fuzzyConfig] }
	}
	const fuzzyInit = findBestFuzzyMatch(trimmed, Object.keys(INIT_KEYWORDS), { maxDist: 2, maxRatio: 0.28 })
	if (fuzzyInit) {
		return { domain: 'init', value: INIT_KEYWORDS[fuzzyInit] }
	}
	const fuzzyPreset = findBestFuzzyMatch(trimmed, Object.keys(PRESET_KEYWORDS), { maxDist: 2, maxRatio: 0.28 })
	if (fuzzyPreset) {
		return { domain: 'preset', value: PRESET_KEYWORDS[fuzzyPreset] }
	}
	const fuzzyTokenCat = findBestFuzzyMatch(trimmed, TOKEN_CATEGORIES, { maxDist: 2, maxRatio: 0.3 })
	if (fuzzyTokenCat) {
		return { domain: 'token', value: fuzzyTokenCat }
	}
	const fuzzyCrypto = findBestFuzzyMatch(trimmed, CRYPTO_TOPICS, { maxDist: 2, maxRatio: 0.28 })
	if (fuzzyCrypto) {
		return { domain: 'crypto', value: fuzzyCrypto }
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
			let comp: string
			let prop: string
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
