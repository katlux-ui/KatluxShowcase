/**
 * Katlux UI component, prop, deprecation, token, and server filter enrichers.
 */

import componentsManifest from '../data/components.manifest.json' with { type: 'json' }
import tokensManifest from '../data/tokens.manifest.json' with { type: 'json' }
import migrationsManifest from '../data/migrations.manifest.json' with { type: 'json' }
import type { IFileFacts } from '@katlux/mcp-core'
import type { IMigrationsManifest } from '../types/index.js'

const KATLUX_COMPONENT_NAMES = new Set<string>(Object.keys(componentsManifest))

const KATLUX_COMPONENT_PROPS = new Map<string, Set<string>>()
for (const [compName, def] of Object.entries(componentsManifest as Record<string, { props?: Array<{ name: string }> }>)) {
	const propsSet = new Set<string>()
	if (def.props) {
		for (const p of def.props) {
			for (const part of p.name.split(/[/,]/)) {
				propsSet.add(part.trim())
			}
		}
	}
	KATLUX_COMPONENT_PROPS.set(compName, propsSet)
}

export const ALL_KNOWN_TOKENS = new Set<string>()
for (const cat of tokensManifest as Array<{ tokens: Array<{ name: string }> }>) {
	for (const token of cat.tokens) {
		ALL_KNOWN_TOKENS.add(token.name)
		if (token.name.startsWith('--k-')) {
			ALL_KNOWN_TOKENS.add('--' + token.name.slice(4))
		} else {
			ALL_KNOWN_TOKENS.add('--k-' + token.name.slice(2))
		}
	}
}

const validatorRules = (migrationsManifest as unknown as IMigrationsManifest).code.validatorRules

export const DEPRECATED_KATLUX_COMPONENTS: Record<string, string> = Object.fromEntries(
	Object.entries(validatorRules.components).map(([comp, rule]) => [comp, rule.suggestion])
)

export const DEPRECATED_KATLUX_PROPS: Record<string, Record<string, string>> = Object.fromEntries(
	Object.entries(validatorRules.props).map(([comp, propMap]) => [
		comp,
		Object.fromEntries(Object.entries(propMap).map(([prop, rule]) => [prop, rule.suggestion]))
	])
)

const VUE_BUILTIN_PROPS = new Set([
	'class',
	'id',
	'key',
	'ref',
	'style',
	'v-if',
	'v-for',
	'v-show',
	'v-else',
	'v-else-if',
	'v-slot',
	'v-model',
	'modelValue',
	'v-bind',
	'v-on'
])

function levenshtein(a: string, b: string): number {
	const an = a.length
	const bn = b.length
	if (an === 0) return bn
	if (bn === 0) return an
	const matrix: number[][] = []
	for (let i = 0; i <= bn; i++) matrix[i] = [i]
	for (let j = 0; j <= an; j++) matrix[0][j] = j
	for (let i = 1; i <= bn; i++) {
		for (let j = 1; j <= an; j++) {
			if (b.charAt(i - 1) === a.charAt(j - 1)) {
				matrix[i][j] = matrix[i - 1][j - 1]
			} else {
				matrix[i][j] = Math.min(
					matrix[i - 1][j - 1] + 1,
					matrix[i][j - 1] + 1,
					matrix[i - 1][j] + 1
				)
			}
		}
	}
	return matrix[bn][an]
}

function findClosestCandidate(target: string, candidates: string[], maxDist: number = 2): string | null {
	let closest: string | null = null
	let minDist = Infinity
	const targetLower = target.toLowerCase()

	for (const candidate of candidates) {
		if (candidate.toLowerCase() === targetLower) return candidate
		const dist = levenshtein(target, candidate)
		if (dist < minDist && dist <= maxDist) {
			minDist = dist
			closest = candidate
		}
	}
	return closest
}

export function isKatluxComponentName(name: string): boolean {
	if (KATLUX_COMPONENT_NAMES.has(name) || Boolean(DEPRECATED_KATLUX_COMPONENTS[name])) return true
	if (name.startsWith('K') && name.length > 1 && name[1] === name[1].toUpperCase()) return true
	return false
}

export function enrichKatluxVueFacts(content: string, facts: IFileFacts): void {
	const katluxSet = new Set<string>()
	const customSet = new Set<string>()

	if (facts.componentUsages) {
		for (const usage of facts.componentUsages) {
			const isKatlux = isKatluxComponentName(usage.name)
			usage.isKatlux = isKatlux

			if (isKatlux) {
				katluxSet.add(usage.name)
				const warnings: string[] = usage.warnings ? [...usage.warnings] : []

				if (DEPRECATED_KATLUX_COMPONENTS[usage.name]) {
					warnings.push(
						`deprecated: Component "${usage.name}" is deprecated — ${DEPRECATED_KATLUX_COMPONENTS[usage.name]}`
					)
				}

				const deprecatedMap = DEPRECATED_KATLUX_PROPS[usage.name]
				const knownProps = KATLUX_COMPONENT_PROPS.get(usage.name)

				for (const prop of usage.props) {
					if (deprecatedMap && deprecatedMap[prop.name]) {
						warnings.push(
							`deprecated: Prop "${prop.name}" on <${usage.name}> is deprecated — ${deprecatedMap[prop.name]}`
						)
					}
					if (
						knownProps &&
						!VUE_BUILTIN_PROPS.has(prop.name) &&
						!prop.name.startsWith('aria-') &&
						!prop.name.startsWith('data-')
					) {
						const isExactKnown =
							knownProps.has(prop.name) ||
							(knownProps.has('v-model / modelValue') && (prop.name === 'modelValue' || prop.name === 'v-model'))
						if (!isExactKnown) {
							const closest = findClosestCandidate(prop.name, Array.from(knownProps), 2)
							if (closest && closest !== prop.name) {
								warnings.push(`unknownProp: ${prop.name} → did you mean ${closest}?`)
							}
						}
					}
				}

				if (warnings.length > 0) {
					usage.warnings = Array.from(new Set(warnings))
				}
			} else {
				customSet.add(usage.name)
			}
		}
	}

	facts.katluxComponents = katluxSet.size > 0 ? Array.from(katluxSet) : undefined
	facts.components = customSet.size > 0 ? Array.from(customSet) : undefined

	// Also extract --k-* tokens occurring anywhere in template/script
	const globalTokenRegex = /--k-[a-zA-Z0-9_-]+/g
	let gtm: RegExpExecArray | null
	const tokenSet = new Set<string>(facts.styles?.tokens || [])
	while ((gtm = globalTokenRegex.exec(content)) !== null) {
		tokenSet.add(gtm[0])
	}
	if (tokenSet.size > 0) {
		facts.styles = {
			...(facts.styles || {}),
			tokens: Array.from(tokenSet)
		}
	}
}

export function analyzeRouteDataFilters(
	_relPath: string,
	content: string
): {
	usesDataFilter: boolean
	filterImports: string[]
} {
	const filterImports: string[] = []
	if (!content) return { usesDataFilter: false, filterImports }

	const filterKeywords = [
		'IDataFilter',
		'applyDataFilters',
		'applyFilter',
		'parseDataFilterQuery',
		'applySorting',
		'applyPagination',
		'EDataFilterOperator'
	]

	for (const kw of filterKeywords) {
		if (content.includes(kw)) {
			filterImports.push(kw)
		}
	}

	const hasProviderImport =
		content.includes('@katlux/providers') || content.includes('#toolkit/providers')

	return {
		usesDataFilter: filterImports.length > 0 && hasProviderImport,
		filterImports
	}
}

