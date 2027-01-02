import { readFileSync, writeFileSync, existsSync } from 'fs'
import { join, resolve } from 'path'

function extractReleaseDate(changelog, version) {
	if (!changelog) return undefined
	const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
	const match = changelog.match(new RegExp(`^##\\s*\\[${escaped}\\](?:\\s*-\\s*(\\d{4}-\\d{2}-\\d{2}))?`, 'm'))
	return match?.[1] || undefined
}

function assertChangelogSynced(changelog) {
	if (!changelog) return
	const expectedHeadings = ['[Unreleased]', '[0.3.0-alpha]', '[0.2.0-alpha]']
	for (const heading of expectedHeadings) {
		if (!changelog.includes(heading)) {
			throw new Error(`[migrationsManifest] CHANGELOG.md is missing expected release section ${heading}.`)
		}
	}
}

const CODE_VERSIONS = [
	{
		version: 'unreleased',
		upgradePath: 'v0.3.0-alpha → next',
		summary: 'Removes bridged legacy event compatibility aliases, splits @katlux/mcp into 3 focused packages, and raises default PBKDF2 rounds to 600,000.',
		entries: [
			{
				id: 'unreleased-legacy-events-removed',
				kind: 'event',
				status: 'removed',
				package: '@katlux/toolkit',
				symbol: 'KDataIterator',
				from: '@page-change / @update:page / @update:itemsPerPage / @search-change',
				to: '@update:currentPage / @update:pageSize / @update:search',
				severity: 'error',
				suggestion: 'replace legacy KDataIterator events with canonical @update:currentPage, @update:pageSize, and @update:search',
				before: 'KDataIterator(:dataProvider="dp" @page-change="onPage" @update:itemsPerPage="onSize" @search-change="onSearch")',
				after: 'KDataIterator(:dataProvider="dp" @update:currentPage="onPage" @update:pageSize="onSize" @update:search="onSearch")',
				notes: 'createLegacyEventEmitter and bridged event aliases (including KProductList @page-change) were removed.'
			},
			{
				id: 'unreleased-picker-change-event-removed',
				kind: 'event',
				status: 'removed',
				package: '@katlux/toolkit',
				symbol: 'KDatePicker',
				from: '@change',
				to: '@update:modelValue',
				severity: 'error',
				suggestion: 'use "@update:modelValue" (or v-model) instead of removed "@change" event',
				before: 'KDatePicker(v-model="date" @change="onDate")',
				after: 'KDatePicker(v-model="date" @update:modelValue="onDate")'
			},
			{
				id: 'unreleased-combobox-events-removed',
				kind: 'event',
				status: 'removed',
				package: '@katlux/toolkit',
				symbol: 'KCombobox',
				from: '@change / @scroll-state-change',
				to: '@update:modelValue / @update:scrollState',
				severity: 'error',
				suggestion: 'use "@update:modelValue" and "@update:scrollState" instead of legacy KCombobox events',
				before: 'KCombobox(:dataProvider="dp" labelField="name" @change="onPick" @scroll-state-change="onScroll")',
				after: 'KCombobox(:dataProvider="dp" labelField="name" @update:modelValue="onPick" @update:scrollState="onScroll")'
			},
			{
				id: 'unreleased-treepicker-events-removed',
				kind: 'event',
				status: 'removed',
				package: '@katlux/toolkit',
				symbol: 'KTreePicker',
				from: '@change / @scroll-state-change',
				to: '@update:modelValue / @update:scrollState',
				severity: 'error',
				suggestion: 'use "@update:modelValue" and "@update:scrollState" instead of legacy KTreePicker events',
				before: 'KTreePicker(:dataProvider="tree" labelField="name" @change="onNode" @scroll-state-change="onScroll")',
				after: 'KTreePicker(:dataProvider="tree" labelField="name" @update:modelValue="onNode" @update:scrollState="onScroll")'
			},
			{
				id: 'unreleased-gantt-task-change-removed',
				kind: 'event',
				status: 'removed',
				package: '@katlux/toolkit',
				symbol: 'KGantt',
				from: '@task-change',
				to: '@update:task',
				severity: 'error',
				suggestion: 'use "@update:task" instead of removed "@task-change" event',
				before: 'KGantt(:dataProvider="ganttDp" :columns="cols" @task-change="onTask")',
				after: 'KGantt(:dataProvider="ganttDp" :columns="cols" @update:task="onTask")'
			},
			{
				id: 'unreleased-create-legacy-event-emitter-removed',
				kind: 'api',
				status: 'removed',
				package: '@katlux/toolkit',
				symbol: 'createLegacyEventEmitter',
				from: 'createLegacyEventEmitter(...)',
				to: 'defineEmits / canonical update:* emits',
				severity: 'error',
				suggestion: 'emit canonical Vue 3 update:* events directly (createLegacyEventEmitter was removed)',
				notes: 'Preset and toolkit components must emit canonical update:* events without legacy bridge emitters.'
			},
			{
				id: 'unreleased-mcp-package-split',
				kind: 'config',
				status: 'renamed',
				package: '@katlux/mcp-helper',
				symbol: '@katlux/mcp',
				from: '@katlux/mcp (monolithic package & single-purpose katlux_get_*/katlux_scaffold_* tools)',
				to: '@katlux/mcp-core + @katlux/mcp-helper (+ opt-in @katlux/mcp-workflow) with katlux_query, katlux_scaffold, katlux_validate_code',
				severity: 'warning',
				suggestion: 'run katlux-ai-init or pin @katlux/mcp-core, @katlux/mcp-helper, and @katlux/mcp-workflow together via npx -p and --plugin in your IDE MCP config',
				before: 'npx -y @katlux/mcp@alpha',
				after: 'npx -y -p @katlux/mcp-core@<version> -p @katlux/mcp-helper@<version> -p @katlux/mcp-workflow@<version> katlux-mcp-core --plugin @katlux/mcp-helper --plugin @katlux/mcp-workflow'
			},
			{
				id: 'unreleased-pbkdf2-600k',
				kind: 'api',
				status: 'behavior-changed',
				package: '@katlux/providers',
				symbol: 'CKeyManager',
				from: '310,000 implicit PBKDF2 iterations without persisting metadata',
				to: '600,000 default PBKDF2 iterations; persist { salt, iterations } returned by deriveKey / deriveAuthAndEncryptionKeys',
				severity: 'warning',
				suggestion: 'persist both salt and iterations together; set kdfIterations: 100_000 or kdf: "hkdf" on constrained edge runtimes',
				before: 'const { key, salt } = await CKeyManager.deriveKey(passphrase, { kdf: "pbkdf2" })',
				after: 'const { key, salt, iterations } = await CKeyManager.deriveKey(passphrase, { kdf: "pbkdf2" })\n// Persist { salt, iterations } alongside ciphertext'
			}
		]
	},
	{
		version: '0.3.0-alpha',
		upgradePath: 'v0.2.x → v0.3.x',
		summary: 'Standardizes Vue 3 update:* events, replaces MultiTabs alias & types, moves selection state from provider to component v-model, and hardens crypto/slot contracts.',
		entries: [
			{
				id: '0.3.0-datatable-events',
				kind: 'event',
				status: 'removed',
				package: '@katlux/toolkit',
				symbol: 'KDatatable',
				from: '@page-change / @sort-change / @filter-change',
				to: '@update:currentPage / @update:sortList / @update:filter',
				severity: 'error',
				suggestion: 'use "@update:currentPage", "@update:sortList", and "@update:filter" on KDatatable',
				before: 'KDatatable(:dataProvider="dp" @page-change="onPage" @sort-change="onSort" @filter-change="onFilter")',
				after: 'KDatatable(:dataProvider="dp" @update:currentPage="onPage" @update:sortList="onSort" @update:filter="onFilter")'
			},
			{
				id: '0.3.0-productlist-page-change',
				kind: 'event',
				status: 'deprecated',
				package: '@katlux/block-ecommerce',
				symbol: 'KProductList',
				from: '@page-change',
				to: '@update:currentPage',
				severity: 'warning',
				suggestion: 'use "@update:currentPage" instead of deprecated "@page-change" on KProductList',
				before: 'KProductList(:dataProvider="products" @page-change="onPage")',
				after: 'KProductList(:dataProvider="products" @update:currentPage="onPage")'
			},
			{
				id: '0.3.0-multitabs-component',
				kind: 'component',
				status: 'deprecated',
				package: '@katlux/toolkit',
				symbol: 'MultiTabs',
				from: 'MultiTabs',
				to: 'KMultiTabs',
				severity: 'warning',
				suggestion: 'use "KMultiTabs" instead (<MultiTabs> is a deprecated compatibility alias)',
				before: 'MultiTabs(v-model="groups")',
				after: 'KMultiTabs(v-model="groups")'
			},
			{
				id: '0.3.0-multitabs-types',
				kind: 'type',
				status: 'deprecated',
				package: '@katlux/toolkit',
				symbol: 'MultiTabsTab',
				from: 'MultiTabsTab / MultiTabsGroup',
				to: 'KMultiTabsTab / KMultiTabsGroup',
				severity: 'warning',
				suggestion: 'use "KMultiTabsTab" and "KMultiTabsGroup" from "@katlux/toolkit" instead',
				before: "import type { MultiTabsTab, MultiTabsGroup } from '@katlux/toolkit'",
				after: "import type { KMultiTabsTab, KMultiTabsGroup } from '@katlux/toolkit'"
			},
			{
				id: '0.3.0-provider-selection-state',
				kind: 'api',
				status: 'behavior-changed',
				package: '@katlux/toolkit',
				symbol: 'IDataProviderState',
				from: 'provider.state.selectedRows / provider.state.selectAll',
				to: 'v-model:selectedRows, v-model:selectAll, and selectAllScope on KDatatable / KDataIterator / KGantt / KTree',
				severity: 'warning',
				suggestion: 'bind v-model:selectedRows, v-model:selectAll, and selectAllScope on the UI component instead of mutating provider.state',
				before: 'const selected = provider.state.selectedRows',
				after: 'KDatatable(:dataProvider="dp" v-model:selectedRows="selected" v-model:selectAll="allSelected" selectAllScope="dataset")'
			},
			{
				id: '0.3.0-klayout-dynamic-slots',
				kind: 'slot',
				status: 'behavior-changed',
				package: '@katlux/toolkit',
				symbol: 'KLayout',
				from: 'Hardcoded slot forwarding in KLayout wrapper',
				to: 'Dynamic $slots forwarding (v-for="(_, slot) in $slots") supporting custom preset slots (#toolbar, #statusbar, etc.)',
				severity: 'warning',
				suggestion: 'forward all slots dynamically with `template(v-for="(_, slot) in $slots" #[slot]="scope")` in custom KLayout presets',
				notes: 'Custom presets can declare arbitrary named slots on KLayout without editing @katlux/toolkit.'
			},
			{
				id: '0.3.0-datatable-error-and-cell-slots',
				kind: 'slot',
				status: 'behavior-changed',
				package: '@katlux/toolkit',
				symbol: 'KDatatable',
				from: 'Unprotected virtual row/dataset failures without slot fallback',
				to: '#cell-[field], #header-[field], and #error slots (or cellSlots / headerSlots props) with row-level error isolation',
				severity: 'warning',
				suggestion: 'use #cell-[field], #header-[field], and #error template slots for custom cells and virtual/dataset error states'
			},
			{
				id: '0.3.0-rewrite-encrypted-filters',
				kind: 'api',
				status: 'removed',
				package: '@katlux/providers',
				symbol: 'rewriteEncryptedFilters',
				from: 'In-house SQL string generator & silent plaintext fallback in rewriteEncryptedFilters',
				to: 'Pure IDataFilter AST output (throws explicitly on unsupported operators or invalid range bounds)',
				severity: 'error',
				suggestion: 'consume the returned IDataFilter[] AST in your ORM/query adapter instead of legacy SQL string output',
				before: 'const sqlWhere = rewriteEncryptedFilters(filters, config)',
				after: 'const rewrittenAst = await rewriteEncryptedFilters(filters, { blindIndexFields, trigramFields, rangeBuckets })'
			},
			{
				id: '0.3.0-crypto-strict-defaults',
				kind: 'api',
				status: 'behavior-changed',
				package: '@katlux/providers',
				symbol: 'CWebCryptoEncryptionProvider',
				from: "extractable: true defaults, kdf: 'none' with raw strings, and unguarded encryptRange buckets",
				to: "extractable: false by default, strict mode rejects kdf: 'none' passphrases, and rangeBuckets fail closed on unclassified fields (ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD) while enforcing DEFAULT_MIN_BUCKET_STEP (100) + sensitive-field blocks",
				severity: 'warning',
				suggestion: "use kdf: 'pbkdf2' (or 32-byte Uint8Array/CryptoKey with kdf: 'none'), declare sensitivity: 'standard' (or a sensitive class) on every rangeBuckets field (or temporarily opt out via rangeBucketPolicy: { requireClassification: false }), and provide step >= 100 + explicit domain bounds"
			},
			{
				id: '0.3.0-auto-ai-reference-opt-in',
				kind: 'config',
				status: 'behavior-changed',
				package: '@katlux/toolkit',
				symbol: 'autoAiReference',
				from: 'autoAiReference defaulted to true during dev',
				to: 'autoAiReference defaults to false; opt in via vite.config.ts (katlux({ autoAiReference: true })) or nuxt.config.ts, or run `npx @katlux/toolkit@alpha katlux-ai-init --all`',
				severity: 'warning',
				suggestion: 'run `npx @katlux/toolkit@alpha katlux-ai-init --all`, set katlux({ autoAiReference: true }) in vite.config.ts, or set katluxToolkit: { autoAiReference: true } in nuxt.config.ts',
				before: 'modules: ["@katlux/toolkit"]',
				after: 'modules: ["@katlux/toolkit"],\nkatluxToolkit: { autoAiReference: true }'
			}
		]
	},
	{
		version: '0.2.0-alpha',
		upgradePath: 'v0.1.x → v0.2.x',
		summary: 'Removes CompatRef/CompatArray from ADataProvider, standardizes KCalendar/KDatePicker props, removes stubbed KSearchTree components, and enforces CSS variables & preset selectors.',
		entries: [
			{
				id: '0.2.0-dataprovider-plain-properties',
				kind: 'api',
				status: 'removed',
				package: '@katlux/providers',
				symbol: 'ADataProvider',
				from: 'provider.pageData.value / provider.currentPage.value (CompatRef / CompatArray)',
				to: 'provider.pageData / provider.currentPage (plain arrays/primitives) + useDataProvider(() => provider) in Vue',
				severity: 'error',
				suggestion: 'access provider.pageData and provider.currentPage directly, or destructure refs from useDataProvider(() => provider) in Vue components',
				before: 'const rows = provider.pageData.value\nconst page = provider.currentPage.value',
				after: 'const rows = provider.pageData\nconst page = provider.currentPage\n// In Vue SFC:\nconst { pageData, currentPage } = useDataProvider(() => provider)'
			},
			{
				id: '0.2.0-compat-types-removed',
				kind: 'type',
				status: 'removed',
				package: '@katlux/providers',
				symbol: 'CompatRef',
				from: 'CompatRef / CompatArray',
				to: 'T[] and useDataProvider() reactive Ref<T>',
				severity: 'error',
				suggestion: 'use plain arrays (T[]) or Ref<T> returned by useDataProvider() instead (CompatRef / CompatArray were removed)'
			},
			{
				id: '0.2.0-datepicker-calendar-props',
				kind: 'prop',
				status: 'removed',
				package: '@katlux/toolkit',
				symbol: 'KDatePicker',
				from: 'calendarDefinedDays / calendarMarkedDays',
				to: 'definedDays / markedDays',
				severity: 'error',
				suggestion: 'use "definedDays" and "markedDays" instead of removed "calendarDefinedDays" / "calendarMarkedDays"',
				before: 'KDatePicker(:calendarDefinedDays="defined" :calendarMarkedDays="marked")',
				after: 'KDatePicker(:definedDays="defined" :markedDays="marked")'
			},
			{
				id: '0.2.0-datetimepicker-calendar-props',
				kind: 'prop',
				status: 'removed',
				package: '@katlux/toolkit',
				symbol: 'KDateTimePicker',
				from: 'calendarDefinedDays / calendarMarkedDays',
				to: 'definedDays / markedDays',
				severity: 'error',
				suggestion: 'use "definedDays" and "markedDays" instead of removed "calendarDefinedDays" / "calendarMarkedDays"',
				before: 'KDateTimePicker(:calendarDefinedDays="defined" :calendarMarkedDays="marked")',
				after: 'KDateTimePicker(:definedDays="defined" :markedDays="marked")'
			},
			{
				id: '0.2.0-search-tree-removed',
				kind: 'component',
				status: 'removed',
				package: '@katlux/toolkit',
				symbol: 'KSearchTree',
				from: 'KSearchTree / KSearchTreeDropdown',
				to: 'KTree / KTreePicker with DataProvider filter parameters',
				severity: 'error',
				suggestion: 'use "KTree" or "KTreePicker" with a CTreeClientDataProvider / CAPITreeServerDataProvider instead',
				before: 'KSearchTreeDropdown(:data="nodes")',
				after: 'KTreePicker(:dataProvider="treeProvider" labelField="name" :searchbox="true")'
			},
			{
				id: '0.2.0-tree-provider-generics',
				kind: 'type',
				status: 'behavior-changed',
				package: '@katlux/providers',
				symbol: 'CAPIFlatClientDataProvider',
				from: 'Untyped CAPIFlatClientDataProvider / raw tree node objects',
				to: 'CAPIFlatClientDataProvider<TRow = TDataRow>, TTreeRow<TRow>, and ITreeDataProvider<TRow>',
				severity: 'warning',
				suggestion: 'parameterize providers with <TRow> and type tree wrappers with ITreeNode<TRow> / TTreeRow<TRow> / ITreeDataProvider<TRow>'
			},
			{
				id: '0.2.0-codeblock-v-pre',
				kind: 'slot',
				status: 'behavior-changed',
				package: '@katlux/toolkit',
				symbol: 'CodeBlock',
				from: 'Unescaped {{ ... }} Mustache expressions inside <pre> slots',
				to: 'Add `v-pre` directive on <pre> (`pre(v-pre)`) inside CodeBlock slots',
				severity: 'warning',
				suggestion: 'add v-pre to <pre> blocks containing Vue Mustache interpolation so the template compiler does not parse example code'
			},
			{
				id: '0.2.0-preset-tokens-and-selectors',
				kind: 'token',
				status: 'renamed',
				package: '@katlux/preset-modern',
				symbol: 'CSS Tokens',
				from: 'Non-canonical --k-color-*, --k-bg-*, --k-text-*, --k-border-*, --k-spacing-* tokens and [data-preset*="..."] selectors',
				to: 'Canonical tokens (--primary-500, --success-color, --warning-color, --error-color, --info-color, --background-color, --font-color-primary, --font-color-secondary, --border-color, --border-radius-md, --gap-sm, --gap-md, --gap-lg) and [data-preset~="<name>"]',
				severity: 'warning',
				suggestion: 'use canonical Katlux CSS custom properties from tokens.manifest.json and space-separated [data-preset~="<name>"] selectors',
				before: '[data-preset*="modern"] { color: var(--k-text-primary); background: var(--k-bg-surface); }',
				after: '[data-preset~="modern"] { color: var(--font-color-primary); background: var(--background-color); }'
			}
		]
	}
]

const VALIDATOR_RULES = {
	components: {
		MultiTabs: {
			to: 'KMultiTabs',
			version: '0.3.0-alpha',
			severity: 'warning',
			suggestion: 'use "KMultiTabs" instead (<MultiTabs> is a deprecated compatibility alias)'
		},
		KSearchTree: {
			to: 'KTree',
			version: '0.2.0-alpha',
			severity: 'error',
			suggestion: 'use "KTree" or "KTreePicker" with DataProvider filter parameters instead (KSearchTree was removed)'
		},
		KSearchTreeDropdown: {
			to: 'KTreePicker',
			version: '0.2.0-alpha',
			severity: 'error',
			suggestion: 'use "KTreePicker" with DataProvider filter parameters instead (KSearchTreeDropdown was removed)'
		}
	},
	props: {
		KDatePicker: {
			calendarDefinedDays: {
				to: 'definedDays',
				version: '0.2.0-alpha',
				severity: 'error',
				suggestion: 'use "definedDays" instead (removed in 0.2.0-alpha)'
			},
			calendarMarkedDays: {
				to: 'markedDays',
				version: '0.2.0-alpha',
				severity: 'error',
				suggestion: 'use "markedDays" instead (removed in 0.2.0-alpha)'
			}
		},
		KDateTimePicker: {
			calendarDefinedDays: {
				to: 'definedDays',
				version: '0.2.0-alpha',
				severity: 'error',
				suggestion: 'use "definedDays" instead (removed in 0.2.0-alpha)'
			},
			calendarMarkedDays: {
				to: 'markedDays',
				version: '0.2.0-alpha',
				severity: 'error',
				suggestion: 'use "markedDays" instead (removed in 0.2.0-alpha)'
			}
		}
	},
	events: {
		KDatatable: {
			'page-change': {
				to: '@update:currentPage',
				version: '0.3.0-alpha',
				severity: 'error',
				suggestion: 'use "@update:currentPage" instead of removed "@page-change"'
			},
			'sort-change': {
				to: '@update:sortList',
				version: '0.3.0-alpha',
				severity: 'error',
				suggestion: 'use "@update:sortList" instead of removed "@sort-change"'
			},
			'filter-change': {
				to: '@update:filter',
				version: '0.3.0-alpha',
				severity: 'error',
				suggestion: 'use "@update:filter" instead of removed "@filter-change"'
			}
		},
		KDataIterator: {
			'page-change': {
				to: '@update:currentPage',
				version: 'unreleased',
				severity: 'error',
				suggestion: 'use "@update:currentPage" instead of removed "@page-change"'
			},
			'update:page': {
				to: '@update:currentPage',
				version: 'unreleased',
				severity: 'error',
				suggestion: 'use "@update:currentPage" instead of removed "@update:page"'
			},
			'update:itemsPerPage': {
				to: '@update:pageSize',
				version: 'unreleased',
				severity: 'error',
				suggestion: 'use "@update:pageSize" instead of removed "@update:itemsPerPage"'
			},
			'search-change': {
				to: '@update:search',
				version: 'unreleased',
				severity: 'error',
				suggestion: 'use "@update:search" instead of removed "@search-change"'
			}
		},
		KDatePicker: {
			change: {
				to: '@update:modelValue',
				version: 'unreleased',
				severity: 'error',
				suggestion: 'use "@update:modelValue" instead of removed "@change"'
			}
		},
		KTreePicker: {
			change: {
				to: '@update:modelValue',
				version: 'unreleased',
				severity: 'error',
				suggestion: 'use "@update:modelValue" instead of removed "@change"'
			},
			'scroll-state-change': {
				to: '@update:scrollState',
				version: 'unreleased',
				severity: 'error',
				suggestion: 'use "@update:scrollState" instead of removed "@scroll-state-change"'
			}
		},
		KCombobox: {
			change: {
				to: '@update:modelValue',
				version: 'unreleased',
				severity: 'error',
				suggestion: 'use "@update:modelValue" instead of removed "@change"'
			},
			'scroll-state-change': {
				to: '@update:scrollState',
				version: 'unreleased',
				severity: 'error',
				suggestion: 'use "@update:scrollState" instead of removed "@scroll-state-change"'
			}
		},
		KGantt: {
			'task-change': {
				to: '@update:task',
				version: 'unreleased',
				severity: 'error',
				suggestion: 'use "@update:task" instead of removed "@task-change"'
			}
		},
		KProductList: {
			'page-change': {
				to: '@update:currentPage',
				version: '0.3.0-alpha',
				severity: 'warning',
				suggestion: 'use "@update:currentPage" instead of deprecated "@page-change"'
			}
		}
	},
	slots: {},
	types: {
		MultiTabsTab: {
			to: 'KMultiTabsTab',
			version: '0.3.0-alpha',
			severity: 'warning',
			suggestion: 'use "KMultiTabsTab" instead'
		},
		MultiTabsGroup: {
			to: 'KMultiTabsGroup',
			version: '0.3.0-alpha',
			severity: 'warning',
			suggestion: 'use "KMultiTabsGroup" instead'
		},
		CompatRef: {
			to: 'T / useDataProvider()',
			version: '0.2.0-alpha',
			severity: 'error',
			suggestion: 'use plain provider properties or useDataProvider() instead (CompatRef was removed)'
		},
		CompatArray: {
			to: 'T[]',
			version: '0.2.0-alpha',
			severity: 'error',
			suggestion: 'use plain arrays (T[]) instead (CompatArray was removed)'
		},
		createLegacyEventEmitter: {
			to: 'defineEmits',
			version: 'unreleased',
			severity: 'error',
			suggestion: 'emit canonical Vue 3 update:* events directly (createLegacyEventEmitter was removed)'
		}
	},
	tokens: {
		'--k-color-primary': {
			to: '--primary-500',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--primary-500" instead'
		},
		'--k-color-success': {
			to: '--success-color',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--success-color" instead'
		},
		'--k-color-warning': {
			to: '--warning-color',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--warning-color" instead'
		},
		'--k-color-danger': {
			to: '--error-color',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--error-color" instead'
		},
		'--k-color-info': {
			to: '--info-color',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--info-color" instead'
		},
		'--k-bg-surface': {
			to: '--background-color',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--background-color" instead'
		},
		'--k-text-primary': {
			to: '--font-color-primary',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--font-color-primary" instead'
		},
		'--k-text-secondary': {
			to: '--font-color-secondary',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--font-color-secondary" instead'
		},
		'--k-border-color': {
			to: '--border-color',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--border-color" instead'
		},
		'--k-border-radius': {
			to: '--border-radius-md',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--border-radius-md" instead'
		},
		'--k-spacing-sm': {
			to: '--gap-sm',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--gap-sm" instead'
		},
		'--k-spacing-md': {
			to: '--gap-md',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--gap-md" instead'
		},
		'--k-spacing-lg': {
			to: '--gap-lg',
			version: '0.2.0-alpha',
			severity: 'warning',
			suggestion: 'use "--gap-lg" instead'
		}
	}
}

const ENCRYPTION_MIGRATION = {
	id: 'encryption',
	title: 'Encrypted Data Migration Recipe (@katlux/providers)',
	summary:
		'Step-by-step zero-downtime guide for migrating Katlux encrypted envelopes, rotating keys with CKeyManager, re-encrypting datasets via cursor-resumable reencryptDataset / reencryptBatch (with dryRun), re-tokenizing CSearchIndex blind indexes, and migrating encrypted IndexedDB/cache stores.',
	policy: [
		'Alpha Format Evolution: Katlux encryption formats are not frozen during @alpha and may change between alpha releases; every format or default change retains envelope metadata and provides a supported, tested migration path.',
		'Zero-Downtime Rolling Compatibility: Keep legacy decryption keys in your keyring alongside activeKid / targetKid until all persisted records, blind indexes, and offline queues finish migrating.',
		'Strict Upgrade Guarantee: Re-encrypted envelopes always upgrade to AES-GCM with explicit AAD binding (aad: true, aadScheme) and current KDF metadata.'
	],
	steps: [
		{
			step: 1,
			id: 'envelope-inspection',
			title: '1. Inspect Envelope Version, KDF & AAD Metadata',
			summary:
				'Read stored IEncryptedPayload envelopes and companion blind-index metadata columns before starting migration so the keyring, KDF bounds, and AAD fallback flags match historical records.',
			apis: [
				'isEncrypted(payload)',
				'IEncryptedPayload (alg, kid, kdf, iter, salt, aad, aadScheme, sharedKey, signature)',
				'isFieldBlindIndexStale(row, field, options)'
			],
			checks: [
				'Verify __encrypted === true and inspect alg (AES-GCM, AES-CBC-256+HMAC-SHA-256, RSA-OAEP-4096+AES-GCM-256, ECDH-P-256+AES-GCM-256).',
				'Check kid (legacy key era such as k2025 vs targetKid k2026) and confirm every historical kid is present in keyring (omitted kid resolves to "default").',
				'Inspect kdf (PBKDF2 | HKDF | undefined), iter (default 600,000; enforced [1,000, maxAllowedIterations]), and salt (saltless PBKDF2/HKDF throws ERR_MISSING_KDF_SALT).',
				'Check aad boolean and aadScheme ("canonical-field-v1" | "request-context-v1" | "explicit"): legacy unbound envelopes (aad !== true) require allowUnboundAadFallback: true in non-strict mode during migration and are automatically upgraded to aad: true with aadScheme.',
				'Inspect blind-index / trigram metadata columns (*_bidx_version, *_bidx_scheme, *_trigrams_version, *_trigrams_scheme) via isFieldBlindIndexStale().'
			],
			codeExample: `import { isEncrypted, isFieldBlindIndexStale, type IEncryptedPayload } from '@katlux/providers'

function inspectRowMetadata(row: Record<string, unknown>, field: string) {
  const raw = row[field]
  const envelope: IEncryptedPayload | null = isEncrypted(raw)
    ? (raw as IEncryptedPayload)
    : (typeof raw === 'string' && raw.includes('__encrypted') ? JSON.parse(raw) : null)

  return {
    hasEnvelope: Boolean(envelope?.__encrypted),
    alg: envelope?.alg,
    kid: envelope?.kid ?? 'unversioned',
    kdf: envelope?.kdf ?? 'none',
    iter: envelope?.iter,
    hasSalt: Boolean(envelope?.salt),
    hasAadBinding: envelope?.aad === true,
    aadScheme: envelope?.aadScheme ?? 'legacy-unspecified',
    bidxVersion: row[\`\${field}_bidx_version\`],
    bidxScheme: row[\`\${field}_bidx_scheme\`]
  }
}`
		},
		{
			step: 2,
			id: 'key-rotation',
			title: '2. Generate, Derive & Rotate Keys with CKeyManager',
			summary:
				'Provision target encryption keys, domain-separated HMAC keys, or re-wrapped tenant ADEKs with CKeyManager while retaining previous keys in a multi-KID keyring for zero-downtime decryption.',
			apis: [
				'CKeyManager.deriveKey(passphrase, options)',
				'CKeyManager.deriveAuthAndEncryptionKeys(passphrase, salt, options)',
				'CKeyManager.deriveBlindIndexHmacKey(keyMaterial, options)',
				'CKeyManager.generateAccountDataKey(bits, extractable)',
				'CKeyManager.rewrapAccountKeyForUser(wrappedKey, myPriv, recipientPub)',
				'CKeyManager.rekeyUserKeypair(params)',
				'CKeyManager.rekeyEncryptedPayload(payload, oldKey, newKey, options)'
			],
			checks: [
				'Always persist { salt, iterations } returned by deriveKey / deriveAuthAndEncryptionKeys (no implicit 310,000-round fallback).',
				'Keep 600,000 PBKDF2 iterations on browsers/standard servers; use kdfIterations: 100_000 (or kdf: "hkdf" / raw 32-byte CryptoKey) on constrained edge runtimes.',
				'For user password changes without re-encrypting bulk tables, use CKeyManager.rekeyUserKeypair() to re-wrap only the user private/signing keys.',
				'Build both data keyring ({ [oldKid]: oldKey, [targetKid]: newKey }) and IBlindIndexKeyring ({ activeKid, keys: { old: { status: "search-only" }, next: { status: "active" } } }).'
			],
			codeExample: `import { CKeyManager, type IBlindIndexKeyring } from '@katlux/providers'

// Derive target encryption key and persist { salt, iterations } alongside key metadata
const derived = await CKeyManager.deriveKey(newPassphrase, { kdf: 'pbkdf2', iterations: 600_000 })
const hmac2026 = await CKeyManager.deriveBlindIndexHmacKey(newHmacSecret, { kdfIterations: 600_000 })

// Multi-KID keyrings keep legacy keys readable while writing strictly under targetKid / activeKid
const dataKeyring = {
  k2025: oldEncryptionKey,
  k2026: derived.key
}

const blindIndexKeyring: IBlindIndexKeyring = {
  activeKid: 'k2026',
  keys: {
    k2025: { key: oldHmacKey, status: 'search-only' },
    k2026: { key: hmac2026, status: 'active' }
  }
}`
		},
		{
			step: 3,
			id: 'batch-reencryption',
			title: '3. Run Cursor-Resumable reencryptDataset / reencryptBatch (Dry Run First)',
			summary:
				'Validate keys, KDF parameters, AAD bindings, and blind-index versioning with dryRun: true first, then stream batches in-place with optimistic concurrency retries, AbortSignal cancellation, and checkpoint cursor resumption.',
			apis: [
				'reencryptDataset(options)',
				'reencryptBatch(rows, options)',
				'buildAadString(row, field, options)',
				'IMigrationProgress',
				'IMigrationSummary'
			],
			checks: [
				'Run with dryRun: true first to catch decryption, salt-budget (maxSaltDerivations), or tokenVersion errors before writing.',
				'Bind deterministic AAD via buildAad / aadFields / baseAad; enable allowUnboundAadFallback: true only when migrating legacy unbound envelopes.',
				'Configure versionField (default "updatedAt") and refetchRow + maxRetries for optimistic concurrency CAS conflict resolution.',
				'Persist progress.checkpoint.lastProcessedId in onProgress and pass it back as options.cursor to resume interrupted jobs.'
			],
			codeExample: `import { reencryptDataset } from '@katlux/providers'

// Phase A: dryRun verification (zero writes)
const drySummary = await reencryptDataset({
  keyring: dataKeyring,
  targetKid: 'k2026',
  encryptedFields: ['email', 'ssn'],
  aadFields: ['tenantId', 'id'],
  baseAad: 'users',
  allowUnboundAadFallback: true,
  blindIndex: { fields: ['email'], keyring: blindIndexKeyring, version: 'v2', persistScheme: true },
  staleTokenVersions: ['v1', 'unversioned'],
  dryRun: true,
  batchSize: 100,
  fetchBatch: (cursor, limit) => db.fetchUsersPage(cursor, limit),
  updateRow: async () => true
})

if (!drySummary.success) {
  throw new Error(\`Dry run failed: \${drySummary.failedRows.length} row(s)\`)
}

// Phase B: resumable production migration with CAS + checkpointing
const controller = new AbortController()
const summary = await reencryptDataset({
  keyring: dataKeyring,
  targetKid: 'k2026',
  encryptedFields: ['email', 'ssn'],
  aadFields: ['tenantId', 'id'],
  baseAad: 'users',
  allowUnboundAadFallback: true,
  blindIndex: { fields: ['email'], keyring: blindIndexKeyring, version: 'v2', persistScheme: true },
  staleTokenVersions: ['v1', 'unversioned'],
  cursor: savedCheckpointCursor,
  batchSize: 100,
  versionField: 'updatedAt',
  maxRetries: 3,
  signal: controller.signal,
  fetchBatch: (cursor, limit) => db.fetchUsersPage(cursor, limit),
  refetchRow: (id) => db.findUserById(id),
  updateRow: (id, patch, expectedVersion) => db.compareAndSwapUser(id, patch, expectedVersion),
  onProgress: async (p) => {
    await checkpointStore.save({ cursor: p.currentCursor, scanned: p.scannedRows })
  }
})`
		},
		{
			step: 4,
			id: 'blind-index-retokenization',
			title: '4. Re-Tokenize CSearchIndex Blind Indexes & Trigrams',
			summary:
				'Safely transition *_bidx and *_trigrams columns when rotating HMAC keys or changing normalization/framing schemes without breaking live queries.',
			apis: [
				'validateReindexTokenVersioning(options)',
				'CKeyManager.computeWriteBlindIndex(value, keyring, options)',
				'CKeyManager.computeMultiBlindIndex(value, keyring, options)',
				'CKeyManager.computeBlindIndexSchemeId(options)',
				'CKeyManager.assertValidBlindIndexSchemeId(schemeId, expectedSchemeId, context)',
				'CKeyManager.verifyRowBlindIndexScheme(row, field, options)',
				'rewriteEncryptedFilters(filters, config)',
				'provider.setEncryption(options)'
			],
			checks: [
				'Always supply an explicit non-empty tokenVersion (or blindIndex.version); omitting it throws ERR_REINDEX_TOKEN_VERSION_REQUIRED.',
				'persistScheme defaults to true during reencryptBatch / reencryptDataset so every re-indexed row stamps *_bidx_scheme / *_trigrams_scheme (and isFieldBlindIndexStale detects legacy untagged rows automatically).',
				'At query time, CSearchIndex, verifyRowBlindIndexScheme, and rewriteEncryptedFilters (via persistedTokenScheme / expectedTokenScheme / requireTokenScheme) fail loudly with ERR_BIDX_SCHEME_MISSING, ERR_BIDX_SCHEME_UNKNOWN, or ERR_BIDX_SCHEME_MISMATCH pointing to reencryptDataset instead of returning silent empty results.',
				'Never reuse a tokenVersion across different normalization/scoping schemes (throws ERR_REINDEX_VERSION_BUMP_REQUIRED unless allowSameVersionReindex: true).',
				'Keep previous HMAC keys as status: "search-only" in IBlindIndexKeyring so rewriteEncryptedFilters and computeMultiBlindIndex match both eras during rollout.',
				'For in-memory client providers (CFlatClientDataProvider / CTreeClientDataProvider), call provider.setEncryption(newConfig) to rebuild CSearchIndex and invalidate _decryptedCache.',
				'Retire old "search-only" keys only after summary.completed && summary.failedRows.length === 0 and staleTokenVersions count reaches zero.'
			],
			codeExample: `import { rewriteEncryptedFilters, EDataFilterOperator } from '@katlux/providers'

// During rolling re-tokenization, keep k2025 as 'search-only' and k2026 as 'active':
const rewrittenFilters = await rewriteEncryptedFilters(
  [{ operator: EDataFilterOperator.Equal, field: { email: 'alice@example.com' }, active: true }],
  {
    blindIndexFields: {
      email: { column: 'email_bidx', keyring: blindIndexKeyring }
    }
  }
)

// Client-side DataProvider key/index refresh:
await clientProvider.setEncryption({
  enabled: true,
  keys: dataKeyring,
  activeKid: 'k2026',
  hmacKey: hmac2026,
  fields: ['email', 'ssn'],
  blindIndexFields: ['email'],
  searchIndex: true
})`
		},
		{
			step: 5,
			id: 'indexeddb-and-cache-migration',
			title: '5. Migrate Encrypted IndexedDB, Caches & Offline RequestQueue',
			summary:
				'Coordinate client-side browser stores (KatluxIndexedDB, CIndexedDBCache, RequestQueue, CIndexedDBKeyPinningStore) so cached API responses, offline queued mutations, and pinned peer keys transition cleanly.',
			apis: [
				'RequestQueue.init()',
				'RequestQueue.flushAll(options)',
				'RequestProvider.setEncryption(options)',
				'CIndexedDBCache.getInstance().removeByPrefix(prefix)',
				'KatluxIndexedDB.clearStore("cache" | "queue" | "dead_letter")',
				'CKeyManager.signKeyResetAttestation(attestation, authorityPriv, authorityPub)',
				'CKeyManager.verifyAndPinKey(entityId, publicKey, options)'
			],
			checks: [
				'Flush pending encrypted offline mutations (await RequestQueue.flushAll()) BEFORE retiring historical keys from RequestProvider cipher resolvers.',
				'Call RequestQueue.init() on startup to automatically scrub any legacy persisted queue/dead-letter entries that stored plaintext key material.',
				'For cached GET responses in CIndexedDBCache / CLocalStorageCache / CBrowserSessionCache, keep legacy keys in keys: { oldKid, newKid } or evict stale entries via removeByPrefix() / KatluxIndexedDB.clearStore("cache"); RequestProvider also auto-evicts unreadable cache entries and re-fetches.',
				'For peer asymmetric keys stored in CIndexedDBKeyPinningStore, rotate using CKeyManager.signKeyResetAttestation() + verifyAndPinKey() instead of wiping the pinning store.'
			],
			codeExample: `import {
  RequestQueue,
  RequestProvider,
  CIndexedDBCache,
  KatluxIndexedDB,
  ECacheStrategy
} from '@katlux/providers'

// 1. Initialize RequestQueue (scrubs legacy plaintext key configs) and flush pending items with keyring active
await RequestQueue.init()
const api = new RequestProvider(ECacheStrategy.IndexedDB, 300_000)
api.setEncryption({
  enabled: true,
  keys: dataKeyring,
  activeKid: 'k2026',
  bindRequestContextAad: true
})
await RequestQueue.flushAll()

// 2. Evict encrypted IndexedDB cache entries when changing AAD binding or retiring legacy keys
await CIndexedDBCache.getInstance().removeByPrefix('')
// Or clear the shared cache store directly:
await KatluxIndexedDB.clearStore('cache')`
		}
	],
	changelogConvention: [
		'Releases that alter the encrypted envelope shape, KDF defaults, AAD binding scheme, streaming header, or blind-index token format MUST flag the entry with `[Encryption Format]` in CHANGELOG.md and include a migration recipe step.',
		'Always record envelope metadata (`alg`, `kid`, `kdf`, `iter`, `salt`, `aad`, `aadScheme`) and blind-index scheme metadata (`*_bidx_version`, `*_bidx_scheme`, `computeBlindIndexSchemeId`) alongside stored records so future migrations remain deterministic.'
	],
	references: [
		'/providers/encryption/migration',
		'/providers/classes/CKeyManager',
		'/providers/encryption/blind-index-search',
		'/providers/encryption/key-pinning',
		'/providers/request/request-queue'
	]
}

export function buildMigrationsManifest(rootDir, dataDir) {
	const changelogPath = resolve(rootDir, 'CHANGELOG.md')
	const changelog = existsSync(changelogPath) ? readFileSync(changelogPath, 'utf-8') : ''
	assertChangelogSynced(changelog)

	const versions = CODE_VERSIONS.map(v => {
		const releaseDate = extractReleaseDate(changelog, v.version)
		return {
			...v,
			...(releaseDate ? { releaseDate } : {}),
			entries: v.entries.map(e => ({
				...e,
				version: v.version,
				fromVersion: v.upgradePath.split('→')[0].trim(),
				toVersion: v.upgradePath.split('→')[1]?.trim() || v.version
			}))
		}
	})

	const manifest = {
		generatedFrom: 'CHANGELOG.md',
		code: {
			title: 'Katlux Code Migration Guide & Deprecation Registry',
			summary:
				'Versioned upgrade paths across Katlux releases (v0.1.x → v0.2.x → v0.3.x → unreleased) covering components, props, events, slots, types, APIs, config, and CSS design tokens synced with CHANGELOG.md.',
			versions,
			validatorRules: VALIDATOR_RULES
		},
		encryption: ENCRYPTION_MIGRATION
	}

	writeFileSync(join(dataDir, 'migrations.manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8')

	const entryCount = versions.reduce((sum, v) => sum + v.entries.length, 0)
	console.log(
		`  ✔ migrations.manifest.json: ${entryCount} code migration entries across ${versions.length} releases + ${ENCRYPTION_MIGRATION.steps.length} encryption migration steps`
	)
}
