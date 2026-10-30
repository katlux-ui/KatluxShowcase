#!/usr/bin/env node
/**
 * buildManifests.mjs
 * Generates JSON manifests for @katlux/mcp by scanning:
 *   - Component skill reference (.agents/skills/katlux-components/SKILL.md)
 *   - Provider skill reference (.agents/skills/katlux-providers/SKILL.md)
 *   - SCSS design tokens (packages/katlux-preset-modern/src/runtime/assets/scss/css-variables.scss)
 *   - SVG icons (packages/katlux-toolkit/src/runtime/presets/default/assets/svg/*.svg)
 */

import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { resolve, join, basename, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PACKAGE_DIR = resolve(__dirname, '..')
const ROOT_DIR = resolve(PACKAGE_DIR, '../..')
const DATA_DIR = resolve(PACKAGE_DIR, 'src/data')

if (!existsSync(DATA_DIR)) {
	mkdirSync(DATA_DIR, { recursive: true })
}

console.log('[buildManifests] Generating Katlux MCP manifests...')

// ── 1. ICONS MANIFEST ────────────────────────────────────────────────────────
const svgDir = resolve(ROOT_DIR, 'packages/katlux-toolkit/src/runtime/presets/default/assets/svg')
const iconFiles = existsSync(svgDir)
	? readdirSync(svgDir).filter(f => f.endsWith('.svg')).map(f => basename(f, '.svg')).sort()
	: []

writeFileSync(
	join(DATA_DIR, 'icons.manifest.json'),
	JSON.stringify(iconFiles, null, 2),
	'utf-8'
)
console.log(`  ✔ icons.manifest.json: ${iconFiles.length} SVG icons cataloged`)

// ── 2. TOKENS MANIFEST ───────────────────────────────────────────────────────
const scssPath = resolve(ROOT_DIR, 'packages/katlux-preset-modern/src/runtime/assets/scss/css-variables.scss')
const scssContent = existsSync(scssPath) ? readFileSync(scssPath, 'utf-8') : ''

const tokenCategories = {
	color: { category: 'color', description: 'Primary, state, and neutral color scales', tokens: [] },
	surface: { category: 'surface', description: 'Backgrounds, surfaces, and card layers', tokens: [] },
	border: { category: 'border', description: 'Border colors and radii', tokens: [] },
	typography: { category: 'typography', description: 'Font families, weights, and text colors', tokens: [] },
	button: { category: 'button', description: 'Button backgrounds, borders, and states', tokens: [] },
	input: { category: 'input', description: 'Input surfaces, borders, and focus rings', tokens: [] },
	table: { category: 'table', description: 'Datatable headers, rows, alternating stripes, and selections', tokens: [] },
	other: { category: 'other', description: 'General layout and miscellaneous variables', tokens: [] }
}

const cssVarRegex = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g
let match
while ((match = cssVarRegex.exec(scssContent)) !== null) {
	const name = match[1].trim()
	const value = match[2].trim()

	let category = 'other'
	if (name.includes('primary') || name.includes('color') || name.includes('success') || name.includes('danger') || name.includes('warning') || name.includes('info')) {
		category = 'color'
	} else if (name.includes('surface') || name.includes('bg') || name.includes('background')) {
		category = 'surface'
	} else if (name.includes('border') || name.includes('radius')) {
		category = 'border'
	} else if (name.includes('font') || name.includes('text') || name.includes('line-height')) {
		category = 'typography'
	} else if (name.includes('button')) {
		category = 'button'
	} else if (name.includes('input') || name.includes('checkbox') || name.includes('radio')) {
		category = 'input'
	} else if (name.includes('table')) {
		category = 'table'
	}

	tokenCategories[category].tokens.push({ name, value })
}

writeFileSync(
	join(DATA_DIR, 'tokens.manifest.json'),
	JSON.stringify(Object.values(tokenCategories), null, 2),
	'utf-8'
)
const totalTokens = Object.values(tokenCategories).reduce((acc, c) => acc + c.tokens.length, 0)
console.log(`  ✔ tokens.manifest.json: ${totalTokens} design tokens across ${Object.keys(tokenCategories).length} categories`)

// ── 3. COMPONENTS MANIFEST ───────────────────────────────────────────────────
const compDir = resolve(ROOT_DIR, '.agents/skills/katlux-components/components')
const compSkillPath = resolve(ROOT_DIR, '.agents/skills/katlux-components/SKILL.md')

let compSkillContent = ''
if (existsSync(compDir)) {
	const files = readdirSync(compDir).filter(f => f.endsWith('.md'))
	compSkillContent = files.map(f => readFileSync(join(compDir, f), 'utf-8')).join('\n\n')
} else if (existsSync(compSkillPath)) {
	compSkillContent = readFileSync(compSkillPath, 'utf-8')
}

// Parse markdown sections: ### `K...`
const components = {}
const compSections = compSkillContent.split(/\n(?=### `K)/)

for (const section of compSections) {
	// Skip sub-guides like "### `KTree` Item Customization" or "### `KDatatable` Cell Customization"
	const firstLine = section.split('\n')[0]
	if (firstLine.includes('Customization') || firstLine.includes('Guidance')) continue

	const titleMatch = firstLine.match(/^###\s*`(K[a-zA-Z0-9]+)(?:`\s*\/\s*`?(K[a-zA-Z0-9]+))?`?/)
	if (!titleMatch) continue

	const primaryName = titleMatch[1]
	const secondaryName = titleMatch[2]

	// Determine category based on section heading above
	let category = 'form'
	if (['KLayout', 'KGrid', 'KPanel', 'KAccordion', 'KMultiTabs'].includes(primaryName)) category = 'layout'
	else if (['KDatatable', 'KPagination', 'KDataIterator', 'KGantt', 'KCalendar'].includes(primaryName)) category = 'data'
	else if (['KTreeView', 'KTree', 'KTreePicker'].includes(primaryName)) category = 'data'
	else if (['KTabs', 'KDropdown', 'KContextMenu'].includes(primaryName)) category = 'navigation'
	else if (['KModal', 'KLoader', 'KTooltip', 'KAlert', 'KToast'].includes(primaryName)) category = 'feedback'
	else if (['KLineChart', 'KAreaChart', 'KBarChart', 'KPieChart', 'KScatterChart', 'KHeatMap'].includes(primaryName)) category = 'charts'
	else if (['KProductList', 'KBulkActions'].includes(primaryName)) category = 'ecommerce'

	// Extract Purpose / Description
	const purposeMatch = section.match(/\*\*Purpose\*\*:\s*([^\n]+)/)
	const description = purposeMatch ? purposeMatch[1].trim() : `${primaryName} component`

	// Extract Props from markdown tables (- **Props**: or ### Props)
	const props = []
	const propsTableMatch = section.match(/(?:-\s*\*\*Props\*\*|Props)[^\n]*\n\|([^\n]+)\|\n\|[-|\s]+\|\n([\s\S]*?)(?=\n\s*-\s*\*\*|\n\s*###|\n\s*```|$)/i)
	if (propsTableMatch) {
		const rows = propsTableMatch[2].split('\n')
		for (const row of rows) {
			const cols = row.split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|')).filter(Boolean)
			if (cols.length >= 3) {
				props.push({
					name: cols[0].replace(/[`*]/g, ''),
					type: cols[1].replace(/[`*]/g, ''),
					default: cols[2]?.replace(/[`*]/g, ''),
					description: cols[cols.length - 1]?.replace(/[`*]/g, '')
				})
			}
		}
	}

	// Extract Slots (- **Slots**: or ### Slots)
	const slots = []
	const slotsTableMatch = section.match(/(?:-\s*\*\*Slots\*\*|Slots)[^\n]*\n\|([^\n]+)\|\n\|[-|\s]+\|\n([\s\S]*?)(?=\n\s*-\s*\*\*|\n\s*###|\n\s*```|$)/i)
	if (slotsTableMatch) {
		const rows = slotsTableMatch[2].split('\n')
		for (const row of rows) {
			const cols = row.split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|')).filter(Boolean)
			if (cols.length >= 2) {
				slots.push({
					name: cols[0].replace(/[`*]/g, ''),
					description: cols[cols.length - 1]?.replace(/[`*]/g, '')
				})
			}
		}
	}

	// Extract Events (- **Events**: or ### Events)
	const events = []
	const eventsTableMatch = section.match(/(?:-\s*\*\*Events\*\*|Events)[^\n]*\n\|([^\n]+)\|\n\|[-|\s]+\|\n([\s\S]*?)(?=\n\s*-\s*\*\*|\n\s*###|\n\s*```|$)/i)
	if (eventsTableMatch) {
		const rows = eventsTableMatch[2].split('\n')
		for (const row of rows) {
			const cols = row.split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|')).filter(Boolean)
			if (cols.length >= 2) {
				events.push({
					name: cols[0].replace(/[`*@]/g, ''),
					description: cols[cols.length - 1]?.replace(/[`*]/g, '')
				})
			}
		}
	}

	// Extract Code Example
	const codeExampleMatch = section.match(/```pug\n([\s\S]*?)```/)
	const example = codeExampleMatch ? codeExampleMatch[1].trim() : `${primaryName}`

	const compDef = {
		name: primaryName,
		description,
		category,
		props,
		slots,
		events,
		example
	}

	components[primaryName] = compDef

	if (secondaryName) {
		components[secondaryName] = {
			...compDef,
			name: secondaryName,
			description: `Subcomponent of ${primaryName}`
		}
	}
}

writeFileSync(
	join(DATA_DIR, 'components.manifest.json'),
	JSON.stringify(components, null, 2),
	'utf-8'
)
console.log(`  ✔ components.manifest.json: ${Object.keys(components).length} components parsed`)

// ── 4. PROVIDERS MANIFEST ────────────────────────────────────────────────────
const providers = {
	ADataProvider: {
		name: 'ADataProvider',
		description: 'Abstract base data provider class in @katlux/providers. Manages pagination, filtering AST, sorting, batching lifecycle, observer pattern subscriptions, and SSR context.',
		type: 'base',
		constructorOptions: [
			{ name: 'pageSize', type: 'number', description: 'Items per page (default: 10). Set <= 0 for unpaged mode. It shows how many rows will be rendered in page' },
			{ name: 'currentPage', type: 'number', description: 'Starting page number (default: 1)' },
			{ name: 'filter', type: 'IDataFilter', description: 'Initial filter AST' },
			{ name: 'sortList', type: 'IDataSort[]', description: 'Initial sort configuration' },
			{ name: 'SSR', type: 'boolean', description: 'Server-side rendering flag (default: false)' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Persistence engine' },
			{ name: 'cacheLifetime', type: 'number', description: 'Cache expiration in ms' },
			{ name: 'context', type: 'Record<string, unknown>', description: 'Framework-agnostic SSR context' },
			{ name: 'refreshOnMutation', type: 'boolean', description: 'Reload data after mutations (default: true)' }
		],
		methods: [
			{ name: 'subscribe', signature: '(listener: TDataProviderListener) => TUnsubscribe', description: 'Subscribes to provider state changes' },
			{ name: 'setCurrentPage', signature: '(page: number) => Promise<void>', description: 'Changes current page' },
			{ name: 'setPageSize', signature: '(pageSize: number) => Promise<void>', description: 'Updates page size' },
			{ name: 'setFilter', signature: '(filter: IDataFilter) => Promise<void>', description: 'Applies filter criteria' },
			{ name: 'setSortList', signature: '(sortList: IDataSort[]) => Promise<void>', description: 'Applies sorting order' },
			{ name: 'refresh', signature: '(hardRefresh?: boolean) => Promise<void>', description: 'Refreshes provider data' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple mutations to trigger a single notification' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `// Abstract base class extended by CFlatClientDataProvider, CAPIFlatServerDataProvider, etc.`
	},
	CFlatClientDataProvider: {
		name: 'CFlatClientDataProvider',
		description: 'In-memory client-side data provider for flat tabular datasets. Supports client-side sorting, filtering, pagination, field encryption on ingest, chunked loading, and sequential batch ingestion.',
		type: 'client',
		constructorOptions: [
			{ name: 'pageSize', type: 'number', description: 'Items per page (default: 10). Set <= 0 for unpaged mode.' },
			{ name: 'batchSize', type: 'number | false', description: 'Batch ingestion size (default: false). When set, yields to event loop between chunks.' },
			{ name: 'batchLoad', type: "'initially' | 'onDemand'", description: "Batch loading strategy (default: 'initially')" },
			{ name: 'onBatchLoaded', type: '(event: IBatchLoadedEvent) => void', description: 'Telemetry callback fired when each sequential batch is ingested' },
			{ name: 'encryption', type: 'IProviderEncryptionOptions', description: 'AES-GCM / Web Crypto client-side encryption options' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Client persistence (Memory, LocalStorage, IndexedDB)' },
			{ name: 'cacheLifetime', type: 'number', description: 'Expiration in ms' }
		],
		methods: [
			{ name: 'setData', signature: '(data: TDataRow[]) => Promise<void>', description: 'Ingests array of data rows with automatic eager encryption and progressive batching if batchSize is configured' },
			{ name: 'setDataChunked', signature: '(rows: TDataRow[], options?: { chunkSize?: number }) => Promise<void>', description: 'Ingests large datasets yielding to the event loop every chunk' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple state updates or mutations so notify() fires once upon completion' },
			{ name: 'setFilter', signature: '(filter: IDataFilter) => Promise<void>', description: 'Applies query filter condition' },
			{ name: 'setSortList', signature: '(sortList: IDataSort[]) => Promise<void>', description: 'Sets sort criteria' },
			{ name: 'setCurrentPage', signature: '(page: number) => Promise<void>', description: 'Changes current page' },
			{ name: 'setEncryption', signature: '(options: IProviderEncryptionOptions) => Promise<void>', description: 'Updates encryption keys or settings dynamically' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CFlatClientDataProvider({
  pageSize: 20,
  batchSize: 50,
  cacheStrategy: ECacheStrategy.LocalStorage,
  cacheLifetime: 3600000
})
await provider.setData(items)`
	},
	CAPIFlatClientDataProvider: {
		name: 'CAPIFlatClientDataProvider',
		description: 'Client-side data provider that fetches records once or via sequential background batching from an API endpoint, then manages sorting, filtering, and pagination locally.',
		type: 'client',
		constructorOptions: [
			{ name: 'apiUrl', type: 'string', description: 'Remote REST endpoint URL' },
			{ name: 'pageSize', type: 'number', description: 'Visible items per page (default: 10). Set <= 0 for unpaged mode.' },
			{ name: 'batchSize', type: 'number | false', description: 'When number, renders Batch 1 immediately and streams remaining batches sequentially in the background' },
			{ name: 'batchLoad', type: "'initially' | 'onDemand'", description: "Batch loading strategy ('initially' streams immediately, 'onDemand' defers until accessed)" },
			{ name: 'onBatchLoaded', type: '(event: IBatchLoadedEvent) => void', description: 'Callback triggered whenever a sequential background batch arrives' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Cache engine (Memory, LocalStorage, IndexedDB)' },
			{ name: 'cacheLifetime', type: 'number', description: 'Cache expiration in ms' }
		],
		methods: [
			{ name: 'setAPIUrl', signature: '(url: string) => Promise<void>', description: 'Sets API endpoint and initiates fetch or batch streaming' },
			{ name: 'refresh', signature: '(hardRefresh?: boolean) => Promise<void>', description: 'Refetches data or restarts batch ingestion from source' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple state updates or mutations so notify() fires once upon completion' },
			{ name: 'setFilter', signature: '(filter: IDataFilter, immediate?: boolean) => void', description: 'Applies client-side filter AST (debounced by default, immediate optional)' },
			{ name: 'setSortList', signature: '(sortList: IDataSort[], immediate?: boolean) => void', description: 'Applies client-side sorting (debounced by default, immediate optional)' },
			{ name: 'setCurrentPage', signature: '(page: number) => void', description: 'Navigates to page in O(1) time via pre-computed reference map' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CAPIFlatClientDataProvider({
  pageSize: 10,
  batchSize: 50,
  onBatchLoaded: (e) => console.log(\`Loaded \${e.totalLoaded}/\${e.rowCount}\`)
})
provider.setAPIUrl('/api/users')`
	},
	CAPIFlatServerDataProvider: {
		name: 'CAPIFlatServerDataProvider',
		description: 'Remote HTTP REST API server-side data provider. Offloads filtering, sorting, and pagination to the backend endpoint.',
		type: 'server',
		constructorOptions: [
			{ name: 'url', type: 'string', description: 'API endpoint URL (e.g. /api/users)' },
			{ name: 'pageSize', type: 'number', description: 'Page size requested from server (default: 15). Set <= 0 for unpaged mode.' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Cache strategy (ServerSession, BrowserSession, Memory)' },
			{ name: 'cacheLifetime', type: 'number', description: 'Cache TTL in ms' }
		],
		methods: [
			{ name: 'loadPageData', signature: '() => Promise<void>', description: 'Fetches current page from backend' },
			{ name: 'setFilter', signature: '(filter: IDataFilter) => Promise<void>', description: 'Transmits serialized filter payload to server' },
			{ name: 'setSortList', signature: '(sortList: IDataSort[]) => Promise<void>', description: 'Transmits sort array to server' },
			{ name: 'refresh', signature: '() => Promise<void>', description: 'Refetches current view from server' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple state updates or mutations so notify() fires once upon completion' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CAPIFlatServerDataProvider({
  url: '/api/customers',
  pageSize: 15,
  cacheStrategy: ECacheStrategy.ServerSession,
  cacheLifetime: 300000
})`
	},
	CTreeClientDataProvider: {
		name: 'CTreeClientDataProvider',
		description: 'Client-side hierarchical tree provider supporting parent-child node relationships, recursive expansion, node selection, and sequential batching.',
		type: 'client',
		constructorOptions: [
			{ name: 'idKey', type: 'string', description: 'Key identifying node ID (default: id)' },
			{ name: 'parentIdKey', type: 'string', description: 'Key identifying parent node (default: parentId)' },
			{ name: 'batchSize', type: 'number | false', description: 'Progressive chunked ingestion size' },
			{ name: 'batchLoad', type: "'initially' | 'onDemand'", description: "Batch loading strategy (default: 'initially')" },
			{ name: 'onBatchLoaded', type: '(event: IBatchLoadedEvent) => void', description: 'Telemetry callback fired when each sequential batch is ingested' }
		],
		methods: [
			{ name: 'setData', signature: '(data: TDataRow[]) => Promise<void>', description: 'Loads flat array and builds tree node hierarchy, batching progressively if batchSize is set' },
			{ name: 'toggleNode', signature: '(nodeId: any) => void', description: 'Expands or collapses node' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple state updates or mutations so notify() fires once upon completion' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CTreeClientDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId',
  batchSize: 50
})
await provider.setData(nodes)`
	},
	CAPITreeClientDataProvider: {
		name: 'CAPITreeClientDataProvider',
		description: 'Client-side hierarchical tree provider that fetches records from an API and builds tree hierarchy locally with progressive sequential batch streaming.',
		type: 'client',
		constructorOptions: [
			{ name: 'idKey', type: 'string', description: 'Key identifying node ID (default: id)' },
			{ name: 'parentIdKey', type: 'string', description: 'Key identifying parent node (default: parentId)' },
			{ name: 'batchSize', type: 'number | false', description: 'Progressive batch ingestion size (queries ?pageNumber=1&pageSize=batchSize initially, then streams remaining)' },
			{ name: 'batchLoad', type: "'initially' | 'onDemand'", description: "Batch loading strategy (default: 'initially')" },
			{ name: 'onBatchLoaded', type: '(event: IBatchLoadedEvent) => void', description: 'Telemetry callback fired when each sequential batch is ingested' }
		],
		methods: [
			{ name: 'setAPIUrl', signature: '(url: string) => Promise<void>', description: 'Sets API endpoint and initiates hierarchical batch streaming' },
			{ name: 'refresh', signature: '(hardRefresh?: boolean) => Promise<void>', description: 'Restarts tree data fetching or batch streaming' },
			{ name: 'toggleNode', signature: '(nodeId: any) => void', description: 'Expands or collapses node' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple state updates or mutations so notify() fires once upon completion' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CAPITreeClientDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId',
  batchSize: 50
})
provider.setAPIUrl('/api/tree-nodes')`
	},
	RequestProvider: {
		name: 'RequestProvider',
		description: 'Composable HTTP client with in-flight request deduplication, multi-tier caching, SSR hydration bridging, and offline mutation queue.',
		type: 'client',
		constructorOptions: [
			{ name: 'baseURL', type: 'string', description: 'Base endpoint URL' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Default cache engine' }
		],
		methods: [
			{ name: 'get', signature: '<T>(url: string, options?: IRequestOptions) => Promise<T>', description: 'Deduplicated GET request' },
			{ name: 'post', signature: '<T>(url: string, body: any, options?: IRequestOptions) => Promise<T>', description: 'POST mutation' },
			{ name: 'mutateOffline', signature: '<T>(url: string, body: any, options?: IRequestOptions) => Promise<T>', description: 'Queues mutation when offline' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const request = new RequestProvider({
  cacheStrategy: ECacheStrategy.Memory,
  cacheLifetime: 60000
})
const data = await request.get('/api/stats')`
	},
	EncryptionProvider: {
		name: 'EncryptionProvider',
		description: 'Zero-dependency native cryptographic provider suite. Factory and unified entry for AES-GCM, RSA-OAEP, ECDH, and Node sync ciphers.',
		type: 'client',
		constructorOptions: [
			{ name: 'algorithm', type: "'AES-GCM' | 'AES-CBC' | 'RSA-OAEP' | 'ECDH'", description: 'Cryptographic algorithm suite (default: AES-GCM)' },
			{ name: 'key', type: 'TKeyProvider', description: 'Passphrase, raw key buffer, or CryptoKey' },
			{ name: 'kid', type: 'string', description: 'Key version identifier (e.g. tenant-key-2026)' },
			{ name: 'fields', type: 'string[]', description: 'Field-level encryption target field list' },
			{ name: 'searchIndex', type: 'boolean', description: 'Enables deterministic HMAC blind indexing and trigram search sets' },
			{ name: 'decryptedCache', type: 'boolean', description: 'Enables in-memory decrypted row cache for local filtering without blind index' }
		],
		methods: [
			{ name: 'encrypt', signature: '(data: any, options?: IEncryptionContext) => Promise<IEncryptedPayload>', description: 'Encrypts payload or fields into authenticated envelope' },
			{ name: 'decrypt', signature: '(payload: any, options?: IEncryptionContext) => Promise<any>', description: 'Decrypts envelope back into original object' },
			{ name: 'clearKeys', signature: '() => void', description: 'Wipes cached keys and zeroes memory buffers upon session termination' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `import { createEncryptionProvider } from '@katlux/providers'

const cipher = createEncryptionProvider({
  algorithm: 'AES-GCM',
  key: 'my-32-byte-secret-key-string!!',
  kid: 'v1'
})
const envelope = await cipher.encrypt({ ssn: '000-11-2222' })`
	},
	CWebCryptoEncryptionProvider: {
		name: 'CWebCryptoEncryptionProvider',
		description: 'Native Web Crypto API AES-GCM-256 authenticated encryption engine. Built-in PBKDF2/HKDF key derivation, AAD field/record binding, and DEK caching.',
		type: 'client',
		constructorOptions: [
			{ name: 'key', type: 'TKeyProvider', description: 'Key string, Buffer, or CryptoKey' },
			{ name: 'kid', type: 'string', description: 'Key version identifier' },
			{ name: 'kdf', type: "'pbkdf2' | 'hkdf' | 'none'", description: 'Key derivation mode' }
		],
		methods: [
			{ name: 'encrypt', signature: '(data: any) => Promise<IEncryptedPayload>', description: 'AES-GCM 256-bit encryption' },
			{ name: 'decrypt', signature: '(payload: any) => Promise<any>', description: 'AES-GCM decryption with memory zeroing' },
			{ name: 'clearKeys', signature: '() => void', description: 'Clears cached keys and zeroes buffers' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const cipher = new CWebCryptoEncryptionProvider({ key: 'secret', kid: 'v1' })
const envelope = await cipher.encrypt({ sensitive: 'data' })`
	},
	CECDHEncryptionProvider: {
		name: 'CECDHEncryptionProvider',
		description: 'Forward-secure Elliptic Curve Diffie-Hellman (P-256/384/521) + HKDF + AES-GCM hybrid cipher. Ideal for tenant Account Symmetric Key wrapping.',
		type: 'client',
		constructorOptions: [
			{ name: 'curve', type: "'P-256' | 'P-384' | 'P-521'", description: 'Curve identifier' },
			{ name: 'recipientPublicKey', type: 'CryptoKey', description: 'Recipient public key for encryption' },
			{ name: 'privateKey', type: 'CryptoKey', description: 'Recipient private key for decryption' }
		],
		methods: [
			{ name: 'encrypt', signature: '(data: any) => Promise<IEncryptedPayload>', description: 'Encrypts payload with ephemeral ECDH keypair' },
			{ name: 'decrypt', signature: '(payload: any) => Promise<any>', description: 'Decrypts payload using private key and envelope epk' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const cipher = new CECDHEncryptionProvider({ recipientPublicKey })
const envelope = await cipher.encrypt({ sharedTenantKey })`
	},
	CNodeCryptoEncryptionProvider: {
		name: 'CNodeCryptoEncryptionProvider',
		description: 'Server-side synchronous AES-GCM via node:crypto (encryptSync/decryptSync). Strict 16-byte tag enforcement.',
		type: 'server',
		constructorOptions: [
			{ name: 'key', type: 'string | Buffer', description: '32-byte key or passphrase' },
			{ name: 'kid', type: 'string', description: 'Key version identifier' }
		],
		methods: [
			{ name: 'encryptSync', signature: '(data: any) => IEncryptedPayload', description: 'Synchronous AES-GCM encryption' },
			{ name: 'decryptSync', signature: '(payload: any) => any', description: 'Synchronous AES-GCM decryption' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const nodeCipher = new CNodeCryptoEncryptionProvider({ key: process.env.KEY })
const envelope = nodeCipher.encryptSync(payload)`
	},
	CKeyManager: {
		name: 'CKeyManager',
		description: 'Key management, non-extractable CryptoKey generation (extractable: false), tenant key wrapping, and PEM SPKI/PKCS#8 import/export.',
		type: 'client',
		constructorOptions: [],
		methods: [
			{ name: 'generateAccountDataKey', signature: '() => Promise<CryptoKey>', description: 'Generates 256-bit AES-GCM tenant key' },
			{ name: 'wrapAccountKeyForUser', signature: '(key: CryptoKey, pub: CryptoKey) => Promise<IEncryptedPayload>', description: 'Wraps tenant key with user public key' },
			{ name: 'unwrapAccountKeyForUser', signature: '(env: IEncryptedPayload, priv: CryptoKey) => Promise<CryptoKey>', description: 'Unwraps tenant key into non-extractable CryptoKey' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const tenantKey = await CKeyManager.generateAccountDataKey()
const wrapped = await CKeyManager.wrapAccountKeyForUser(tenantKey, userPublicKey)`
	}
}

writeFileSync(
	join(DATA_DIR, 'providers.manifest.json'),
	JSON.stringify(providers, null, 2),
	'utf-8'
)
console.log(`  ✔ providers.manifest.json: ${Object.keys(providers).length} provider classes cataloged`)

// ── 5. TYPES MANIFEST ────────────────────────────────────────────────────────
const typesPath = join(DATA_DIR, 'types.manifest.json')
if (existsSync(typesPath)) {
	const typesCount = Object.keys(JSON.parse(readFileSync(typesPath, 'utf-8'))).length
	console.log(`  ✔ types.manifest.json: ${typesCount} TypeScript types & interfaces cataloged`)
}

console.log('[buildManifests] All manifests generated successfully.')
