<template lang="pug">
.KGantt(ref="chartRef" :class="{ 'is-virtual-scroll': virtualScroll }")
	.KGantt__scroll-container(
		ref="scrollContainer"
		@wheel="onWheel"
		@mousedown="onMouseDown"
	)
		.KGantt__inner
			KTreeView(
				:dataProvider="dataProvider"
				:columns="ganttColumns"
				:treeColumnIndex="treeColumnIndex ?? 0"
				:bulkActions="bulkActions ?? []"
				:rowActions="[]"
				:cellSlots="cellSlots"
				:headerSlots="headerSlots"
				:selectedRows="selectedRows"
				:selectAll="selectAll"
				:selectAllScope="selectAllScope"
				:unselectedRows="unselectedRows"
				:filter="filter"
				:virtualScroll="virtualScroll"
				:itemHeight="itemHeight"
				:viewportHeight="viewportHeight"
				:buffer="buffer"
				@update:selectedRows="$emit('update:selectedRows', $event)"
				@update:selectAll="$emit('update:selectAll', $event)"
				@update:selectAllScope="$emit('update:selectAllScope', $event)"
				@update:unselectedRows="$emit('update:unselectedRows', $event)"
				@update:filter="$emit('update:filter', $event)"
			)
				template(#cell-_ganttActions="{ row }")
					.gantt-actions
						template(v-for="rowAction in rowActions" :key="rowAction.label")
							KButton(
								v-if="!rowAction.visible || rowAction.visible(row)"
								:type="rowAction.type || 'default'"
								size="small" 
								@click="rowAction.action(row)"
							) {{ rowAction.label }}
				template(#header-ganttTimeline)
					KGanttRuler(
						:startMs="globalDateRange.start"
						:endMs="globalDateRange.end"
						:mode="mode"
					)
				template(#cell-ganttTimeline="{ row }")
					KGanttTimeline(
						:row="row"
						:tasks="getTasksForRow(row)"
						:titleField="resolvedMapping.title ?? 'title'"
						:getTaskStyle="getTaskStyle"
						:startMs="globalDateRange.start"
						:endMs="globalDateRange.end"
						:editable="editable"
						:snapTo="snapTo"
						:mode="mode"
						:resourceTypeField="resourceTypeField"
						:resolvedMapping="resolvedMapping"
						:activeDrag="activeDragState && activeDragState.sourceRowId === row?.id ? activeDragState : null"
						@task-dragstart="onTaskDragStart($event, row)"
						@cell-mouseenter="onCellMouseEnter($event, row)"
						@task-click="onTaskClick"
						@task-dblclick="$emit('task-dblclick', $event)"
						@task-contextmenu="$emit('task-contextmenu', $event)"
						@task-rightclick="$emit('task-rightclick', $event)"
					)
</template>

<script lang="ts" setup>
import { computed, ref, onBeforeUnmount } from 'vue'
import KGanttRuler from './KGanttRuler.vue'
import KGanttTimeline from './KGanttTimeline.vue'
import type { ITreeViewColumn } from '#toolkit/components/KTreeView/KTreeView.logic'
import type { IKDatatableAction, IDataFilter } from '@katlux/providers'
import type { IGanttTask } from '#toolkit/components/KGantt/KGantt.logic'
import { getSnapMs, isTaskOverlapping, calculateGanttMinWidth } from '#toolkit/components/KGantt/KGantt.logic'

const props = defineProps<{
	dataProvider: any 
	columns: ITreeViewColumn[]
	treeColumnIndex?: number
	bulkActions?: IKDatatableAction[]
	rowActions?: IKDatatableAction[]
	
	globalDateRange: { start: number, end: number }
	totalDuration: number
	resolvedMapping: any
	getTasksForRow: (row: any) => IGanttTask[]
	getTaskStyle: (task: any) => any
	
	editable?: boolean
	snapTo?: string
	resourceTypeField?: string
	taskTypeField?: string

	selectedRows?: any[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: any[]
	filter?: IDataFilter | null
	cellSlots?: any
	headerSlots?: any

	endingPoint?: Date | string | number
	mode?: 'date' | 'numeric'
	inclusiveEndDate?: boolean

	virtualScroll?: boolean
	itemHeight?: number | ((row: any, index: number) => number)
	viewportHeight?: number
	buffer?: number

	moveTime?: (amount: number) => void
	zoom?: (factor: number) => void
}>()

const emit = defineEmits<{
	(e: 'update:task', payload: { task: IGanttTask; sourceRow: any; targetRow?: any }): void
	(e: 'task-change', payload: { task: IGanttTask; sourceRow: any; targetRow?: any }): void
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:unselectedRows', value: any[]): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'task-click', payload: { task: IGanttTask; row: any }): void
	(e: 'task-dblclick', payload: { task: IGanttTask; row: any }): void
	(e: 'task-contextmenu', payload: any): void
	(e: 'task-rightclick', payload: any): void
}>()

// ── Drag state (owned here so all rows can share it) ─────────────
interface ActiveDrag {
	taskId: string | number
	task: IGanttTask
	taskElement?: HTMLElement | null
	sourceRow: any
	sourceRowId: string | number
	currentHoverRow: any
	mode: 'move' | 'resize-left' | 'resize-right'
	startX: number
	startY: number
	wrapperWidth: number
	originalStartMs: number
	originalEndMs: number
	currentStartMs: number
	currentEndMs: number
}

const activeDragState = ref<ActiveDrag | null>(null)
const scrollContainer = ref<HTMLElement | null>(null)
const chartRef = ref<HTMLElement | null>(null)

// ── Drag to pan state ─────────────
const isDraggingGantt = ref(false)
let ganttDragStartX = 0

const onMouseDown = (e: MouseEvent) => {
	// Only initiate drag if left button and target is not a task bar or its resize handles
	if (e.button !== 0) return
	const target = e.target as HTMLElement
	if (target.closest('.gantt-bar')) return

	// MUST be inside the timeline cell to start panning
	if (!target.closest('[data-field="ganttTimeline"]')) return

	isDraggingGantt.value = true
	ganttDragStartX = e.clientX

	window.addEventListener('mousemove', onGanttMouseMove)
	window.addEventListener('mouseup', onGanttMouseUp)
}

const onGanttMouseMove = (e: MouseEvent) => {
	if (!isDraggingGantt.value) return
	e.preventDefault()
	
	const deltaX = e.clientX - ganttDragStartX
	ganttDragStartX = e.clientX

	if (scrollContainer.value) {
		const wrapperWidth = scrollContainer.value.clientWidth || 1000
		const viewportDuration = props.globalDateRange.end - props.globalDateRange.start
		const msPerPx = viewportDuration / wrapperWidth
		
		// If we drag mouse left (deltaX < 0), time moves forward (moveTime > 0)
		props.moveTime?.(-deltaX * msPerPx)
	}
}

const onGanttMouseUp = () => {
	isDraggingGantt.value = false
	window.removeEventListener('mousemove', onGanttMouseMove)
	window.removeEventListener('mouseup', onGanttMouseUp)
}

const onWheel = (e: WheelEvent) => {
	const viewportDuration = props.globalDateRange.end - props.globalDateRange.start

	if (e.ctrlKey) {
		// Ctrl + Scroll = Zoom
		e.preventDefault()
		const factor = e.deltaY > 0 ? -0.1 : 0.1
		props.zoom?.(factor)
	} else if (e.shiftKey) {
		// Shift + Scroll = Horizontal Move
		e.preventDefault()
		const direction = e.deltaY > 0 ? 1 : -1
		const delta = viewportDuration * 0.1 * direction
		props.moveTime?.(delta)
	}
	// Let normal scroll through for vertical scrolling
}

let wasDragging = false
let draggedTaskIdForClick: string | number | null = null
let captureClickTimer: ReturnType<typeof setTimeout> | null = null
let activeCaptureHandler: ((e: MouseEvent) => void) | null = null

const onTaskClick = (payload: { task: IGanttTask; row: any }) => {
	if (wasDragging && draggedTaskIdForClick !== null && payload.task?.id === draggedTaskIdForClick) return
	emit('task-click', payload)
}

function formatTaskDate(originalValue: any, ms: number, mode?: 'date' | 'numeric') {
	if (mode === 'numeric' || typeof originalValue === 'number') return ms
	if (originalValue instanceof Date) return new Date(ms)
	if (typeof originalValue === 'string') {
		if (/^\d{4}-\d{2}-\d{2}$/.test(originalValue)) {
			const d = new Date(ms)
			const year = d.getFullYear()
			const month = String(d.getMonth() + 1).padStart(2, '0')
			const day = String(d.getDate()).padStart(2, '0')
			return `${year}-${month}-${day}`
		}
		return new Date(ms).toISOString()
	}
	return ms
}

const onTaskDragStart = (
	{ event, task, rowId, mode, wrapperEl }: { event: MouseEvent; task: IGanttTask; rowId: any; mode: string; wrapperEl: HTMLElement | null },
	row: any
) => {
	wasDragging = false
	draggedTaskIdForClick = null
	if (!props.editable || event.button !== 0) { return }
	event.preventDefault()

	const wrapperRect = wrapperEl?.getBoundingClientRect()
	const wrapperWidth = wrapperRect?.width ?? 1000

	const startField = props.resolvedMapping?.startDate ?? 'startDate'
	const endField = props.resolvedMapping?.endDate ?? 'endDate'
	const originalStartMs = new Date(task[startField]).getTime()
	const originalEndMs = new Date(task[endField]).getTime()
	const taskElement = (event.target as HTMLElement)?.closest('.gantt-bar') as HTMLElement | null

	activeDragState.value = {
		taskId: task.id,
		task,
		taskElement,
		sourceRow: row,
		sourceRowId: row?.id,
		currentHoverRow: row,
		mode: mode as ActiveDrag['mode'],
		startX: event.clientX,
		startY: event.clientY,
		wrapperWidth,
		originalStartMs,
		originalEndMs,
		currentStartMs: originalStartMs,
		currentEndMs: originalEndMs
	}

	window.addEventListener('mousemove', onMouseMove)
	window.addEventListener('mouseup', onMouseUp)
}

const onCellMouseEnter = (rowId: any, row: any) => {
	if (!activeDragState.value) return
	// Track which row the mouse is hovering over during a move drag
	if (activeDragState.value.mode === 'move') {
		activeDragState.value.currentHoverRow = row
	}
}

const onMouseMove = (e: MouseEvent) => {
	if (!activeDragState.value) return

	const state = activeDragState.value
	const deltaX = e.clientX - state.startX
	const deltaY = e.clientY - state.startY
	if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) {
		wasDragging = true
	}
	const msPerPx = (props.globalDateRange.end - props.globalDateRange.start) / state.wrapperWidth
	const deltaMs = deltaX * msPerPx
	const snapMs = getSnapMs(props.snapTo || 'day')

	let newStart = state.originalStartMs
	let newEnd = state.originalEndMs

	if (state.mode === 'move') {
		const snappedDelta = Math.round(deltaMs / snapMs) * snapMs
		newStart = state.originalStartMs + snappedDelta
		newEnd = state.originalEndMs + snappedDelta
	} else if (state.mode === 'resize-left') {
		const snappedDelta = Math.round(deltaMs / snapMs) * snapMs
		newStart = Math.min(state.originalStartMs + snappedDelta, state.originalEndMs - snapMs)
	} else if (state.mode === 'resize-right') {
		const snappedDelta = Math.round(deltaMs / snapMs) * snapMs
		newEnd = Math.max(state.originalEndMs + snappedDelta, state.originalStartMs + snapMs)
	}

	state.currentStartMs = newStart
	state.currentEndMs = newEnd
}

const onMouseUp = () => {
	window.removeEventListener('mousemove', onMouseMove)
	window.removeEventListener('mouseup', onMouseUp)

	if (!activeDragState.value) { return }

	const state = activeDragState.value
	const startField = props.resolvedMapping?.startDate ?? 'startDate'
	const endField = props.resolvedMapping?.endDate ?? 'endDate'
	const tasksField = props.resolvedMapping?.tasksField ?? 'tasks'

	// If the task was not actually moved or resized, do not emit update:task
	const hasMoved = wasDragging ||
		state.currentStartMs !== state.originalStartMs ||
		state.currentEndMs !== state.originalEndMs ||
		(state.currentHoverRow && state.currentHoverRow !== state.sourceRow)

	if (hasMoved || wasDragging) {
		wasDragging = true
		draggedTaskIdForClick = state.taskId
		const draggedTaskId = state.taskId
		const draggedEl = state.taskElement
		const root = chartRef.value

		if (activeCaptureHandler && root) {
			root.removeEventListener('click', activeCaptureHandler, true)
			activeCaptureHandler = null
		}
		if (captureClickTimer) {
			clearTimeout(captureClickTimer)
			captureClickTimer = null
		}

		// Intercept and prevent the browser's subsequent click event in the capture phase
		// strictly on the Gantt root container, never on window
		const captureClick = (e: MouseEvent) => {
			const target = e.target as Element | null
			const bar = target?.closest?.('.gantt-bar')
			const isFromDraggedBar = Boolean(
				(draggedEl && (draggedEl === bar || (target && draggedEl.contains(target)))) ||
				(bar && draggedTaskId != null && bar.getAttribute('data-task-id') === String(draggedTaskId))
			)

			if (isFromDraggedBar) {
				e.stopPropagation()
				e.stopImmediatePropagation()
				e.preventDefault()
				root?.removeEventListener('click', captureClick, true)
				activeCaptureHandler = null
			}
		}

		if (root) {
			activeCaptureHandler = captureClick
			root.addEventListener('click', captureClick, true)
			captureClickTimer = setTimeout(() => {
				root.removeEventListener('click', captureClick, true)
				if (activeCaptureHandler === captureClick) {
					activeCaptureHandler = null
				}
				captureClickTimer = null
				wasDragging = false
				draggedTaskIdForClick = null
			}, 100)
		} else {
			wasDragging = false
			draggedTaskIdForClick = null
		}
	}

	if (!hasMoved) {
		activeDragState.value = null
		return
	}

	const updatedTask = {
		...state.task,
		[startField]: formatTaskDate(state.task[startField], state.currentStartMs, props.mode),
		[endField]: formatTaskDate(state.task[endField], state.currentEndMs, props.mode)
	}

	let targetRow = state.sourceRow

	// Check if the task was moved to a different row
	if (state.mode === 'move' && state.currentHoverRow !== state.sourceRow) {
		const hoverRow = state.currentHoverRow

		// Enforce resource type compatibility
		const resourceTypeField = props.resourceTypeField || 'type'
		const taskTypeField = props.resolvedMapping?.taskTypeField || 'type'
		const taskType = state.task[taskTypeField]

		if (resourceTypeField) {
			const myType = state.sourceRow?.[resourceTypeField]
			const theirType = hoverRow?.[resourceTypeField]

			// If task has a specific type, it MUST match the target resource type
			if (taskType && theirType && taskType !== theirType) {
				activeDragState.value = null
				return
			}

			// Original logic: if source resource has a type, target must match (if resourceTypeField is set)
			// This covers the case where the task doesn't have a type, but we still want to keep it within the same resource group
			if (myType && theirType && myType !== theirType) {
				activeDragState.value = null
				return
			}
		}

		targetRow = hoverRow
	}

	// Overlap check on target row (excluding the task itself)
	const targetTasks: IGanttTask[] = targetRow === state.sourceRow
		? props.getTasksForRow(targetRow)
		: (targetRow?.[tasksField] || [])

	const overlapping = isTaskOverlapping(
		updatedTask,
		targetTasks,
		startField,
		endField,
		props.inclusiveEndDate ?? (props.mode === 'date')
	)

	if (overlapping) {
		activeDragState.value = null
		return
	}

	const emitPayload = {
		task: updatedTask,
		sourceRow: state.sourceRow,
		targetRow: targetRow !== state.sourceRow ? targetRow : undefined
	}

	emit('update:task', emitPayload)
	emit('task-change', emitPayload)

	activeDragState.value = null
}

onBeforeUnmount(() => {
	if (typeof window !== 'undefined') {
		window.removeEventListener('mousemove', onMouseMove)
		window.removeEventListener('mouseup', onMouseUp)
		window.removeEventListener('mousemove', onGanttMouseMove)
		window.removeEventListener('mouseup', onGanttMouseUp)
	}
	if (activeCaptureHandler && chartRef.value) {
		chartRef.value.removeEventListener('click', activeCaptureHandler, true)
		activeCaptureHandler = null
	}
	if (captureClickTimer) {
		clearTimeout(captureClickTimer)
		captureClickTimer = null
	}
})

const ganttColumns = computed(() => {
	const cols = props.columns.map(col => ({ ...col, width: col.width ?? '1%' }))
	
	cols.push({ 
		field: 'ganttTimeline', 
		header: 'Timeline',
		width: calculateGanttMinWidth(props.globalDateRange.start, props.globalDateRange.end, 80, props.mode)
	})
	
	if (props.rowActions && props.rowActions.length > 0) {
		cols.push({
			field: '_ganttActions',
			header: 'Actions',
			width: '1%'
		})
	}
	
	return cols
})

</script>

<style lang="scss" scoped>
.KGantt {
	width: 100%;
	height: 100%;
	overflow: hidden;
	display: flex;
	flex-direction: column;

	&__scroll-container {
		flex: 1;
		width: 100%;
		overflow-x: auto;
		overflow-y: auto;
		cursor: grab;
		
		&:active {
			cursor: grabbing;
		}
	}

	&.is-virtual-scroll {
		.KGantt__scroll-container {
			overflow-y: hidden;
		}
	}

	&__inner {
		min-width: 100%;
	}

	:deep(th[data-field="ganttTimeline"]),
	:deep(td[data-field="ganttTimeline"]) {
		padding: 0;
		width: 100% !important;
	}

	.gantt-actions {
		display: flex;
		gap: 8px;
		justify-content: flex-end;
		white-space: nowrap;
	}
}
</style>
