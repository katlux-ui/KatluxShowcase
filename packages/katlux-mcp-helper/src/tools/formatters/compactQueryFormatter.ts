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
