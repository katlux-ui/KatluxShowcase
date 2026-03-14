<template lang="pug">
.page-container
	h1 KGantt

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
			KButton(@click="moveTime(-moveAmount)") {{ mode === 'date' ? 'Reverse (2d)' : 'Back (' + moveAmount + ')' }}
			KButton(@click="moveTime(moveAmount)") {{ mode === 'date' ? 'Forward (2d)' : 'Forward (' + moveAmount + ')' }}
		.button-group
			KButton(@click="zoom(0.1)") Zoom In
			KButton(@click="zoom(-0.1)") Zoom Out

	KGantt(
		:dataProvider="ganttProvider"
		:columns="columns"
		:treeColumnIndex="0"
		:startingPoint="startingPoint"
		:endingPoint="endingPoint"
		:mode="mode"
		editable
		:snapTo="mode === 'date' ? 'day' : 'none'"
		resourceTypeField="type"
		@update:task="onUpdateTask"
		)
</template>

<script lang="ts" setup>
import { ref, computed, watch, onMounted } from 'vue'
import { CTreeClientDataProvider, CFlatClientDataProvider } from '@katlux/providers'

// ── Modes Configuration ──────────────────────────────────────────
const modes = [
	{ id: 'date', label: 'Date' },
	{ id: 'numeric', label: 'Numeric' }
]
const modesProvider = new CFlatClientDataProvider({ idKey: 'id' })
modesProvider.setData(modes)

const selectedMode = ref(modes[0])
const mode = computed(() => selectedMode.value.id as 'date' | 'numeric')

// ── State ────────────────────────────────────────────────────────
const startingPoint = ref<any>('2026-03-01')
const endingPoint = ref<any>('2026-03-10')

const moveAmount = computed(() => mode.value === 'date' ? 2 : 10)

// ── Watchers ─────────────────────────────────────────────────────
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

// ── Actions ──────────────────────────────────────────────────────
const moveTime = (amount: number) => {
	if (mode.value === 'date') {
		const ms = amount * 24 * 60 * 60 * 1000
		startingPoint.value = new Date(new Date(startingPoint.value).getTime() + ms).toISOString()
		endingPoint.value = new Date(new Date(endingPoint.value).getTime() + ms).toISOString()
	} else {
		startingPoint.value = Number(startingPoint.value) + amount
		endingPoint.value = Number(endingPoint.value) + amount
	}
}

const zoom = (factor: number) => {
	const start = mode.value === 'date' ? new Date(startingPoint.value).getTime() : Number(startingPoint.value)
	const end = mode.value === 'date' ? new Date(endingPoint.value).getTime() : Number(endingPoint.value)
	const duration = end - start
	
	const change = duration * factor
	const newStart = start + change
	const newEnd = end - change
	const newDuration = newEnd - newStart

	const minDuration = mode.value === 'date' ? 1000 : 1 // 1 sec or 1 unit
	const maxDuration = mode.value === 'date' ? 10 * 365 * 24 * 60 * 60 * 1000 : 1000000

	if (factor > 0 && newDuration < minDuration) return
	if (factor < 0 && newDuration > maxDuration) return

	if (mode.value === 'date') {
		startingPoint.value = new Date(newStart).toISOString()
		endingPoint.value = newEnd > 0 ? new Date(newEnd).toISOString() : new Date(0).toISOString()
	} else {
		startingPoint.value = newStart
		endingPoint.value = newEnd
	}
}

// ── Mock Data Generation ──────────────────────────────────────────
const generateDateData = () => {
	const base = [
		{ id: 1, resource: 'Engineering Department', parentId: null, tasks: [] },
		{
			id: 100,
			resource: 'Project Alpha',
			parentId: 1,
			type: 'project',
			tasks: [
				{ id: 'p1', title: 'Phase 1: Research', startDate: '2026-03-01', endDate: '2026-03-03', color: '#64748b', type: 'project' },
				{ id: 'p2', title: 'Phase 2: Planning', startDate: '2026-03-04', endDate: '2026-03-06', color: '#94a3b8', type: 'project' },
				{ id: 'p3', title: 'Phase 3: Execution', startDate: '2026-03-07', endDate: '2026-03-10', color: '#cbd5e1', type: 'project' },
			]
		},
		{
			id: 11,
			resource: 'Alice (Frontend)',
			parentId: 100,
			type: 'frontend',
			tasks: [
				{ id: 't3', title: 'UI Components', startDate: '2026-03-01', endDate: '2026-03-04', color: '#3b82f6', type: 'frontend' },
				{ id: 't3-2', title: 'Integration', startDate: '2026-03-05', endDate: '2026-03-08', color: '#60a5fa', type: 'frontend' },
			]
		},
		{
			id: 12,
			resource: 'Bob (Backend)',
			parentId: 100,
			type: 'backend',
			tasks: [
				{ id: 't4', title: 'API Design', startDate: '2026-03-01', endDate: '2026-03-04', color: '#10b981', type: 'backend' },
				{ id: 't4-2', title: 'DB Prototyping', startDate: '2026-03-05', endDate: '2026-03-10', color: '#34d399', type: 'backend' },
			]
		},
		{
			id: 13,
			resource: 'Charlie (DevOps)',
			parentId: 100,
			type: 'devops',
			tasks: [
				{ id: 't13-1', title: 'CI/CD Pipeline', startDate: '2026-03-02', endDate: '2026-03-05', color: '#f59e0b', type: 'devops' },
				{ id: 't13-2', title: 'Cloud Setup', startDate: '2026-03-06', endDate: '2026-03-09', color: '#fbbf24', type: 'devops' },
			]
		},
		{ id: 2, resource: 'Design Department', parentId: null, tasks: [] },
		{
			id: 21,
			resource: 'Dan (UX)',
			parentId: 2,
			type: 'ux',
			tasks: [
				{ id: 't5', title: 'User Research', startDate: '2026-03-01', endDate: '2026-03-04', color: '#ec4899', type: 'ux' },
				{ id: 't5-2', title: 'Wireframes', startDate: '2026-03-05', endDate: '2026-03-10', color: '#f472b6', type: 'ux' },
			]
		},
		{
			id: 22,
			resource: 'Eve (Visual Design)',
			parentId: 2,
			type: 'ui',
			tasks: [
				{ id: 't6', title: 'Style Guide', startDate: '2026-03-01', endDate: '2026-03-06', color: '#8b5cf6', type: 'ui' },
				{ id: 't6-2', title: 'Mockups', startDate: '2026-03-07', endDate: '2026-03-10', color: '#a78bfa', type: 'ui' },
			]
		},
		{ id: 3, resource: 'Marketing Department', parentId: null, tasks: [] },
		{
			id: 31,
			resource: 'Frank (Content)',
			parentId: 3,
			tasks: [
				{ id: 't31-1', title: 'Copywriting', startDate: '2026-03-02', endDate: '2026-03-05', color: '#ef4444' },
				{ id: 't31-2', title: 'SEO Review', startDate: '2026-03-06', endDate: '2026-03-08', color: '#f87171' },
			]
		},
		{
			id: 32,
			resource: 'Grace (Social Media)',
			parentId: 3,
			tasks: [
				{ id: 't32-1', title: 'Campaign Setup', startDate: '2026-03-01', endDate: '2026-03-04', color: '#06b6d4' },
				{ id: 't32-2', title: 'Ad Creative', startDate: '2026-03-05', endDate: '2026-03-09', color: '#22d3ee' },
			]
		}
	]

	return base
}

const generateNumericData = () => {
	const base = [
		{ id: 1, resource: 'Assembly Line A', parentId: null, tasks: [] },
		{
			id: 101,
			resource: 'Robot 1 (Welding)',
			parentId: 1,
			tasks: [
				{ id: 'n1', title: 'Weld Phase 1', startDate: 10, endDate: 25, color: '#10b981' },
				{ id: 'n2', title: 'Weld Phase 2', startDate: 30, endDate: 55, color: '#6366f1' },
				{ id: 'n3', title: 'Weld Phase 3', startDate: 60, endDate: 90, color: '#34d399' },
			]
		},
		{
			id: 102,
			resource: 'Robot 2 (Painting)',
			parentId: 1,
			tasks: [
				{ id: 'n4', title: 'Surface Prep', startDate: 5, endDate: 15, color: '#f59e0b' },
				{ id: 'n5', title: 'Base Coat', startDate: 20, endDate: 45, color: '#fbbf24' },
				{ id: 'n6', title: 'Clear Coat', startDate: 50, endDate: 80, color: '#fcd34d' },
			]
		},
		{ id: 2, resource: 'Packaging Line B', parentId: null, tasks: [] },
		{
			id: 201,
			resource: 'Labeler X1',
			parentId: 2,
			tasks: [
				{ id: 'n7', title: 'Calibration', startDate: 0, endDate: 20, color: '#ec4899' },
				{ id: 'n8', title: 'Batch Alpha', startDate: 25, endDate: 60, color: '#f472b6' },
			]
		},
		{
			id: 202,
			resource: 'Sealer Y2',
			parentId: 2,
			tasks: [
				{ id: 'n9', title: 'Warm up', startDate: 10, endDate: 30, color: '#8b5cf6' },
				{ id: 'n10', title: 'Sealing OP', startDate: 35, endDate: 75, color: '#a78bfa' },
			]
		},
		{ id: 4, resource: 'Logistics Center', parentId: null, tasks: [] },
		{
			id: 401,
			resource: 'Conveyor 1',
			parentId: 4,
			tasks: [
				{ id: 'n11', title: 'Sort Batch 1', startDate: 5, endDate: 35, color: '#14b8a6' },
				{ id: 'n12', title: 'Sort Batch 2', startDate: 40, endDate: 70, color: '#0694a2' },
			]
		},
		{
			id: 402,
			resource: 'Forklift 3',
			parentId: 4,
			tasks: [
				{ id: 'n13', title: 'Unload A', startDate: 0, endDate: 15, color: '#d946ef' },
				{ id: 'n14', title: 'Unload B', startDate: 20, endDate: 50, color: '#c026d3' },
				{ id: 'n15', title: 'Unload C', startDate: 55, endDate: 85, color: '#a21caf' },
			]
		}
	]

	return base
}

const dateMockData = generateDateData()
const numericMockData = generateNumericData()

// ── Providers ────────────────────────────────────────────────────
const ganttProvider = new CTreeClientDataProvider({ 
	idKey: 'id',
	parentKey: 'parentId',
	pageSize: 10 // Enable pagination
})

const expandAll = () => {
	ganttProvider.expand(1)
	ganttProvider.expand(100)
	ganttProvider.expand(2)
}

onMounted(() => {
	ganttProvider.setData([...dateMockData])
	expandAll()
})

const columns = [{ field: 'resource', header: 'Resource' }]

const onUpdateTask = ({ task, sourceRow, targetRow }: any) => {
	const isDateMode = mode.value === 'date'
	const currentData = isDateMode ? dateMockData : numericMockData
	
	const sourceId = sourceRow?.id ?? sourceRow?.__treeNode?.id
	const targetId = targetRow ? (targetRow?.id ?? targetRow?.__treeNode?.id) : sourceId

	const findRow = (id: any) => currentData.find((r: any) => r.id === id)

	const originalSource = findRow(sourceId)
	const originalTarget = targetId !== sourceId ? findRow(targetId) : originalSource

	if (!originalSource) return

	// Typed update helper
	const updateData = (data: any[]) => {
		const src = data.find((r: any) => r.id === sourceId)
		const tgt = targetId !== sourceId ? data.find((r: any) => r.id === targetId) : src
		
		if (!src) return

		// Remove from source
		src.tasks = src.tasks.filter((t: any) => t.id !== task.id)

		// Add/update in target
		const dest = tgt || src
		const existingIdx = dest.tasks.findIndex((t: any) => t.id === task.id)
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
</script>

<style lang="scss" scoped>
.page-container {
	padding: 2rem;
	display: flex;
	flex-direction: column;
	height: 100vh;
	background: white;

	h1 {
		margin-bottom: 2rem;
		font-weight: 700;
		color: #1e293b;
	}
}

.controls {
	margin-bottom: 1.5rem;
	display: flex;
	gap: 2rem;
	background: #f8fafc;
	padding: 1.25rem;
	border-radius: 12px;
	border: 1px solid #e2e8f0;
	align-items: center;

	.button-group {
		display: flex;
		gap: 0.75rem;
		align-items: center;

		label {
			font-weight: 600;
			font-size: 0.875rem;
			color: #64748b;
			white-space: nowrap;
		}

		.combobox-w {
			width: 12rem;
		}
	}
}


</style>
