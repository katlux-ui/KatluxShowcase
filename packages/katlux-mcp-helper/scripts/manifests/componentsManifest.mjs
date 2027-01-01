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
	if (['KTabs', 'KDropdown', 'KContextMenu', 'KBaseLink'].includes(primaryName)) return 'navigation'
	if (['KModal', 'KLoader', 'KTooltip', 'KAlert', 'KToast', 'KIcon'].includes(primaryName)) return 'feedback'
	if (['KLineChart', 'KAreaChart', 'KBarChart', 'KPieChart', 'KScatterChart', 'KHeatMap'].includes(primaryName)) return 'charts'
	if (['KProductList', 'KBulkActions'].includes(primaryName)) return 'ecommerce'
	return 'form'
}

function extractMarkdownTableRows(section, heading) {
	const tableRegex = new RegExp(
		`(?:-\\s*\\*\\*${heading}\\*\\*|${heading})[^\\r\\n]*\\r?\\n\\|([^\\r\\n]+)\\|\\r?\\n\\|[-|\\s]+\\|\\r?\\n([\\s\\S]*?)(?=\\r?\\n\\s*-\\s*\\*\\*|\\r?\\n\\s*###|\\r?\\n\\s*\`\`\`|$)`,
		'i'
	)
	const match = section.match(tableRegex)
	if (!match) return []
	return match[2].split(/\r?\n/).map(splitMarkdownTableRow)
}

/** Generate `components.manifest.json` from katlux-components skill markdown docs. */
const BLOCK_COMPONENT_EXAMPLES = {
	KLineChart: `<template lang="pug">
KLineChart(
  :dataProvider="revenueProvider"
  xField="month"
  yField="revenue"
  seriesField="region"
  :animated="true"
  :zoomable="true"
  xAxisTitle="Month"
  yAxisTitle="Revenue ($)"
)
</template>

<script setup lang="ts">
const revenueProvider = new CFlatClientDataProvider({ pageSize: -1 })
revenueProvider.setData([
  { month: 'Jan', revenue: 12400, region: 'EMEA' },
  { month: 'Feb', revenue: 15800, region: 'EMEA' },
  { month: 'Jan', revenue: 18200, region: 'NA' },
  { month: 'Feb', revenue: 21500, region: 'NA' }
])
</script>`,
	KAreaChart: `<template lang="pug">
KAreaChart(
  :dataProvider="trafficProvider"
  xField="day"
  yField="sessions"
  seriesField="source"
  :stacked="true"
  :zoomable="true"
  xAxisTitle="Date"
  yAxisTitle="Sessions"
)
</template>

<script setup lang="ts">
const trafficProvider = new CFlatClientDataProvider({ pageSize: -1 })
trafficProvider.setData([
  { day: 'Mon', sessions: 420, source: 'Organic' },
  { day: 'Tue', sessions: 560, source: 'Organic' },
  { day: 'Mon', sessions: 210, source: 'Direct' },
  { day: 'Tue', sessions: 290, source: 'Direct' }
])
</script>`,
	KBarChart: `<template lang="pug">
KBarChart(
  :dataProvider="salesProvider"
  categoryField="quarter"
  valueField="total"
  groupField="channel"
  orientation="vertical"
  mode="clustered"
  :zoomable="true"
  xAxisTitle="Quarter"
  yAxisTitle="Sales ($)"
)
</template>

<script setup lang="ts">
const salesProvider = new CFlatClientDataProvider({ pageSize: -1 })
salesProvider.setData([
  { quarter: 'Q1', total: 42000, channel: 'Online' },
  { quarter: 'Q2', total: 51000, channel: 'Online' },
  { quarter: 'Q1', total: 28000, channel: 'Retail' },
  { quarter: 'Q2', total: 33000, channel: 'Retail' }
])
</script>`,
	KPieChart: `<template lang="pug">
KPieChart(
  :dataProvider="shareProvider"
  labelField="segment"
  valueField="amount"
  :donut="true"
  :showLegend="true"
  title="Revenue Share"
)
</template>

<script setup lang="ts">
const shareProvider = new CFlatClientDataProvider({ pageSize: -1 })
shareProvider.setData([
  { segment: 'Enterprise', amount: 54000 },
  { segment: 'Mid-Market', amount: 31000 },
  { segment: 'Self-Serve', amount: 15000 }
])
</script>`,
	KScatterChart: `<template lang="pug">
KScatterChart(
  :dataProvider="metricsProvider"
  xField="latencyMs"
  yField="throughput"
  seriesField="tier"
  sizeField="requests"
  labelField="service"
  :zoomable="true"
  xAxisTitle="Latency (ms)"
  yAxisTitle="Throughput (req/s)"
)
</template>

<script setup lang="ts">
const metricsProvider = new CFlatClientDataProvider({ pageSize: -1 })
metricsProvider.setData([
  { latencyMs: 18, throughput: 1200, tier: 'Edge', requests: 8500, service: 'auth-edge' },
  { latencyMs: 42, throughput: 840, tier: 'Core', requests: 5200, service: 'orders-api' }
])
</script>`,
	KHeatMap: `<template lang="pug">
KHeatMap(
  :dataProvider="activityProvider"
  rowField="day"
  columnField="hour"
  valueField="commits"
  :showLegend="true"
  xAxisTitle="Hour of Day"
  yAxisTitle="Day of Week"
)
</template>

<script setup lang="ts">
const activityProvider = new CFlatClientDataProvider({ pageSize: -1 })
activityProvider.setData([
  { day: 'Mon', hour: '09:00', commits: 14 },
  { day: 'Mon', hour: '14:00', commits: 27 },
  { day: 'Tue', hour: '09:00', commits: 19 },
  { day: 'Tue', hour: '14:00', commits: 31 }
])
</script>`,
	KProductList: `<template lang="pug">
KProductList(
  :dataProvider="catalogProvider"
  layout="grid"
  :gridColumns="4"
  :rowActions="productActions"
  v-model:currentPage="page"
  v-model:pageSize="pageSize"
)
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { KProductRowAction } from '@katlux/block-ecommerce/types'

const page = ref(1)
const pageSize = ref(12)
const catalogProvider = new CAPIFlatServerDataProvider({ url: '/api/products', pageSize: 12 })
const productActions: KProductRowAction[] = [
  { label: 'Add to Cart', type: 'primary', action: (item) => console.log('Add', item.id) }
]
</script>`,
	KBulkActions: `<template lang="pug">
KBulkActions(
  :bulkActions="bulkActions"
  :selectedRows="selectedRows"
  :selectAll="selectAll"
  :unselectedRows="unselectedRows"
  :filter="activeFilter"
  :datasetRows="ordersProvider.allData"
  idKey="id"
)
</template>

<script setup lang="ts">
import { ref } from 'vue'

const ordersProvider = new CFlatClientDataProvider({ pageSize: 20 })
const selectedRows = ref<Record<string, unknown>[]>([])
const unselectedRows = ref<Record<string, unknown>[]>([])
const selectAll = ref(false)
const activeFilter = ref<IDataFilter | null>(null)

const bulkActions: IKDatatableAction[] = [
  {
    label: 'Archive Selected',
    type: 'danger',
    action: (rows, isAllSelected, filter) => {
      if (isAllSelected) console.log('Archive matching filter', filter, rows.unselectedRowKeys)
      else console.log('Archive keys', rows.selectedRowKeys)
    }
  }
]
</script>`
}

/**
 * Parse `.agents/skills/katlux-components` and write `components.manifest.json`.
 */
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
	// Normalize CRLF/CR line endings so Windows checkouts parse identically to LF
	compSkillContent = compSkillContent.replace(/\r\n?/g, '\n')

	const components = {}
	const compSections = compSkillContent.split(/\r?\n(?=### `K)/)

	for (const section of compSections) {
		// Skip sub-guides like "### `KTree` Item Customization" or "### `KDatatable` Cell Customization"
		const firstLine = section.split(/\r?\n/)[0]
		if (firstLine.includes('Customization') || firstLine.includes('Guidance')) continue

		const titleMatch = firstLine.match(/^###\s*`(K[a-zA-Z0-9]+)(?:`\s*\/\s*`?(K[a-zA-Z0-9]+))?`?/)
		if (!titleMatch) continue

		const primaryName = titleMatch[1]
		const secondaryName = titleMatch[2]
		const category = classifyComponentCategory(primaryName)

		const purposeMatch = section.match(/\*\*Purpose\*\*:\s*([^\r\n]+)/)
		const description = purposeMatch ? purposeMatch[1].trim() : `${primaryName} component`

		const props = []
		for (const cols of extractMarkdownTableRows(section, 'Props')) {
			if (cols.length >= 3) {
				props.push({
					name: cols[0].replace(/[`*]/g, ''),
					type: cols[1].replace(/[`*]/g, ''),
					default: cols[2]?.replace(/[`*]/g, ''),
					description: cols[cols.length - 1]?.replace(/[`*]/g, '')
				})
			}
		}

		const slots = []
		for (const cols of extractMarkdownTableRows(section, 'Slots')) {
			if (cols.length >= 2) {
				slots.push({
					name: cols[0].replace(/[`*]/g, ''),
					description: cols[cols.length - 1]?.replace(/[`*]/g, '')
				})
			}
		}

		const events = []
		for (const cols of extractMarkdownTableRows(section, 'Events')) {
			if (cols.length >= 2) {
				events.push({
					name: cols[0].replace(/[`*@]/g, ''),
					description: cols[cols.length - 1]?.replace(/[`*]/g, '')
				})
			}
		}

		const pugExampleMatch = section.match(/```pug\r?\n([\s\S]*?)```/)
		const vueExampleMatch = section.match(/```vue\r?\n([\s\S]*?)```/)
		const parsedExample = pugExampleMatch
			? pugExampleMatch[1].trim()
			: vueExampleMatch
				? vueExampleMatch[1].trim()
				: ''
		const blockExample = BLOCK_COMPONENT_EXAMPLES[primaryName]
		const example =
			blockExample && (!parsedExample || !parsedExample.includes(primaryName) || !parsedExample.includes('DataProvider'))
				? blockExample
				: parsedExample || primaryName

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

