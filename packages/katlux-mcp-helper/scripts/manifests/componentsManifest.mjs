import { readdirSync, readFileSync, writeFileSync, existsSync } from 'fs'
import { resolve, join } from 'path'

function splitMarkdownTableRow(row) {
	const cols = []
	let current = ''
	let inCode = false
	for (let i = 0; i < row.length; i++) {
		const ch = row[i]
		const prev = i > 0 ? row[i - 1] : ''
		if (ch === '`' && prev !== '\\') {
			inCode = !inCode
			current += ch
		} else if (ch === '|' && !inCode && prev !== '\\') {
			cols.push(current.trim().replace(/\\\|/g, '|'))
			current = ''
		} else {
			current += ch
		}
	}
	if (current.trim()) {
		cols.push(current.trim().replace(/\\\|/g, '|'))
	}
	return cols.filter(Boolean)
}

function classifyComponentCategory(primaryName) {
	if (['KLayout', 'KGrid', 'KPanel', 'KAccordion', 'KMultiTabs'].includes(primaryName)) return 'layout'
	if (['KDatatable', 'KPagination', 'KDataIterator', 'KGantt', 'KCalendar'].includes(primaryName)) return 'data'
	if (['KTreeView', 'KTree', 'KTreePicker'].includes(primaryName)) return 'data'
	if (['KTabs', 'KDropdown', 'KContextMenu'].includes(primaryName)) return 'navigation'
	if (['KModal', 'KLoader', 'KTooltip', 'KAlert', 'KToast', 'KIcon'].includes(primaryName)) return 'feedback'
	if (['KLineChart', 'KAreaChart', 'KBarChart', 'KPieChart', 'KScatterChart', 'KHeatMap'].includes(primaryName)) return 'charts'
	if (['KProductList', 'KBulkActions'].includes(primaryName)) return 'ecommerce'
	return 'form'
}

/** Generate `components.manifest.json` from katlux-components skill markdown docs. */
export function buildComponentsManifest(rootDir, dataDir) {
	const compDir = resolve(rootDir, '.agents/skills/katlux-components/components')
	const compSkillPath = resolve(rootDir, '.agents/skills/katlux-components/SKILL.md')

	let compSkillContent = ''
	if (existsSync(compDir)) {
		const files = readdirSync(compDir).filter(f => f.endsWith('.md'))
		compSkillContent = files.map(f => readFileSync(join(compDir, f), 'utf-8')).join('\n\n')
	} else if (existsSync(compSkillPath)) {
		compSkillContent = readFileSync(compSkillPath, 'utf-8')
	}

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
		const category = classifyComponentCategory(primaryName)

		const purposeMatch = section.match(/\*\*Purpose\*\*:\s*([^\n]+)/)
		const description = purposeMatch ? purposeMatch[1].trim() : `${primaryName} component`

		const props = []
		const propsTableMatch = section.match(/(?:-\s*\*\*Props\*\*|Props)[^\n]*\n\|([^\n]+)\|\n\|[-|\s]+\|\n([\s\S]*?)(?=\n\s*-\s*\*\*|\n\s*###|\n\s*```|$)/i)
		if (propsTableMatch) {
			for (const row of propsTableMatch[2].split('\n')) {
				const cols = splitMarkdownTableRow(row)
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

		const slots = []
		const slotsTableMatch = section.match(/(?:-\s*\*\*Slots\*\*|Slots)[^\n]*\n\|([^\n]+)\|\n\|[-|\s]+\|\n([\s\S]*?)(?=\n\s*-\s*\*\*|\n\s*###|\n\s*```|$)/i)
		if (slotsTableMatch) {
			for (const row of slotsTableMatch[2].split('\n')) {
				const cols = splitMarkdownTableRow(row)
				if (cols.length >= 2) {
					slots.push({
						name: cols[0].replace(/[`*]/g, ''),
						description: cols[cols.length - 1]?.replace(/[`*]/g, '')
					})
				}
			}
		}

		const events = []
		const eventsTableMatch = section.match(/(?:-\s*\*\*Events\*\*|Events)[^\n]*\n\|([^\n]+)\|\n\|[-|\s]+\|\n([\s\S]*?)(?=\n\s*-\s*\*\*|\n\s*###|\n\s*```|$)/i)
		if (eventsTableMatch) {
			for (const row of eventsTableMatch[2].split('\n')) {
				const cols = splitMarkdownTableRow(row)
				if (cols.length >= 2) {
					events.push({
						name: cols[0].replace(/[`*@]/g, ''),
						description: cols[cols.length - 1]?.replace(/[`*]/g, '')
					})
				}
			}
		}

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
		join(dataDir, 'components.manifest.json'),
		JSON.stringify(components, null, 2),
		'utf-8'
	)
	console.log(`  ✔ components.manifest.json: ${Object.keys(components).length} components parsed`)
}

