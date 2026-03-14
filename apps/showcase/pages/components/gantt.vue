<template lang="pug">
.page-container
	h1 KGantt

	.controls
		.button-group
			button(@click="moveTime(-2)") Reverse (2d)
			button(@click="moveTime(2)") Forward (2d)
		.button-group
			button(@click="zoom(0.1)") Zoom In
			button(@click="zoom(-0.1)") Zoom Out

	.gantt-wrapper
		KGantt(
			:dataProvider="ganttProvider"
			:columns="columns"
			:treeColumnIndex="0"
			:startingPoint="startingPoint"
			:endingPoint="endingPoint"
			editable
			snapTo="day"
			resourceTypeField="type"
			@update:task="onUpdateTask"
		)
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CTreeClientDataProvider } from '@katlux/providers'

const startingPoint = ref('2026-03-01')
const endingPoint = ref('2026-03-10')

const moveTime = (days: number) => {
	const ms = days * 24 * 60 * 60 * 1000
	startingPoint.value = new Date(new Date(startingPoint.value).getTime() + ms).toISOString().split('T')[0]
	endingPoint.value = new Date(new Date(endingPoint.value).getTime() + ms).toISOString().split('T')[0]
}

const zoom = (factor: number) => {
	const start = new Date(startingPoint.value).getTime()
	const end = new Date(endingPoint.value).getTime()
	const duration = end - start
	
	// Factor 0.1 = Zoom In (makes duration smaller)
	// Factor -0.1 = Zoom Out (makes duration larger)
	
	const change = duration * factor
	const newStart = start + change
	const newEnd = end - change
	const newDuration = newEnd - newStart

	const ONE_DAY = 24 * 60 * 60 * 1000
	const MAX_DURATION = 3650 * ONE_DAY // 10 years

	// Safety guards
	if (factor > 0 && newDuration < ONE_DAY) return // Don't zoom in past 1 day
	if (factor < 0 && newDuration > MAX_DURATION) return // Don't zoom out past 10 years

	startingPoint.value = new Date(newStart).toISOString().split('T')[0]
	endingPoint.value = new Date(newEnd).toISOString().split('T')[0]
}

/**
 * Resources = rows in the Gantt.
 * Each resource has a `tasks` array — the bars shown on the timeline.
 * Resources can be nested (parentId) to create groups.
 */
const mockData = [
	// ── Group: Engineering ──────────────────────────────────────────
	{
		id: 1,
		resource: 'Engineering',
		parentId: null,
		tasks: []
	},
	{
		id: 100,
		resource: 'Project',
		parentId: 1,
		type: 'project',
		tasks: [
			{ id: 'p1', title: 'Milestone: Alpha Start', startDate: '2026-03-01', endDate: '2026-03-05', color: '#64748b', type: 'project' },
			{ id: 'p2', title: 'Milestone: Alpha Mid', startDate: '2026-03-12', endDate: '2026-03-18', color: '#64748b', type: 'project' },
		]
	},
	{
		id: 11,
		resource: 'Alice (Frontend)',
		parentId: 100,
		type: 'frontend',
		tasks: [
			{ id: 't1', title: 'UI Components', startDate: '2026-03-01', endDate: '2026-03-10', color: '#3b82f6', type: 'frontend' },
			{ id: 't2', title: 'Integration Tests', startDate: '2026-03-14', endDate: '2026-03-20', color: '#6366f1' },
		]
	},
	{
		id: 12,
		resource: 'Bob (Backend)',
		parentId: 100,
		type: 'backend',
		tasks: [
			{ id: 't3', title: 'API Design', startDate: '2026-03-01', endDate: '2026-03-06', color: '#10b981', type: 'backend' },
			{ id: 't4', title: 'Auth Service', startDate: '2026-03-07', endDate: '2026-03-15', color: '#059669', type: 'backend' },
			{ id: 't5', title: 'Core Endpoints', startDate: '2026-03-16', endDate: '2026-03-25', color: '#0d9488' },
		]
	},
	{
		id: 13,
		resource: 'Carol (DevOps)',
		parentId: 100,
		type: 'devops',
		tasks: [
			{ id: 't6', title: 'CI/CD Pipeline', startDate: '2026-03-03', endDate: '2026-03-08', color: '#f59e0b' },
			{ id: 't7', title: 'K8s Setup', startDate: '2026-03-18', endDate: '2026-03-28', color: '#d97706' },
		]
	},

	// ── Group: Design ────────────────────────────────────────────────
	{
		id: 2,
		resource: 'Design',
		parentId: null,
		tasks: []
	},
	{
		id: 200,
		resource: 'Project',
		parentId: 2,
		type: 'project',
		tasks: [
			{ id: 'p3', title: 'Conceptual Design', startDate: '2026-03-05', endDate: '2026-03-15', color: '#64748b', type: 'project' },
			{ id: 'p4', title: 'UX Research', startDate: '2026-03-18', endDate: '2026-03-28', color: '#64748b', type: 'project' },
		]
	},
	{
		id: 21,
		resource: 'Dan (UX)',
		parentId: 200,
		type: 'ux',
		tasks: [
			{ id: 't8', title: 'Wireframes', startDate: '2026-03-01', endDate: '2026-03-07', color: '#ec4899', type: 'ux' },
			{ id: 't9', title: 'Design Review', startDate: '2026-03-20', endDate: '2026-03-26', color: '#db2777' },
		]
	},
	{
		id: 22,
		resource: 'Eve (Brand)',
		parentId: 200,
		type: 'brand',
		tasks: [
			{ id: 't10', title: 'Brand Guidelines', startDate: '2026-03-05', endDate: '2026-03-14', color: '#a855f7' },
		]
	},
]

const ganttProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
})

ganttProvider.setData(mockData)

// Expand project and group rows by default
ganttProvider.expand(1)
ganttProvider.expand(100)
ganttProvider.expand(2)
ganttProvider.expand(200)

const columns = [
	{ 
		field: 'resource', 
		header: 'Resource/Project'
	}
]

const onUpdateTask = ({ task, sourceRow, targetRow }: any) => {
	const sourceId = sourceRow?.id ?? sourceRow?.__treeNode?.id
	const targetId = targetRow ? (targetRow?.id ?? targetRow?.__treeNode?.id) : sourceId

	// Find original mockData entries (sourceRow from dataprovider is a spread copy, not the original)
	const originalSource = mockData.find((r: any) => r.id === sourceId)
	const originalTarget = targetId !== sourceId ? mockData.find((r: any) => r.id === targetId) : originalSource

	if (!originalSource) return

	// Remove from source
	originalSource.tasks = originalSource.tasks.filter((t: any) => t.id !== task.id)

	// Add/update in target
	const dest = originalTarget || originalSource
	const existingIdx = dest.tasks.findIndex((t: any) => t.id === task.id)
	if (existingIdx > -1) {
		dest.tasks[existingIdx] = task
	} else {
		;(dest.tasks as any[]).push(task)
	}

	// Refresh provider with updated mockData
	ganttProvider.setData([...mockData])
	ganttProvider.expand(1)
	ganttProvider.expand(100)
	ganttProvider.expand(2)
	ganttProvider.expand(200)
}
</script>

<style lang="scss" scoped>
.page-container {
	padding: 2rem;
	display: flex;
	flex-direction: column;
	height: 100vh;

	h1 {
		margin-bottom: 1rem;
	}
}

.controls {
	margin-bottom: 1.5rem;
	display: flex;
	gap: 2rem;
	background: var(--bg-color-light, #f8fafc);
	padding: 1rem;
	border-radius: 8px;
	border: 1px solid var(--border-color-light, #e2e8f0);

	.button-group {
		display: flex;
		gap: 0.5rem;
	}

	button {
		padding: 0.5rem 1rem;
		border-radius: 6px;
		border: 1px solid var(--border-color, #cbd5e1);
		background: white;
		cursor: pointer;
		font-weight: 500;
		transition: all 0.2s;

		&:hover {
			background: #f1f5f9;
			border-color: #94a3b8;
		}

		&:active {
			background: #e2e8f0;
		}
	}
}

.gantt-wrapper {
	flex: 1;
	min-height: 0;
	border: 1px solid var(--border-color-light, #e2e8f0);
	border-radius: 8px;
	overflow: hidden;
}
</style>
