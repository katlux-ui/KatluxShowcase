<template lang="pug">
ShowcaseViewer(title="Gantt Chart with Tree Navigation")
	template(#showcase)
		.controls
			.button-group
				label Mode:
				.combobox-w
					KCombobox(
						:dataProvider="modesProvider"
						labelField="label"
						v-model="selectedMode"
						closeOnSelect
					)
			.button-group
				KButton(@click="ganttRef?.moveTime(mode === 'date' ? -moveAmount * 24 * 60 * 60 * 1000 : -moveAmount)") {{ mode === 'date' ? 'Reverse (2d)' : 'Back (' + moveAmount + ')' }}
				KButton(@click="ganttRef?.moveTime(mode === 'date' ? moveAmount * 24 * 60 * 60 * 1000 : moveAmount)") {{ mode === 'date' ? 'Forward (2d)' : 'Forward (' + moveAmount + ')' }}
			.button-group
				KButton(@click="ganttRef?.zoom(0.1)") Zoom In
				KButton(@click="ganttRef?.zoom(-0.1)") Zoom Out

		KGantt(
			ref="ganttRef"
			:dataProvider="ganttProvider"
			:columns="columns"
			:treeColumnIndex="0"
			v-model:startingPoint="startingPoint"
			v-model:endingPoint="endingPoint"
			:mode="mode"
			editable
			:snapTo="mode === 'date' ? 'hour' : 'none'"
			resourceTypeField="type"
			:rowActions="rowActions"
			:bulkActions="bulkActions"
			@update:task="onUpdateTask"
		)
	template(#code)
		CodeBlock
			pre.
					// 1. Setup Tree Data Provider
					const ganttProvider = new CTreeClientDataProvider({ idKey: 'id', parentKey: 'parentId' })
					ganttProvider.setData([...tasksData])

					// 2. Setup Columns for Resource List
					const columns = [{ field: 'resource', header: 'Resource', width: '260px' }]

					// 3. Define Bulk and Row Actions
					const bulkActions = [
					  { label: 'Export Selected', icon: 'download', type: 'primary', action: (rows) => console.log('Export:', rows) },
					  { label: 'Delete Selected', icon: 'trash', type: 'danger', action: (rows) => console.log('Delete:', rows) }
					]

					// 4. Component Usage
					KGantt(
					  :dataProvider="ganttProvider"
					  :columns="columns"
					  v-model:startingPoint="startingPoint"
					  v-model:endingPoint="endingPoint"
					  mode="date"
					  editable
					  snapTo="hour"
					  :bulkActions="bulkActions"
					  :rowActions="rowActions"
					)

ShowcaseViewer(title="Virtual Scrolling (High-Density 500+ Resources)")
	template(#showcase)
		p.description Renders 500+ nested hierarchical resource rows and thousands of timeline tasks using DOM virtualization, maintaining a lightweight DOM footprint (~15–20 rows mounted at a time).
		.controls
			.button-group
				KButton(@click="virtualGanttRef?.zoom(0.1)") Zoom In
				KButton(@click="virtualGanttRef?.zoom(-0.1)") Zoom Out
			.button-group
				KButton(@click="virtualGanttRef?.moveTime(-2 * 24 * 60 * 60 * 1000)") Reverse (2d)
				KButton(@click="virtualGanttRef?.moveTime(2 * 24 * 60 * 60 * 1000)") Forward (2d)
			.button-group
				KButton(@click="toggleAllVirtualNodes") {{ allVirtualExpanded ? 'Collapse All' : 'Expand All' }}

		KGantt(
			ref="virtualGanttRef"
			:dataProvider="virtualGanttProvider"
			:columns="virtualColumns"
			:treeColumnIndex="0"
			v-model:startingPoint="virtualStartingPoint"
			v-model:endingPoint="virtualEndingPoint"
			mode="date"
			:rowActions="rowActions"
			:bulkActions="virtualBulkActions"
			:virtualScroll="true"
			:itemHeight="40"
			:viewportHeight="450"
			:buffer="5"
		)
	template(#code)
		CodeBlock
			pre.
					// 1. Setup Tree Data Provider with high-density dataset
					const virtualGanttProvider = new CTreeClientDataProvider({
					  idKey: 'id',
					  parentKey: 'parentId',
					  expandedByDefault: true
					})
					virtualGanttProvider.setData(massiveResourceData) // 500+ resources

					// 2. Setup Columns for Resource List
					const columns = [{ field: 'resource', header: 'Resource', width: '260px' }]

					// 3. Define Virtual Bulk Actions
					const bulkActions = [
					  { label: 'Export Selected', icon: 'download', type: 'primary', action: (rows) => console.log('Export:', rows) },
					  { label: 'Delete Selected', icon: 'trash', type: 'danger', action: (rows) => console.log('Delete:', rows) }
					]

					// 4. Component Usage with Virtual Scrolling
					KGantt(
					  :dataProvider="virtualGanttProvider"
					  :columns="columns"
					  :treeColumnIndex="0"
					  v-model:startingPoint="startingPoint"
					  v-model:endingPoint="endingPoint"
					  mode="date"
					  :rowActions="rowActions"
					  :bulkActions="bulkActions"
					  :virtualScroll="true"
					  :itemHeight="40"
					  :viewportHeight="450"
					  :buffer="5"
					)
</template>

<script lang="ts" setup>
import { ref, computed, watch, onMounted } from 'vue'
import { CTreeClientDataProvider, CFlatClientDataProvider } from '@katlux/providers'
import type { IKDatatableAction } from '@katlux/providers'
import type { IGanttTask } from '@katlux/toolkit/types'
import { generateDateData, generateNumericData, generateVirtualGanttData } from '~/data/ganttExamples'

interface IGanttInstanceRef {
	moveTime: (amount: number) => void
	zoom: (factor: number) => void
}

type TGanttPoint = Date | string | number

type TGanttExampleTaskItem = Omit<IGanttTask, 'appearance'> & {
	appearance?: 'filled' | 'bordered' | 'dashed' | 'shaded' | string
}

type TGanttResourceRow = {
	id: number
	parentId: number | null
	resource: string
	type?: string
	capacity?: string
	tasks: TGanttExampleTaskItem[]
	__treeNode?: { id?: number | string }
}

interface IGanttTaskUpdatePayload {
	task: TGanttExampleTaskItem
	sourceRow?: TGanttResourceRow
	targetRow?: TGanttResourceRow
}

const modes = [
	{ id: 'date', label: 'Date' },
	{ id: 'numeric', label: 'Numeric' }
]
const modesProvider = new CFlatClientDataProvider()
modesProvider.setData(modes)

const selectedMode = ref(modes[0])
const mode = computed(() => selectedMode.value.id as 'date' | 'numeric')

const ganttRef = ref<IGanttInstanceRef | null>(null)
const startingPoint = ref<TGanttPoint>('2026-03-01')
const endingPoint = ref<TGanttPoint>('2026-03-10')
const moveAmount = computed(() => mode.value === 'date' ? 2 : 10)

const dateMockData: TGanttResourceRow[] = generateDateData()
const numericMockData: TGanttResourceRow[] = generateNumericData()

const ganttProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	pageSize: 10
})

const expandAll = () => {
	ganttProvider.expand(1)
	ganttProvider.expand(100)
	ganttProvider.expand(2)
}

watch(mode, (newMode) => {
	if (newMode === 'numeric') {
		startingPoint.value = 0
		endingPoint.value = 100
		ganttProvider.setData([...numericMockData])
	} else {
		startingPoint.value = '2026-03-01'
		endingPoint.value = '2026-03-10'
		ganttProvider.setData([...dateMockData])
	}
	expandAll()
})

onMounted(() => {
	ganttProvider.setData([...dateMockData])
	expandAll()
})

const columns = [{ field: 'resource', header: 'Resource', width: '260px' }]

const rowActions: IKDatatableAction[] = [
	{ label: 'Edit', action: (row: TGanttResourceRow) => alert('Edit ' + row.resource) },
	{ label: 'Delete', action: (row: TGanttResourceRow) => alert('Delete ' + row.resource) }
]

const bulkActions: IKDatatableAction[] = [
	{
		label: 'Export Selected',
		icon: 'download',
		type: 'primary',
		action: (rows: TGanttResourceRow[], selectAll: boolean) => {
			console.log('Export selected resources:', rows, selectAll)
			alert(`Exporting ${rows.length} selected resource(s)`)
		}
	},
	{
		label: 'Delete Selected',
		icon: 'trash',
		type: 'danger',
		action: (rows: TGanttResourceRow[]) => {
			if (!confirm(`Delete ${rows.length} selected resource(s)?`)) return
			const ids = new Set(rows.map(r => r.id ?? r.__treeNode?.id))
			if (mode.value === 'date') {
				const next = dateMockData.filter(r => !ids.has(r.id))
				dateMockData.length = 0
				dateMockData.push(...next)
				ganttProvider.setData([...dateMockData])
			} else {
				const next = numericMockData.filter(r => !ids.has(r.id))
				numericMockData.length = 0
				numericMockData.push(...next)
				ganttProvider.setData([...numericMockData])
			}
			expandAll()
		}
	}
]

const onUpdateTask = (payload: unknown) => {
	const { task, sourceRow, targetRow } = payload as IGanttTaskUpdatePayload
	const isDateMode = mode.value === 'date'
	const currentData = isDateMode ? dateMockData : numericMockData
	const sourceId = sourceRow?.id ?? sourceRow?.__treeNode?.id
	const targetId = targetRow ? (targetRow?.id ?? targetRow?.__treeNode?.id) : sourceId
	const originalSource = currentData.find(r => r.id === sourceId)
	if (!originalSource) return

	const updateData = (data: TGanttResourceRow[]) => {
		const src = data.find(r => r.id === sourceId)
		const tgt = targetId !== sourceId ? data.find(r => r.id === targetId) : src
		if (!src) return
		src.tasks = src.tasks.filter(t => t.id !== task.id)
		const dest = tgt || src
		const existingIdx = dest.tasks.findIndex(t => t.id === task.id)
		if (existingIdx > -1) {
			dest.tasks[existingIdx] = task
		} else {
			dest.tasks.push(task)
		}
	}

	if (isDateMode) {
		updateData(dateMockData)
		ganttProvider.setData([...dateMockData])
	} else {
		updateData(numericMockData)
		ganttProvider.setData([...numericMockData])
	}
	expandAll()
}

const virtualGanttRef = ref<IGanttInstanceRef | null>(null)
const virtualStartingPoint = ref<TGanttPoint>('2026-03-01')
const virtualEndingPoint = ref<TGanttPoint>('2026-03-10')
const allVirtualExpanded = ref(true)
const virtualColumns = [{ field: 'resource', header: 'Resource', width: '260px' }]

const virtualMockData: TGanttResourceRow[] = generateVirtualGanttData()
const virtualGanttProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: true
})
virtualGanttProvider.setData([...virtualMockData])

const virtualBulkActions: IKDatatableAction[] = [
	{
		label: 'Export Selected',
		icon: 'download',
		type: 'primary',
		action: (rows: TGanttResourceRow[], selectAll: boolean) => {
			console.log('Exporting virtual resources:', rows.length, 'selectAll:', selectAll)
			alert(`Exporting ${rows.length} virtual resource(s)`)
		}
	},
	{
		label: 'Delete Selected',
		icon: 'trash',
		type: 'danger',
		action: (rows: TGanttResourceRow[]) => {
			if (!confirm(`Delete ${rows.length} selected virtual resource(s)?`)) return
			const ids = new Set(rows.map(r => r.id ?? r.__treeNode?.id))
			const next = virtualMockData.filter(r => !ids.has(r.id))
			virtualMockData.length = 0
			virtualMockData.push(...next)
			virtualGanttProvider.setData([...virtualMockData])
		}
	}
]

const toggleAllVirtualNodes = () => {
	if (allVirtualExpanded.value) {
		virtualGanttProvider.collapseAll()
		allVirtualExpanded.value = false
	} else {
		virtualGanttProvider.expandAll()
		allVirtualExpanded.value = true
	}
}
</script>

<style lang="scss" scoped>
.controls {
	margin-bottom: 1.5rem;
	display: flex;
	gap: 2rem;
	background: var(--neutral-200);
	padding: 1.25rem;
	border-radius: var(--border-radius-md);
	border: 1px solid var(--border-color-light);
	align-items: center;

	.button-group {
		display: flex;
		gap: 0.75rem;
		align-items: center;

		label {
			font-weight: 600;
			font-size: 0.875rem;
			color: var(--font-color-secondary);
			white-space: nowrap;
		}

		.combobox-w {
			width: 12rem;
		}
	}
}

.description {
	margin-bottom: 1rem;
	color: var(--font-color-secondary);
	font-size: 0.875rem;
}
</style>

