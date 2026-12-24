import migrationsData from '../data/migrations.manifest.json' with { type: 'json' }
import type {
	ICodeMigrationEntry,
	ICodeMigrationVersionSection,
	IEncryptionMigrationStep,
	IGetMigrationArgs,
	IMcpToolResult,
	IMigrationsManifest
} from '@katlux/mcp-helper/types'

const KIND_ALIASES: Record<string, string> = {
	component: 'component',
	components: 'component',
	prop: 'prop',
	props: 'prop',
	property: 'prop',
	properties: 'prop',
	event: 'event',
	events: 'event',
	slot: 'slot',
	slots: 'slot',
	type: 'type',
	types: 'type',
	interface: 'type',
	interfaces: 'type',
	api: 'api',
	apis: 'api',
	token: 'token',
	tokens: 'token',
	css: 'token',
	config: 'config',
	configs: 'config'
}

const ENCRYPTION_ALIASES = new Set([
	'encryption',
	'crypto',
	'data',
	'reencrypt',
	'reencryptdataset',
	'reencryptbatch',
	'blind-index',
	'blindindex',
	'indexeddb',
	'cache',
	'keyrotation',
	'key-rotation',
	'keymanagement'
])

function matchesVersionFilter(section: ICodeMigrationVersionSection, rawFilter: string): boolean {
	const f = rawFilter.trim().toLowerCase()
	if (!f) return true
	const verLower = section.version.toLowerCase()
	const pathLower = section.upgradePath.toLowerCase()
	if (verLower === f || verLower.includes(f) || pathLower.includes(f)) {
		return true
	}
	// Support shorthand like "0.3", "v0.3", "v0.3.x", "0.2", "v0.2", "v0.2.x", "next"
	const normalized = f.replace(/^v/, '').replace(/\.x$/, '')
	if (normalized && (verLower.startsWith(normalized) || pathLower.includes(normalized))) {
		return true
	}
	if ((f === 'next' || f === 'latest' || f === '0.4' || f === '0.4.0') && verLower === 'unreleased') {
		return true
	}
	return false
}

function matchesEntryFilter(entry: ICodeMigrationEntry, section: ICodeMigrationVersionSection, rawFilter: string): boolean {
	const f = rawFilter.trim().toLowerCase()
	if (!f) return true

	if (matchesVersionFilter(section, f)) {
		return true
	}

	const kindMatch = KIND_ALIASES[f]
	if (kindMatch) {
		return entry.kind === kindMatch
	}

	return (
		entry.id.toLowerCase().includes(f) ||
		entry.symbol.toLowerCase().includes(f) ||
		entry.from.toLowerCase().includes(f) ||
		entry.to.toLowerCase().includes(f) ||
		entry.package.toLowerCase().includes(f) ||
		entry.suggestion.toLowerCase().includes(f) ||
		(entry.notes || '').toLowerCase().includes(f)
	)
}

function formatEncryptionMigration(filter?: string, sectionMode?: 'all' | 'reference' | 'examples' | 'instructions'): IMcpToolResult {
	const manifest = migrationsData as unknown as IMigrationsManifest
	const enc = manifest.encryption
	const rawFilter = (filter || '').trim().toLowerCase()

	const effectiveSection =
		sectionMode ??
		(['reference', 'examples', 'instructions'].includes(rawFilter)
			? (rawFilter as 'reference' | 'examples' | 'instructions')
			: undefined)

	const keywordFilter = !effectiveSection && rawFilter && rawFilter !== 'all' && rawFilter !== 'steps' ? rawFilter : ''

	let steps: IEncryptionMigrationStep[] = enc.steps
	if (keywordFilter) {
		steps = enc.steps.filter(s => {
			const hay = `${s.id} ${s.title} ${s.summary} ${s.apis.join(' ')} ${(s.checks || []).join(' ')} ${s.codeExample}`.toLowerCase()
			return hay.includes(keywordFilter)
		})
		if (steps.length === 0) {
			return {
				isError: true,
				content: [
					{
						type: 'text' as const,
						text: `No encrypted data migration steps matched filter "${filter}". Available step IDs: ${enc.steps.map(s => s.id).join(', ')}.`
					}
				]
			}
		}
	}

	const formattedSteps = steps.map(s => {
		if (effectiveSection === 'examples') {
			return {
				step: s.step,
				id: s.id,
				title: s.title,
				apis: s.apis,
				codeExample: s.codeExample
			}
		}
		if (effectiveSection === 'reference') {
			return {
				step: s.step,
				id: s.id,
				title: s.title,
				summary: s.summary,
				apis: s.apis,
				checks: s.checks
			}
		}
		if (effectiveSection === 'instructions') {
			return {
				step: s.step,
				id: s.id,
				title: s.title,
				summary: s.summary,
				checks: s.checks,
				warnings: s.warnings
			}
		}
		return s
	})

	const payload: Record<string, unknown> = {
		topic: 'encryption',
		migrationDomain: 'encryption',
		title: enc.title,
		summary: enc.summary,
		...(keywordFilter ? { filter } : {}),
		...(effectiveSection ? { section: effectiveSection } : {}),
		...(effectiveSection !== 'examples' && enc.policy ? { policy: enc.policy } : {}),
		steps: formattedSteps,
		...(effectiveSection !== 'examples' && enc.changelogConvention ? { changelogConvention: enc.changelogConvention } : {}),
		...(effectiveSection !== 'instructions' && enc.references ? { references: enc.references } : {})
	}

	return {
		content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }]
	}
}

function formatCodeMigration(filters: string[]): IMcpToolResult {
	const manifest = migrationsData as unknown as IMigrationsManifest
	const code = manifest.code
	const activeFilters = filters.map(f => f.trim()).filter(Boolean)

	const filteredVersions: ICodeMigrationVersionSection[] = []
	for (const ver of code.versions) {
		const matchedEntries = ver.entries.filter(entry =>
			activeFilters.every(f => matchesEntryFilter(entry, ver, f))
		)
		if (matchedEntries.length > 0) {
			filteredVersions.push({
				...ver,
				entries: matchedEntries
			})
		}
	}

	const totalEntries = filteredVersions.reduce((sum, v) => sum + v.entries.length, 0)
	if (totalEntries === 0) {
		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: `No code migration entries matched "${activeFilters.join(' + ')}". Available versions: ${code.versions.map(v => v.version).join(', ')}. Available kinds: component, prop, event, slot, type, api, token, config.`
				}
			]
		}
	}

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(
					{
						topic: 'code',
						migrationDomain: 'code',
						title: code.title,
						summary: code.summary,
						generatedFrom: manifest.generatedFrom,
						...(activeFilters.length > 0 ? { filter: activeFilters.join(' ') } : {}),
						totalEntries,
						versions: filteredVersions,
						availableVersions: code.versions.map(v => v.version),
						availableKinds: ['component', 'prop', 'event', 'slot', 'type', 'api', 'token', 'config']
					},
					null,
					2
				)
			}
		]
	}
}

/**
 * Resolves `migration:code`, `migration:encryption`, and version/symbol-filtered
 * migration queries against `migrations.manifest.json`.
 */
export function handleGetMigration(args: IGetMigrationArgs): IMcpToolResult {
	const manifest = migrationsData as unknown as IMigrationsManifest
	const rawTarget = (args.target || '').trim()
	const lowerTarget = rawTarget.toLowerCase()

	if (!lowerTarget || lowerTarget === 'overview' || lowerTarget === 'all') {
		if (args.filter?.trim()) {
			const filterLower = args.filter.trim().toLowerCase()
			if (ENCRYPTION_ALIASES.has(filterLower)) {
				return formatEncryptionMigration()
			}
			return formatCodeMigration([args.filter])
		}

		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(
						{
							topic: 'overview',
							migrationDomain: 'overview',
							title: 'Katlux Migration Guides (Code & Encrypted Data)',
							summary:
								'Use migration:code (with optional version, kind, or symbol filter) for breaking API/component/prop/slot/type/token upgrades, and migration:encryption (or crypto:migration) for step-by-step encrypted data migration recipes.',
							codeVersions: manifest.code.versions.map(v => ({
								version: v.version,
								releaseDate: v.releaseDate,
								upgradePath: v.upgradePath,
								entryCount: v.entries.length,
								summary: v.summary
							})),
							encryptionSteps: manifest.encryption.steps.map(s => ({
								step: s.step,
								id: s.id,
								title: s.title,
								apis: s.apis
							})),
							availableQueries: [
								'migration:code',
								'migration:code (filter: "0.3.0-alpha" | "KDatatable" | "prop" | "token")',
								'migration:encryption',
								'crypto:migration'
							]
						},
						null,
						2
					)
				}
			]
		}
	}

	if (ENCRYPTION_ALIASES.has(lowerTarget)) {
		return formatEncryptionMigration(args.filter)
	}

	// Support migration:encryption/<step> or migration:encryption@<step>
	if (lowerTarget.startsWith('encryption/') || lowerTarget.startsWith('encryption@') || lowerTarget.startsWith('crypto/') || lowerTarget.startsWith('crypto@')) {
		const sepIdx = rawTarget.search(/[/@]/)
		const subFilter = rawTarget.slice(sepIdx + 1).trim()
		return formatEncryptionMigration(args.filter || subFilter)
	}

	if (lowerTarget === 'code') {
		return formatCodeMigration(args.filter ? [args.filter] : [])
	}

	// Support migration:code@0.3.0-alpha or migration:code/KDatePicker
	if (lowerTarget.startsWith('code@') || lowerTarget.startsWith('code/')) {
		const embedded = rawTarget.slice(5).trim()
		const filters = [embedded, ...(args.filter ? [args.filter] : [])]
		return formatCodeMigration(filters)
	}

	// Direct version, kind, or symbol target (e.g. migration:0.3.0-alpha, migration:KDatePicker)
	const filters = [rawTarget, ...(args.filter ? [args.filter] : [])]
	return formatCodeMigration(filters)
}

export function getEncryptionMigrationPayload(section?: 'all' | 'reference' | 'examples' | 'instructions', filter?: string): IMcpToolResult {
	return formatEncryptionMigration(filter, section)
}
