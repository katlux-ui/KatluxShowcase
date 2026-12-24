import { z } from 'zod'
import type { IComponentDefinition, IComponentProp, IMcpToolResult } from '@katlux/mcp-helper/types'
import componentsData from '../data/components.manifest.json' with { type: 'json' }
import { findBestFuzzyMatch } from '../utils/fuzzy.js'

export const lookupPropSchema = {
	component: z.string().describe("Exact or partial component name (e.g. 'KDatatable', 'KButton', 'KCalendar')"),
	prop: z.string().describe("Exact or partial prop or event name to look up (e.g. 'selectAllScope', 'dataProvider', 'virtualScroll')")
}

export function handleLookupProp(args: { component: string; prop: string }): IMcpToolResult {
	const rawComp = args.component.trim()
	const targetComp = rawComp.startsWith('K') ? rawComp : `K${rawComp}`
	const propQuery = args.prop.trim().toLowerCase()

	const components = componentsData as Record<string, IComponentDefinition>
	
	// Exact match or case-insensitive component fallback
	let compDef = components[targetComp] || components[rawComp]
	if (!compDef) {
		const targetLower = targetComp.toLowerCase()
		const rawLower = rawComp.toLowerCase()
		const foundKey = Object.keys(components).find(k => {
			const kl = k.toLowerCase()
			return kl === targetLower || kl === rawLower || kl === `k${rawLower}`
		})
		if (foundKey) compDef = components[foundKey]
	}

	if (!compDef) {
		const suggestions = Object.keys(components)
			.filter(k => k.toLowerCase().includes(rawComp.toLowerCase()))
			.slice(0, 5)

		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: `Component "${args.component}" not found in Katlux UI toolkit.${
						suggestions.length ? ` Did you mean: ${suggestions.join(', ')}?` : ''
					}`
				}
			]
		}
	}

	// Helper to check if a prop definition matches
	const isPropMatch = (p: IComponentProp, q: string) => {
		const lower = p.name.toLowerCase()
		if (lower === q) return true
		const parts = lower.split('/').map(s => s.trim())
		if (parts.includes(q)) return true
		const stripped = parts.map(s => s.replace(/^v-model:/, ''))
		const qStripped = q.replace(/^v-model:/, '')
		if (stripped.includes(qStripped)) return true
		return false
	}

	// 1. Check exact prop match (case-insensitive & v-model friendly)
	const matchedProp = compDef.props.find(p => isPropMatch(p, propQuery))

	// 2. Check exact event match (case-insensitive)
	const matchedEvent = compDef.events.find(e => e.name.toLowerCase() === propQuery || e.name.toLowerCase() === `@${propQuery}` || `@${e.name.toLowerCase()}` === propQuery)

	// 3. Check exact slot match (case-insensitive)
	const matchedSlot = compDef.slots.find(s => s.name.toLowerCase() === propQuery || s.name.toLowerCase() === `#${propQuery}` || `#${s.name.toLowerCase()}` === propQuery)

	if (matchedProp || matchedEvent || matchedSlot) {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify({
						component: compDef.name,
						matchType: matchedProp ? 'prop' : matchedEvent ? 'event' : 'slot',
						definition: matchedProp || matchedEvent || matchedSlot
					}, null, 2)
				}
			]
		}
	}

	// 4. Fuzzy / partial matches across props, events, slots
	const partialProps = compDef.props.filter(p => p.name.toLowerCase().includes(propQuery))
	const partialEvents = compDef.events.filter(e => e.name.toLowerCase().includes(propQuery))
	const partialSlots = compDef.slots.filter(s => s.name.toLowerCase().includes(propQuery))

	if (partialProps.length > 0 || partialEvents.length > 0 || partialSlots.length > 0) {
		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify({
						component: compDef.name,
						query: args.prop,
						partialMatches: {
							props: partialProps,
							events: partialEvents,
							slots: partialSlots
						}
					}, null, 2)
				}
			]
		}
	}

	// 5. Levenshtein fuzzy match on prop/event/slot names
	const propCandidateNames = compDef.props.flatMap(p =>
		p.name.split('/').map(s => s.trim().replace(/^v-model:/, ''))
	)
	const fuzzyProp = findBestFuzzyMatch(args.prop, propCandidateNames, { maxDist: 2, maxRatio: 0.3 })
	if (fuzzyProp) {
		const matchedFuzzyProp = compDef.props.find(p => isPropMatch(p, fuzzyProp.toLowerCase()))
		if (matchedFuzzyProp) {
			return {
				content: [
					{
						type: 'text' as const,
						text: JSON.stringify(
							{
								component: compDef.name,
								matchType: 'prop',
								definition: matchedFuzzyProp
							},
							null,
							2
						)
					}
				]
			}
		}
	}

	const fuzzyEvent = findBestFuzzyMatch(args.prop.replace(/^@/, ''), compDef.events.map(e => e.name), {
		maxDist: 2,
		maxRatio: 0.3
	})
	if (fuzzyEvent) {
		const matchedFuzzyEvent = compDef.events.find(e => e.name === fuzzyEvent)
		if (matchedFuzzyEvent) {
			return {
				content: [
					{
						type: 'text' as const,
						text: JSON.stringify(
							{
								component: compDef.name,
								matchType: 'event',
								definition: matchedFuzzyEvent
							},
							null,
							2
						)
					}
				]
			}
		}
	}

	// 6. Not found - return suggestions of available props
	const availablePropNames = compDef.props.map(p => p.name).slice(0, 10)
	return {
		isError: true,
		content: [
			{
				type: 'text' as const,
				text: `No prop, event, or slot matching "${args.prop}" on ${compDef.name}. Available props include: ${availablePropNames.join(', ')}${
					compDef.props.length > 10 ? ` (and ${compDef.props.length - 10} more)` : ''
				}`
			}
		]
	}
}
