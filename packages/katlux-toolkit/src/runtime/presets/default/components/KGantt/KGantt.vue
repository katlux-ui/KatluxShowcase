<template lang="pug">
.KGantt(:class="{ 'is-virtual-scroll': virtualScroll }")
	.KGantt__scroll-container(
		ref="scrollContainer"
		tabindex="0"
		@wheel="onWheel"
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
						@timeline-panstart="onTimelinePanStart"
						@task-dragstart="onTaskDragStart($event, row)"
						@cell-mouseenter="onCellMouseEnter($event, row)"
						@task-click="onTaskClick"
						@task-dblclick="$emit('task-dblclick', $event)"
						@task-contextmenu="$emit('task-contextmenu', $event)"
						@task-rightclick="$emit('task-rightclick', $event)"
					)
</template>

<script lang="ts" setup>
import { computed, ref, onBeforeUnmount, type Component, type Slot } from 'vue'
import KGanttRuler from './KGanttRuler.vue'
import KGanttTimeline from './KGanttTimeline.vue'
import type { ITreeViewColumn } from '#toolkit/components/KTreeView/KTreeView.logic'
import type { ADataProvider, IKDatatableAction, IDataFilter, ITreeDataProvider, TDataRow, TTreeRow } from '@katlux/providers'
import type { IGanttTask, IGanttTaskMapping } from '#toolkit/components/KGantt/KGantt.logic'
import { getSnapMs, isTaskOverlapping, calculateGanttMinWidth } from '#toolkit/components/KGantt/KGantt.logic'

const props = defineProps<{
	dataProvider: ADataProvider & Partial<ITreeDataProvider>
	columns: ITreeViewColumn[]
	treeColumnIndex?: number
	bulkActions?: IKDatatableAction[]
	rowActions?: IKDatatableAction[]
	
	globalDateRange: { start: number, end: number }
	totalDuration: number
	resolvedMapping: IGanttTaskMapping
	getTasksForRow: (row: TTreeRow | null | undefined) => IGanttTask[]
	getTaskStyle: (task: Partial<IGanttTask>) => Record<string, string>
	
	editable?: boolean
	snapTo?: string
	resourceTypeField?: string
	taskTypeField?: string

	selectedRows?: TDataRow[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: TDataRow[]
	filter?: IDataFilter | null
	cellSlots?: Record<string, Slot | Component | undefined>
	headerSlots?: Record<string, Slot | Component | undefined>

	startingPoint?: Date | string | number
	endingPoint?: Date | string | number
	mode?: 'date' | 'numeric'
	inclusiveEndDate?: boolean

	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
	viewportHeight?: number
	buffer?: number

	moveTime?: (amount: number) => void
	zoom?: (factor: number) => void
}>()

const emit = defineEmits<{
	(e: 'update:task', payload: { task: IGanttTask; sourceRow: TTreeRow | null | undefined; targetRow?: TTreeRow | null }): void
	(e: 'update:selectedRows' | 'update:unselectedRows', value: TDataRow[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'task-click' | 'task-dblclick', payload: { task: IGanttTask; row: TTreeRow | null | undefined }): void
	(e: 'task-contextmenu' | 'task-rightclick', payload: { event: MouseEvent; task: IGanttTask; row: TTreeRow | null | undefined; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean; clientX: number; clientY: number }): void
}>()

// ── Drag state (owned here so all rows can share it) ─────────────
interface ActiveDrag {
	taskId: string | number
	task: IGanttTask
	sourceRow: TTreeRow | null | undefined
	sourceRowId: string | number | undefined
	currentHoverRow: TTreeRow | null | undefined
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
const scrollContainer = ref<{ clientWidth?: number } | null>(null)

// ── Drag to pan state ─────────────
const isDraggingGantt = ref(false)
let ganttDragStartX = 0

const onTimelinePanStart = (e: MouseEvent) => {
	if (e.button !== 0) return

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

const onTaskClick = (payload: { task: IGanttTask; row: TTreeRow | null | undefined; event?: MouseEvent }) => {
	if (wasDragging && draggedTaskIdForClick !== null && payload.task?.id === draggedTaskIdForClick) {
		payload.event?.preventDefault()
		if (captureClickTimer) {
			clearTimeout(captureClickTimer)
			captureClickTimer = null
		}
		wasDragging = false
		draggedTaskIdForClick = null
		return
	}
	emit('task-click', { task: payload.task, row: payload.row })
}

function formatTaskDate(originalValue: unknown, ms: number, mode?: 'date' | 'numeric') {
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
	{ event, task, rowId: _rowId, mode, wrapperWidth }: { event: MouseEvent; task: IGanttTask; rowId: string | number | undefined; mode: string; wrapperWidth: number },
	row: TTreeRow | null | undefined
) => {
	wasDragging = false
	draggedTaskIdForClick = null
	if (!props.editable || event.button !== 0) { return }
	event.preventDefault()

	const startField = props.resolvedMapping?.startDate ?? 'startDate'
	const endField = props.resolvedMapping?.endDate ?? 'endDate'
	const originalStartMs = new Date(task[startField] as string | number | Date).getTime()
	const originalEndMs = new Date(task[endField] as string | number | Date).getTime()

	activeDragState.value = {
		taskId: task.id,
		task,
		sourceRow: row,
		sourceRowId: row?.id,
		currentHoverRow: row,
		mode: mode as ActiveDrag['mode'],
		startX: event.clientX,
		startY: event.clientY,
		wrapperWidth: wrapperWidth || 1000,
		originalStartMs,
		originalEndMs,
		currentStartMs: originalStartMs,
		currentEndMs: originalEndMs
	}

	window.addEventListener('mousemove', onMouseMove)
	window.addEventListener('mouseup', onMouseUp)
}

const onCellMouseEnter = (_rowId: string | number | undefined, row: TTreeRow | null | undefined) => {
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
		if (captureClickTimer) {
			clearTimeout(captureClickTimer)
			captureClickTimer = null
		}
		captureClickTimer = setTimeout(() => {
			captureClickTimer = null
			wasDragging = false
			draggedTaskIdForClick = null
		}, 100)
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
		: ((targetRow?.[tasksField] as IGanttTask[] | undefined) || [])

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

	activeDragState.value = null
}

onBeforeUnmount(() => {
	if (typeof window !== 'undefined') {
		window.removeEventListener('mousemove', onMouseMove)
		window.removeEventListener('mouseup', onMouseUp)
		window.removeEventListener('mousemove', onGanttMouseMove)
		window.removeEventListener('mouseup', onGanttMouseUp)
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
