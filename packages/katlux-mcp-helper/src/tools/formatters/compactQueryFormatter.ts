import type {
	IBuiltinPresetSpec,
	ICodeMigrationVersionSection,
	IConfigSectionSpec,
	IEncryptionMigrationStep,
	IPresetContractEmit,
	IPresetContractProp,
	ITopicGuideSpec,
	ITypeDefinition
} from '@katlux/mcp-helper/types'
import typesData from '../../data/types.manifest.json' with { type: 'json' }

const COMPONENT_RULES_HEADER =
	'Rules: Zero-Import (no K*/C*/E*/use* value imports in Vue SFCs) | Bind :dataProvider (never :rows/:items) | Template: <template lang="pug"> + Tabs'
const PROVIDER_RULES_HEADER =
	'Rules: Zero-Import in Vue SFCs (TS import from @katlux/providers) | Bind via :dataProvider="provider" | Template: <template lang="pug"> + Tabs'
const MAX_LINKED_TYPES = 5
const MAX_LINKED_FIELDS = 8

function collapseTypeDefinition(def: ITypeDefinition): string {
	const raw = (def.definition || '').trim()
	if (!raw) return def.name

	if (def.kind === 'interface') {
		const braceStart = raw.indexOf('{')
		const braceEnd = raw.lastIndexOf('}')
		if (braceStart !== -1 && braceEnd > braceStart) {
			const innerLines = raw
				.slice(braceStart + 1, braceEnd)
				.split('\n')
				.map(l => l.trim().replace(/;$/, ''))
				.filter(Boolean)
			const shown = innerLines.slice(0, MAX_LINKED_FIELDS)
			const extra = innerLines.length - shown.length
			const suffix = extra > 0 ? `; ... (+${extra} more; query type:${def.name})` : ''
			return `{ ${shown.join('; ')}${suffix} }`
		}
	}

	if (def.kind === 'enum') {
		const braceStart = raw.indexOf('{')
		const braceEnd = raw.lastIndexOf('}')
		if (braceStart !== -1 && braceEnd > braceStart) {
			const entries = raw
				.slice(braceStart + 1, braceEnd)
				.split('\n')
				.map(l => l.trim().replace(/,$/, '').replace(/\s*=\s*/g, '='))
				.filter(Boolean)
			const shown = entries.slice(0, MAX_LINKED_FIELDS)
			const extra = entries.length - shown.length
			const suffix = extra > 0 ? `, ... (+${extra} more)` : ''
			return `enum { ${shown.join(', ')}${suffix} }`
		}
	}

	const collapsed = raw
		.replace(/^export\s+(?:type|interface|enum|class)\s+[A-Za-z0-9_<>,=\s]+?=\s*/, '')
		.replace(/\s+/g, ' ')
		.trim()
	return collapsed.length > 180 ? `${collapsed.slice(0, 177)}... (query type:${def.name})` : collapsed
}

function formatLinkedTypeLines(typeSources: unknown[]): string[] {
	const manifest = typesData as unknown as Record<string, ITypeDefinition>
	const orderedNames: string[] = []
	const seen = new Set<string>()
	let mentionsDataProvider = false

	for (const src of typeSources) {
		if (!src) continue
		const text = typeof src === 'string' ? src : String(src)
		if (/\bADataProvider\b/.test(text)) {
			mentionsDataProvider = true
		}
		const matches = text.match(/\b[A-Z][A-Za-z0-9_]+\b/g)
		if (!matches) continue
		for (const sym of matches) {
			if (!seen.has(sym) && manifest[sym]) {
				seen.add(sym)
				orderedNames.push(sym)
			}
		}
	}

	const lines: string[] = []
	if (mentionsDataProvider) {
		lines.push(
			'  ADataProvider (@katlux/providers): CFlatClientDataProvider | CAPIFlatServerDataProvider | CTreeClientDataProvider | CAPITreeServerDataProvider'
		)
	}

	const remainingSlots = Math.max(0, MAX_LINKED_TYPES - lines.length)
	for (const name of orderedNames.slice(0, remainingSlots)) {
		const def = manifest[name]
		lines.push(`  ${name} (${def.package}): ${collapseTypeDefinition(def)}`)
	}

	return lines
}

/**
 * Lossless compact text formatter for katlux_query responses.
 *
 * Formats structured query responses into compact, TypeScript-style declarations
 * (e.g. `propName: type = default — description`) eliminating repetitive JSON punctuation
 * and quotes while preserving 100% of types, defaults, and descriptions.
 */

interface IFormattedProp {
	name?: unknown
	required?: unknown
	type?: unknown
	default?: unknown
	description?: unknown
}

interface IFormattedSlot {
	name: string
	props?: unknown
	description?: unknown
}

interface IFormattedEvent {
	name: string
	payload?: unknown
	description?: unknown
}

interface IComponentSummaryItem {
	name?: unknown
	category?: unknown
	propsCount?: unknown
	slotsCount?: unknown
	eventsCount?: unknown
	description?: unknown
}

interface IComponentPayload {
	components?: unknown[]
	filter?: unknown
	component?: unknown
	name?: unknown
	category?: unknown
	description?: unknown
	props?: IFormattedProp[]
	slots?: IFormattedSlot[]
	events?: IFormattedEvent[]
	example?: string
	bestPractices?: unknown[]
}

interface IPropPayload {
	component?: unknown
	query?: unknown
	matchType?: unknown
	prop?: string
	type?: unknown
	default?: unknown
	description?: unknown
	partialMatches?: {
		props?: IFormattedProp[]
		events?: IFormattedEvent[]
		slots?: IFormattedSlot[]
	}
	definition?: {
		name?: string
		description?: unknown
		payload?: unknown
		props?: unknown
		type?: unknown
		default?: unknown
	}
}

interface IProviderSummaryItem {
	name?: unknown
	type?: unknown
	description?: unknown
}

interface IProviderPayload {
	count?: unknown
	providers?: IProviderSummaryItem[]
	name?: unknown
	type?: unknown
	description?: unknown
	constructorOptions?: Array<{ name?: unknown; type?: unknown; description?: unknown }>
	methods?: Array<{ name?: unknown; signature?: unknown; description?: unknown }>
	example?: string
	bestPractices?: unknown[]
}

interface IComposablePayload {
	name?: unknown
	kind?: unknown
	package?: unknown
	importPath?: unknown
	autoImported?: boolean
	signature?: unknown
	description?: unknown
	parameters?: Array<{ name?: unknown; type?: unknown; description?: unknown }>
	returns?: unknown
	example?: string
	count?: unknown
	items?: Array<{
		name?: unknown
		kind?: unknown
		package?: unknown
		autoImported?: boolean
		signature?: unknown
		description?: unknown
	}>
	query?: unknown
	matches?: Array<{
		name?: unknown
		kind?: unknown
		package?: unknown
		signature?: unknown
		description?: unknown
	}>
	hint?: unknown
}

interface ITypeSummaryItem {
	name?: unknown
	kind?: unknown
	package?: unknown
	description?: unknown
}

interface ITypePayload {
	name?: unknown
	kind?: unknown
	package?: unknown
	description?: unknown
	importStatement?: unknown
	definition?: string
	relatedTypes?: unknown[]
	count?: unknown
	results?: ITypeSummaryItem[]
	notFound?: unknown[]
	ambiguous?: Array<{ query?: unknown; matches?: ITypeSummaryItem[] }>
	query?: unknown
	matches?: ITypeSummaryItem[]
	hint?: unknown
}

interface ITokenCategoryPayload {
	category?: unknown
	description?: unknown
	tokens?: Array<{ name?: unknown; value?: unknown }>
	name?: unknown
	value?: unknown
}

interface IIconPayload {
	query?: unknown
	count?: unknown
	icons?: unknown[]
}

interface ICryptoPayload {
	title?: unknown
	topic?: unknown
	description?: unknown
	algorithm?: unknown
	availableProviders?: Array<{ name?: unknown; algorithm?: unknown; description?: unknown }>
	availableIntegrations?: Array<{ title?: unknown; key?: unknown; description?: unknown }>
	availableInstructions?: Array<{ title?: unknown; key?: unknown }>
	points?: unknown[]
	reference?: unknown
	examples?: unknown
}

export function formatCompactQuery(domain: string, data: unknown): string {
	if (data === null || data === undefined) {
		return `[${domain}] (no result)`
	}

	if (typeof data === 'string') {
		return data
	}

	if (typeof data !== 'object') {
		return `[${domain}] ${String(data)}`
	}

	try {
		switch (domain) {
			case 'component':
				return formatComponent(data)
			case 'prop':
				return formatProp(data as IPropPayload)
			case 'provider':
				return formatProvider(data as IProviderPayload)
			case 'composable':
			case 'helper':
				return formatComposable(domain, data as IComposablePayload)
			case 'type':
				return formatType(data as ITypePayload)
			case 'token':
				return formatToken(data)
			case 'icon':
				return formatIcon(data as IIconPayload)
			case 'crypto':
				return formatCrypto(data as ICryptoPayload)
			case 'preset':
				return formatPreset(data as Record<string, unknown>)
			case 'config':
			case 'init':
				return formatConfigOrInit(domain, data as Record<string, unknown>)
			case 'migration':
				return formatMigration(data as Record<string, unknown>)
			default:
				return JSON.stringify(data, null, 2)
		}
	} catch {
		return JSON.stringify(data, null, 2)
	}
}

function formatComponent(raw: unknown): string {
	if (Array.isArray(raw)) {
		const items = raw as IComponentSummaryItem[]
		const lines: string[] = [`[components] ${items.length} component(s)`]
		for (const item of items) {
			const cat = item.category ? ` (${item.category})` : ''
			const counts =
				typeof item.propsCount === 'number'
					? ` [${item.propsCount}p/${item.slotsCount ?? 0}s/${item.eventsCount ?? 0}e]`
					: ''
			const desc = item.description ? ` — ${item.description}` : ''
			lines.push(`  - ${item.name}${cat}${counts}${desc}`)
		}
		return lines.join('\n')
	}

	const data = raw as IComponentPayload
	if (Array.isArray(data.components)) {
		return formatComponent(data.components)
	}

	const lines: string[] = []

	if (data.filter) {
		lines.push(`[component] ${data.component} (filter: "${data.filter}")`)
	} else {
		const cat = data.category ? ` (${data.category})` : ''
		const desc = data.description ? ` — ${data.description}` : ''
		lines.push(`[component] ${data.name || data.component}${cat}${desc}`)
	}
	lines.push(COMPONENT_RULES_HEADER)

	if (Array.isArray(data.props) && data.props.length > 0) {
		lines.push('Props:')
		for (const p of data.props) {
			const req = p.required ? ' (required)' : ''
			const type = p.type ? `: ${p.type}` : ''
			const def = p.default !== undefined && p.default !== '' && p.default !== 'undefined' ? ` = ${p.default}` : ''
			const desc = p.description ? ` — ${p.description}` : ''
			lines.push(`  ${p.name}${req}${type}${def}${desc}`)
		}
	}

	if (Array.isArray(data.slots) && data.slots.length > 0) {
		lines.push('Slots:')
		for (const s of data.slots) {
			const slotPrefix = s.name.startsWith('#') ? '' : '#'
			const props = s.props ? ` (${s.props})` : ''
			const desc = s.description ? ` — ${s.description}` : ''
			lines.push(`  ${slotPrefix}${s.name}${props}${desc}`)
		}
	}

	if (Array.isArray(data.events) && data.events.length > 0) {
		lines.push('Events:')
		for (const e of data.events) {
			const eventPrefix = e.name.startsWith('@') ? '' : '@'
			const payload = e.payload ? ` (${e.payload})` : ''
			const desc = e.description ? ` — ${e.description}` : ''
			lines.push(`  ${eventPrefix}${e.name}${payload}${desc}`)
		}
	}

	if (!data.filter && data.example) {
		lines.push('Example:')
		lines.push(data.example)
	}

	if (!data.filter && Array.isArray(data.bestPractices) && data.bestPractices.length > 0) {
		lines.push('Best Practices:')
		for (const bp of data.bestPractices) {
			lines.push(`  - ${bp}`)
		}
	}

	const linkedTypes = formatLinkedTypeLines([
		...(Array.isArray(data.props) ? data.props.map(p => p.type) : []),
		...(Array.isArray(data.events) ? data.events.map(e => e.payload) : []),
		...(Array.isArray(data.slots) ? data.slots.map(s => s.props) : [])
	])
	if (linkedTypes.length > 0) {
		lines.push('Linked Types:')
		lines.push(...linkedTypes)
	}

	return lines.join('\n')
}

function formatProp(data: IPropPayload): string {
	if (data.partialMatches) {
		const lines: string[] = [`[prop matches] ${data.component} (query: "${data.query}")`]
		const { props, events, slots } = data.partialMatches
		if (Array.isArray(props) && props.length > 0) {
			lines.push('Props:')
			for (const p of props) {
				const def = p.default !== undefined && p.default !== '' && p.default !== 'undefined' ? ` = ${p.default}` : ''
				const desc = p.description ? ` — ${p.description}` : ''
				lines.push(`  ${p.name}: ${p.type}${def}${desc}`)
			}
		}
		if (Array.isArray(slots) && slots.length > 0) {
			lines.push('Slots:')
			for (const s of slots) {
				const propsStr = s.props ? ` (${s.props})` : ''
				const desc = s.description ? ` — ${s.description}` : ''
				lines.push(`  #${s.name}${propsStr}${desc}`)
			}
		}
		if (Array.isArray(events) && events.length > 0) {
			lines.push('Events:')
			for (const e of events) {
				const payload = e.payload ? ` (${e.payload})` : ''
				const desc = e.description ? ` — ${e.description}` : ''
				lines.push(`  @${e.name}${payload}${desc}`)
			}
		}
		return lines.join('\n')
	}

	const comp = data.component || ''
	const matchType = data.matchType || 'prop'
	const propName = data.prop || data.definition?.name || ''
	const desc = data.description || data.definition?.description ? ` — ${data.description || data.definition?.description}` : ''

	if (matchType === 'event') {
		const prefix = propName.startsWith('@') ? '' : '@'
		const payload = data.definition?.payload ? ` (${data.definition.payload})` : ''
		return `[event] ${comp}.${prefix}${propName}${payload}${desc}`
	}

	if (matchType === 'slot') {
		const prefix = propName.startsWith('#') ? '' : '#'
		const slotProps = data.definition?.props ? ` (${data.definition.props})` : ''
		return `[slot] ${comp}.${prefix}${propName}${slotProps}${desc}`
	}

	const typeStr = data.type || data.definition?.type ? `: ${data.type || data.definition?.type}` : ''
	const defVal = data.default ?? data.definition?.default
	const defStr = defVal !== undefined && defVal !== '' && defVal !== 'undefined' ? ` = ${defVal}` : ''
	return `[prop] ${comp}.${propName}${typeStr}${defStr}${desc}`
}

function formatProvider(data: IProviderPayload): string {
	if (Array.isArray(data.providers)) {
		const lines: string[] = [`[providers] ${data.count ?? data.providers.length} provider(s)`]
		for (const p of data.providers) {
			const pType = p.type ? ` (${p.type})` : ''
			const pDesc = p.description ? ` — ${p.description}` : ''
			lines.push(`  - ${p.name}${pType}${pDesc}`)
		}
		return lines.join('\n')
	}

	const lines: string[] = []
	const typeStr = data.type ? ` (${data.type})` : ''
	const desc = data.description ? ` — ${data.description}` : ''
	lines.push(`[provider] ${data.name}${typeStr}${desc}`)
	lines.push(PROVIDER_RULES_HEADER)

	if (Array.isArray(data.constructorOptions) && data.constructorOptions.length > 0) {
		lines.push('Constructor Options:')
		for (const opt of data.constructorOptions) {
			const optType = opt.type ? `: ${opt.type}` : ''
			const optDesc = opt.description ? ` — ${opt.description}` : ''
			lines.push(`  ${opt.name}${optType}${optDesc}`)
		}
	}

	if (Array.isArray(data.methods) && data.methods.length > 0) {
		lines.push('Methods:')
		for (const m of data.methods) {
			const sig = m.signature ? `: ${m.signature}` : ''
			const mDesc = m.description ? ` — ${m.description}` : ''
			lines.push(`  ${m.name}${sig}${mDesc}`)
		}
	}

	if (data.example) {
		lines.push('Example:')
		lines.push(data.example)
	}

	if (Array.isArray(data.bestPractices) && data.bestPractices.length > 0) {
		lines.push('Best Practices:')
		for (const bp of data.bestPractices) {
			lines.push(`  - ${bp}`)
		}
	}

	const linkedTypes = formatLinkedTypeLines([
		...(Array.isArray(data.constructorOptions) ? data.constructorOptions.map(o => o.type) : []),
		...(Array.isArray(data.methods) ? data.methods.map(m => m.signature) : [])
	])
	if (linkedTypes.length > 0) {
		lines.push('Linked Types:')
		lines.push(...linkedTypes)
	}

	return lines.join('\n')
}

function formatComposable(domain: 'composable' | 'helper', data: IComposablePayload): string {
	if (Array.isArray(data.items)) {
		const lines: string[] = [`[${domain}s] ${data.count ?? data.items.length} ${domain}(s)`]
		for (const item of data.items) {
			const auto = item.autoImported ? ', auto-imported' : ''
			const sig = item.signature ? `: ${item.signature}` : ''
			const desc = item.description ? ` — ${item.description}` : ''
			lines.push(`  - ${item.name} (${item.package}${auto})${sig}${desc}`)
		}
		return lines.join('\n')
	}

	if (Array.isArray(data.matches)) {
		const lines: string[] = [`[${domain} matches] "${data.query}" matched ${data.matches.length} items:`]
		for (const m of data.matches) {
			const desc = m.description ? ` — ${m.description}` : ''
			lines.push(`  - ${m.name} (${m.kind}, ${m.package})${desc}`)
		}
		if (data.hint) {
			lines.push(`Hint: ${data.hint}`)
		}
		return lines.join('\n')
	}

	const lines: string[] = []
	const kindLabel = data.kind || domain
	const importNote = data.autoImported ? 'auto-imported' : `import from '${data.importPath}'`
	const desc = data.description ? ` — ${data.description}` : ''
	lines.push(`[${kindLabel}] ${data.name} (${data.package}, ${importNote})${desc}`)

	if (data.importPath) {
		lines.push(
			data.autoImported
				? `Import: // Auto-imported by @katlux/toolkit (or import { ${data.name} } from '${data.importPath}')`
				: `Import: import { ${data.name} } from '${data.importPath}'`
		)
	}

	if (data.signature) {
		lines.push(`Signature: ${data.signature}`)
	}

	if (Array.isArray(data.parameters) && data.parameters.length > 0) {
		lines.push('Parameters:')
		for (const p of data.parameters) {
			const pType = p.type ? `: ${p.type}` : ''
			const pDesc = p.description ? ` — ${p.description}` : ''
			lines.push(`  ${p.name}${pType}${pDesc}`)
		}
	}

	if (data.returns) {
		lines.push(`Returns: ${data.returns}`)
	}

	if (data.example) {
		lines.push('Example:')
		lines.push(data.example)
	}

	return lines.join('\n')
}

function formatType(data: ITypePayload): string {
	const lines: string[] = []

	// Single type definition
	if (data.name && data.kind && data.definition) {
		const pkgStr = data.package ? `, ${data.package}` : ''
		const desc = data.description ? ` — ${data.description}` : ''
		lines.push(`[type] ${data.name} (${data.kind}${pkgStr})${desc}`)

		if (data.importStatement) {
			lines.push(`Import: ${data.importStatement}`)
		}

		lines.push('Definition:')
		lines.push(data.definition)

		if (Array.isArray(data.relatedTypes) && data.relatedTypes.length > 0) {
			lines.push(`Related: ${data.relatedTypes.join(', ')}`)
		}

		return lines.join('\n')
	}

	// Multiple types result
	if (Array.isArray(data.results)) {
		lines.push(`[types] ${data.count ?? data.results.length} types found`)
		for (const item of data.results) {
			const pkgStr = item.package ? `, ${item.package}` : ''
			const desc = item.description ? ` — ${item.description}` : ''
			lines.push(`  - ${item.name} (${item.kind}${pkgStr})${desc}`)
		}
		if (Array.isArray(data.notFound) && data.notFound.length > 0) {
			lines.push(`Not Found: ${data.notFound.join(', ')}`)
		}
		if (Array.isArray(data.ambiguous) && data.ambiguous.length > 0) {
			lines.push('Ambiguous:')
			for (const amb of data.ambiguous) {
				const matches = amb.matches?.map((m: ITypeSummaryItem) => m.name).join(', ')
				lines.push(`  - ${amb.query} -> [${matches}]`)
			}
		}
		return lines.join('\n')
	}

	// Ambiguous matches list
	if (Array.isArray(data.matches)) {
		lines.push(`[type matches] "${data.query}" matched ${data.matches.length} types:`)
		for (const m of data.matches) {
			const pkgStr = m.package ? `, ${m.package}` : ''
			lines.push(`  - ${m.name} (${m.kind}${pkgStr})`)
		}
		if (data.hint) {
			lines.push(`Hint: ${data.hint}`)
		}
		return lines.join('\n')
	}

	return JSON.stringify(data, null, 2)
}

function formatToken(data: unknown): string {
	// Array of categories
	if (Array.isArray(data)) {
		const categories = data as ITokenCategoryPayload[]
		const lines: string[] = [`[tokens] ${categories.length} categories`]
		for (const cat of categories) {
			const desc = cat.description ? ` — ${cat.description}` : ''
			lines.push(`Category ${cat.category} (${cat.tokens?.length || 0} tokens)${desc}`)
			if (Array.isArray(cat.tokens)) {
				for (const t of cat.tokens) {
					lines.push(`  ${t.name}: ${t.value}`)
				}
			}
			lines.push('')
		}
		return lines.join('\n').trimEnd()
	}

	const record = data as ITokenCategoryPayload

	// Single category
	if (record.category && Array.isArray(record.tokens)) {
		const desc = record.description ? ` — ${record.description}` : ''
		const lines: string[] = [`[tokens] ${record.category}${desc}`]
		for (const t of record.tokens) {
			lines.push(`  ${t.name}: ${t.value}`)
		}
		return lines.join('\n')
	}

	// Single token
	if (record.name && record.value) {
		return `[token] ${record.name}: ${record.value}`
	}

	return JSON.stringify(data, null, 2)
}

function formatIcon(data: IIconPayload): string {
	const query = data.query || 'all'
	const count = data.count ?? (Array.isArray(data.icons) ? data.icons.length : 0)
	const iconsList = Array.isArray(data.icons) ? data.icons.join(', ') : ''
	return `[icons] query: "${query}" (${count} icons)\n${iconsList}`
}

function formatCrypto(data: ICryptoPayload): string {
	const record = data as unknown as Record<string, unknown>
	if (record.migrationDomain === 'encryption' || Array.isArray(record.steps)) {
		return formatMigration(record)
	}

	const lines: string[] = []

	// Catalog overview
	if (data.title && (data.availableProviders || data.availableIntegrations)) {
		const desc = data.description ? ` — ${data.description}` : ''
		lines.push(`[crypto] ${data.title}${desc}`)

		if (Array.isArray(data.availableProviders) && data.availableProviders.length > 0) {
			lines.push('Providers:')
			for (const p of data.availableProviders) {
				const algo = p.algorithm ? ` (${p.algorithm})` : ''
				const pDesc = p.description ? ` — ${p.description}` : ''
				lines.push(`  ${p.name}${algo}${pDesc}`)
			}
		}

		if (Array.isArray(data.availableIntegrations) && data.availableIntegrations.length > 0) {
			lines.push('Integrations:')
			for (const i of data.availableIntegrations) {
				const iDesc = i.description ? ` — ${i.description}` : ''
				lines.push(`  ${i.title} (${i.key})${iDesc}`)
			}
		}

		if (Array.isArray(data.availableInstructions) && data.availableInstructions.length > 0) {
			lines.push('Instructions:')
			for (const ins of data.availableInstructions) {
				lines.push(`  ${ins.title} (${ins.key})`)
			}
		}

		return lines.join('\n')
	}

	// Topic details
	if (data.title || data.topic) {
		const title = data.title || data.topic
		const desc = data.description ? ` — ${data.description}` : ''
		lines.push(`[crypto] ${title}${desc}`)

		if (data.algorithm) {
			lines.push(`Algorithm: ${data.algorithm}`)
		}

		if (Array.isArray(data.points) && data.points.length > 0) {
			lines.push('Points:')
			for (const pt of data.points) {
				lines.push(`  - ${pt}`)
			}
		}

		if (data.reference) {
			lines.push('Reference:')
			if (typeof data.reference === 'string') {
				lines.push(data.reference)
			} else {
				lines.push(JSON.stringify(data.reference, null, 2))
			}
		}

		if (data.examples) {
			lines.push('Examples:')
			if (typeof data.examples === 'string') {
				lines.push(data.examples)
			} else if (Array.isArray(data.examples)) {
				for (const ex of data.examples) {
					lines.push(typeof ex === 'string' ? ex : JSON.stringify(ex, null, 2))
				}
			} else {
				lines.push(JSON.stringify(data.examples, null, 2))
			}
		}

		return lines.join('\n')
	}

	return JSON.stringify(data, null, 2)
}

function formatPreset(data: Record<string, unknown>): string {
	const topic = String(data.topic || '')
	const lines: string[] = []

	if (topic === 'overview') {
		lines.push(`[preset] ${data.title} — ${data.summary}`)
		const rules = data.architectureRules as string[] | undefined
		if (Array.isArray(rules) && rules.length > 0) {
			lines.push('Architecture Rules:')
			for (const r of rules) lines.push(`  - ${r}`)
		}
		const builtins = data.builtinPresets as Array<Partial<IBuiltinPresetSpec>> | undefined
		if (Array.isArray(builtins) && builtins.length > 0) {
			lines.push('Built-in Presets:')
			for (const b of builtins) {
				const install = b.installCommand ? ` (${b.installCommand})` : ' (built-in)'
				lines.push(`  - ${b.name} [${b.package}]${install} — ${b.description}`)
			}
		}
		const cascade = data.cascadeExample as { resolutionOrder?: string[]; 'app.config.ts'?: unknown } | undefined
		if (cascade) {
			if (Array.isArray(cascade.resolutionOrder)) {
				lines.push(`Cascade Order: ${cascade.resolutionOrder.join(' -> ')}`)
			}
			if (cascade['app.config.ts']) {
				lines.push(`app.config.ts:\n${JSON.stringify(cascade['app.config.ts'], null, 2)}`)
			}
		}
		const workflow = data.quickWorkflow as string[] | undefined
		if (Array.isArray(workflow) && workflow.length > 0) {
			lines.push('Workflow:')
			for (const step of workflow) lines.push(`  ${step}`)
		}
		if (typeof data.contractsCount === 'number') {
			lines.push(`Override Contracts: ${data.contractsCount} components (query preset:contracts or preset:<ComponentName>)`)
		}
		const topics = data.availableTopics as string[] | undefined
		if (Array.isArray(topics) && topics.length > 0) {
			lines.push(`Topics: ${topics.join(', ')}`)
		}
		return lines.join('\n')
	}

	if (topic === 'builtin') {
		const presets = data.presets as IBuiltinPresetSpec[] | undefined
		lines.push(`[preset] ${data.title}`)
		if (Array.isArray(presets)) {
			for (const p of presets) {
				const install = p.installCommand ? ` — ${p.installCommand}` : ' — built-in'
				lines.push(`  - ${p.name} (${p.package}, ${p.kind})${install}: ${p.description}`)
			}
		}
		return lines.join('\n')
	}

	if (topic === 'builtin-preset') {
		const install = data.installCommand ? ` | Install: ${data.installCommand}` : ' | built-in'
		lines.push(`[preset] ${data.name} (${data.package}, ${data.kind}${install}) — ${data.description}`)
		if (data.cascadeNote) lines.push(`Cascade: ${data.cascadeNote}`)
		if (data.exampleConfig) lines.push(`app.config.ts:\n${JSON.stringify(data.exampleConfig, null, 2)}`)
		return lines.join('\n')
	}

	if (topic === 'cascade' || topic === 'create') {
		lines.push(`[preset] ${data.title} — ${data.summary}`)
		const rules = data.rules as string[] | undefined
		if (Array.isArray(rules) && rules.length > 0) {
			lines.push('Rules:')
			for (const r of rules) lines.push(`  - ${r}`)
		}
		const commands = data.commands as string[] | undefined
		if (Array.isArray(commands) && commands.length > 0) {
			lines.push('CLI Commands:')
			for (const c of commands) lines.push(`  ${c}`)
		}
		const mcpTools = data.mcpTools as string[] | undefined
		if (Array.isArray(mcpTools) && mcpTools.length > 0) {
			lines.push('MCP Workflow:')
			for (const t of mcpTools) lines.push(`  ${t}`)
		}
		const folder = data.folderStructure as string[] | undefined
		if (Array.isArray(folder) && folder.length > 0) {
			lines.push('Folder Structure:')
			for (const f of folder) lines.push(`  ${f}`)
		}
		const examples = data.examples as Record<string, string> | undefined
		if (examples) {
			lines.push('Examples:')
			for (const [k, v] of Object.entries(examples)) {
				lines.push(`// ${k}\n${v}`)
			}
		}
		return lines.join('\n')
	}

	if (topic === 'contracts') {
		const contracts = data.contracts as Array<{
			name: string
			rootTag: string
			rootClass: string
			propsCount: number
			emitsCount: number
			slotsCount: number
			slots: string[]
		}>
		const filterStr = data.filter ? ` (filter: "${data.filter}")` : ''
		lines.push(`[preset contracts] ${data.count} component(s)${filterStr}`)
		for (const c of contracts) {
			const slotInfo = c.slots.length > 0 ? ` slots=[${c.slots.join(', ')}]` : ''
			lines.push(`  - ${c.name} <${c.rootTag}.${c.rootClass}> [${c.propsCount}p/${c.emitsCount}e/${c.slotsCount}s]${slotInfo}`)
		}
		if (data.hint) lines.push(`Hint: ${data.hint}`)
		return lines.join('\n')
	}

	if (topic === 'contract-matches') {
		const matches = data.matches as Array<{ name: string; rootTag: string; propsCount: number; emitsCount: number; slotsCount: number }>
		lines.push(`[preset matches] "${data.query}" matched ${matches.length} contracts:`)
		for (const m of matches) {
			lines.push(`  - ${m.name} <${m.rootTag}> [${m.propsCount}p/${m.emitsCount}e/${m.slotsCount}s]`)
		}
		if (data.hint) lines.push(`Hint: ${data.hint}`)
		return lines.join('\n')
	}

	if (topic === 'contract') {
		const filterStr = data.filter ? ` (filter: "${data.filter}")` : ''
		lines.push(`[preset contract] ${data.component}${filterStr} <${data.rootTag}.${data.rootClass}> -> ${data.targetPath}`)
		const defaults = (data.defaults || {}) as Record<string, string>
		const props = data.props as IPresetContractProp[] | undefined
		if (Array.isArray(props) && props.length > 0) {
			lines.push('Props:')
			for (const p of props) {
				const req = p.required ? ' (required)' : ''
				const def = defaults[p.name] !== undefined ? ` = ${defaults[p.name]}` : ''
				lines.push(`  ${p.name}${req}: ${p.type}${def}`)
			}
		}
		const emits = data.emits as IPresetContractEmit[] | undefined
		if (Array.isArray(emits) && emits.length > 0) {
			lines.push('Emits:')
			for (const e of emits) {
				lines.push(`  @${e.name}: ${e.signature}`)
			}
		}
		const slots = data.slots as string[] | undefined
		if (Array.isArray(slots) && slots.length > 0) {
			lines.push(`Slots: ${slots.map(s => `#${s}`).join(', ')}`)
		}
		const imports = data.typeImports as string[] | undefined
		if (Array.isArray(imports) && imports.length > 0) {
			lines.push('Type Imports:')
			for (const imp of imports) lines.push(`  ${imp}`)
		}
		const notes = data.integrationNotes as string[] | undefined
		if (Array.isArray(notes) && notes.length > 0) {
			lines.push('Integration Notes:')
			for (const n of notes) lines.push(`  - ${n}`)
		}
		if (data.scaffoldHint) {
			lines.push(`Scaffold: ${data.scaffoldHint}`)
		}
		return lines.join('\n')
	}

	return JSON.stringify(data, null, 2)
}

function formatConfigOrInit(domain: 'config' | 'init', data: Record<string, unknown>): string {
	const lines: string[] = []

	if (data.section && data.appConfigKey) {
		const spec = data as unknown as IConfigSectionSpec & { section?: string; registeredIn?: string }
		lines.push(`[${domain}] ${spec.section} (registered in ${spec.registeredIn || 'app.config.ts'} -> ${spec.appConfigKey})`)
		lines.push(spec.description)
		lines.push('Fields:')
		for (const [k, v] of Object.entries(spec.fields || {})) {
			lines.push(`  - ${k}: ${v}`)
		}
		lines.push(`Example:\n${JSON.stringify({ [spec.appConfigKey]: spec.example }, null, 2)}`)
		return lines.join('\n')
	}

	if (data.projectConfiguration) {
		lines.push(`[${domain}] ${data.title} — ${data.summary}`)
		const sections = data.registeredSections as string[] | undefined
		if (Array.isArray(sections)) {
			lines.push(`Registered app.config.ts sections: ${sections.join(', ')}`)
		}
		lines.push(`Configuration:\n${JSON.stringify(data.projectConfiguration, null, 2)}`)
		if (data.zeroImportSummary) lines.push(`Zero-Import Standard: ${data.zeroImportSummary}`)
		if (data.aiSetupCommand) lines.push(`AI Init CLI: ${data.aiSetupCommand}`)
		const topics = data.availableTopics as string[] | undefined
		if (Array.isArray(topics)) lines.push(`Topics: ${topics.join(', ')}`)
		return lines.join('\n')
	}

	if (Array.isArray(data.steps)) {
		lines.push(`[${domain}] ${data.title} — ${data.summary}`)
		lines.push('Steps:')
		for (const s of data.steps as Array<{ step: string; detail: string }>) {
			lines.push(`  ${s.step}: ${s.detail}`)
		}
		if (data.viteConfigSnippet) lines.push(`vite.config.ts:\n${data.viteConfigSnippet}`)
		if (data.mainTsSnippet) lines.push(`src/main.ts:\n${data.mainTsSnippet}`)
		if (data.nuxtConfigSnippet) lines.push(`nuxt.config.ts:\n${data.nuxtConfigSnippet}`)
		if (data.appConfigSnippet) lines.push(`app.config.ts:\n${data.appConfigSnippet}`)
		const topics = data.availableTopics as string[] | undefined
		if (Array.isArray(topics)) lines.push(`Topics: ${topics.join(', ')}`)
		return lines.join('\n')
	}

	const guide = data as unknown as ITopicGuideSpec
	if (guide.title && guide.summary) {
		lines.push(`[${domain}] ${guide.title} — ${guide.summary}`)
		if (Array.isArray(guide.packages) && guide.packages.length > 0) {
			lines.push('Packages:')
			for (const pkg of guide.packages) {
				lines.push(`  - ${pkg.name}@${pkg.version}: ${pkg.installCommand} — ${pkg.description}`)
			}
		}
		if (Array.isArray(guide.rules) && guide.rules.length > 0) {
			lines.push('Rules:')
			for (const r of guide.rules) lines.push(`  - ${r}`)
		}
		if (Array.isArray(guide.commands) && guide.commands.length > 0) {
			lines.push('Commands:')
			for (const c of guide.commands) lines.push(`  ${c}`)
		}
		if (Array.isArray(guide.files) && guide.files.length > 0) {
			lines.push('Generated Files:')
			for (const f of guide.files) lines.push(`  - ${f.path} — ${f.description}`)
		}
		if (guide.codeExample) {
			lines.push(`Example (${guide.codeExample.filename}):\n${guide.codeExample.code}`)
		}
		if (Array.isArray(guide.notes) && guide.notes.length > 0) {
			lines.push('Notes:')
			for (const n of guide.notes) lines.push(`  - ${n}`)
		}
		return lines.join('\n')
	}

	return JSON.stringify(data, null, 2)
}

function formatMigration(data: Record<string, unknown>): string {
	const lines: string[] = []
	const migrationDomain = String(data.migrationDomain || data.topic || 'migration')

	if (migrationDomain === 'overview') {
		lines.push(`[migration] ${data.title} — ${data.summary}`)
		const codeVersions = data.codeVersions as Array<{ version: string; releaseDate?: string; upgradePath: string; entryCount: number; summary: string }> | undefined
		if (Array.isArray(codeVersions) && codeVersions.length > 0) {
			lines.push('Code Migrations:')
			for (const v of codeVersions) {
				const dateStr = v.releaseDate ? ` (${v.releaseDate})` : ''
				lines.push(`  - ${v.version}${dateStr} [${v.upgradePath}] (${v.entryCount} entries) — ${v.summary}`)
			}
		}
		const encSteps = data.encryptionSteps as Array<{ step: number; id: string; title: string; apis: string[] }> | undefined
		if (Array.isArray(encSteps) && encSteps.length > 0) {
			lines.push('Encrypted Data Migration Steps:')
			for (const s of encSteps) {
				lines.push(`  - ${s.title} (${s.id}) [${s.apis.join(', ')}]`)
			}
		}
		const queries = data.availableQueries as string[] | undefined
		if (Array.isArray(queries) && queries.length > 0) {
			lines.push(`Queries: ${queries.join(' | ')}`)
		}
		return lines.join('\n')
	}

	if (migrationDomain === 'encryption' || Array.isArray(data.steps)) {
		const filterStr = data.filter ? ` (filter: "${data.filter}")` : ''
		const sectionStr = data.section ? ` [${data.section}]` : ''
		lines.push(`[migration:encryption] ${data.title}${filterStr}${sectionStr} — ${data.summary}`)

		const policy = data.policy as string[] | undefined
		if (Array.isArray(policy) && policy.length > 0) {
			lines.push('Policy:')
			for (const p of policy) lines.push(`  - ${p}`)
		}

		const steps = data.steps as IEncryptionMigrationStep[] | undefined
		if (Array.isArray(steps)) {
			for (const s of steps) {
				lines.push(`${s.title} (${s.id})`)
				if (s.summary) lines.push(`  ${s.summary}`)
				if (Array.isArray(s.apis) && s.apis.length > 0) {
					lines.push(`  APIs: ${s.apis.join(', ')}`)
				}
				if (Array.isArray(s.checks) && s.checks.length > 0) {
					for (const c of s.checks) lines.push(`  * ${c}`)
				}
				if (s.codeExample) {
					lines.push(`  Example:\n${s.codeExample}`)
				}
			}
		}

		const conv = data.changelogConvention as string[] | undefined
		if (Array.isArray(conv) && conv.length > 0) {
			lines.push('Changelog Convention:')
			for (const c of conv) lines.push(`  - ${c}`)
		}
		const refs = data.references as string[] | undefined
		if (Array.isArray(refs) && refs.length > 0) {
			lines.push(`Showcase Docs: ${refs.join(', ')}`)
		}
		return lines.join('\n')
	}

	if (migrationDomain === 'code' || Array.isArray(data.versions)) {
		const filterStr = data.filter ? ` (filter: "${data.filter}")` : ''
		lines.push(`[migration:code] ${data.title}${filterStr} (${data.totalEntries} entries) — ${data.summary}`)
		const versions = data.versions as ICodeMigrationVersionSection[] | undefined
		if (Array.isArray(versions)) {
			for (const ver of versions) {
				const dateStr = ver.releaseDate ? ` (${ver.releaseDate})` : ''
				lines.push(`Version ${ver.version}${dateStr} [${ver.upgradePath}]: ${ver.summary}`)
				for (const e of ver.entries) {
					lines.push(`  - [${e.kind}/${e.status}] ${e.symbol} (${e.package}): ${e.from} -> ${e.to}`)
					lines.push(`    Action: ${e.suggestion}`)
					if (e.before && e.after) {
						lines.push(`    Before: ${e.before}`)
						lines.push(`    After:  ${e.after}`)
					}
				}
			}
		}
		return lines.join('\n')
	}

	return JSON.stringify(data, null, 2)
}
