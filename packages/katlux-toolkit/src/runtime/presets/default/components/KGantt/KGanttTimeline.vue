<template lang="pug">
.gantt-cell(
	:data-row-id="row?.id ?? ''"
	@mouseenter="onCellMouseEnter"
)
	.gantt-bar-wrapper(ref="wrapperRef")
		//- Month grid lines behind bars
		.gantt-grid-line(
			v-for="marker in gridMarkers"
			:key="marker.label"
			:style="{ left: marker.position + '%' }"
		)
		//- Task bars
		.gantt-bar(
			v-for="task in displayTasks"
			:key="task.id"
			:style="getBarStyle(task)"
			:title="task[titleField] || ''"
			:class="{ 'is-dragging': isDraggingThisTask(task.id) }"
			@mousedown="editable ? $emit('task-dragstart', { event: $event, task, rowId: row?.id, mode: 'move', wrapperEl: wrapperRef }) : null"
		)
			.gantt-resize-handle.left(
				v-if="editable"
				@mousedown.stop="$emit('task-dragstart', { event: $event, task, rowId: row?.id, mode: 'resize-left', wrapperEl: wrapperRef })"
			)
			span.gantt-title {{ task[titleField] || '' }}
			.gantt-resize-handle.right(
				v-if="editable"
				@mousedown.stop="$emit('task-dragstart', { event: $event, task, rowId: row?.id, mode: 'resize-right', wrapperEl: wrapperRef })"
			)
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { getSnapMs, type IGanttTask } from '../../../../components/KGantt/KGantt.logic'

const props = defineProps<{
	row?: any
	tasks: IGanttTask[]
	titleField: string
	getTaskStyle: (task: any) => any
	startMs: number
	endMs: number
	editable?: boolean
	snapTo?: string
	resourceTypeField?: string
	resolvedMapping?: any
	// Global drag state provided from KGantt parent
	activeDrag?: {
		taskId: string | number
		currentStartMs: number
		currentEndMs: number
		sourceRowId: string | number
	} | null
}>()

const emit = defineEmits<{
	(e: 'task-dragstart', payload: { event: MouseEvent; task: IGanttTask; rowId: any; mode: string; wrapperEl: HTMLElement | null }): void
	(e: 'cell-mouseenter', rowId: any): void
}>()

const wrapperRef = ref<HTMLElement | null>(null)

const onCellMouseEnter = () => {
	emit('cell-mouseenter', props.row?.id)
}

const isDraggingThisTask = (taskId: string | number): boolean => {
	return props.activeDrag?.taskId === taskId
}

// Shows live-updated position during drag
const displayTasks = computed(() => {
	if (!props.activeDrag || !props.resolvedMapping) return props.tasks
	const drag = props.activeDrag
	return props.tasks.map(t => {
		if (t.id === drag.taskId) {
			return {
				...t,
				[props.resolvedMapping.startDate]: drag.currentStartMs,
				[props.resolvedMapping.endDate]: drag.currentEndMs
			}
		}
		return t
	})
})

// Use parent getTaskStyle but pass live task data
const getBarStyle = (task: any) => props.getTaskStyle(task)

interface IGridMarker {
	label: string
	position: number // percent 0-100
}

const gridMarkers = computed((): IGridMarker[] => {
	const { startMs, endMs } = props
	const duration = endMs - startMs
	if (duration <= 0) return []

	const result: IGridMarker[] = []
	const durationDays = duration / (1000 * 60 * 60 * 24)
	const d = new Date(startMs)
	d.setHours(0, 0, 0, 0)
	
	let stepUnit: 'day' | 'week' | 'month' = 'month'
	if (durationDays <= 31) {
		stepUnit = 'day'
	} else if (durationDays <= 180) {
		stepUnit = 'week'
		d.setDate(d.getDate() - d.getDay()) // Start of week (Sunday)
	} else {
		stepUnit = 'month'
		d.setDate(1)
	}

	while (d.getTime() < endMs) {
		const pct = ((d.getTime() - startMs) / duration) * 100
		if (pct <= 100) {
			let label = ''
			if (stepUnit === 'day') {
				label = d.toLocaleDateString('en', { month: 'short', day: 'numeric' })
			} else if (stepUnit === 'week') {
				label = d.toLocaleDateString('en', { month: 'short', day: 'numeric' })
			} else {
				label = d.toLocaleDateString('en', { month: 'short', year: '2-digit' })
			}

			result.push({
				label,
				position: Math.max(0, pct)
			})
		}
		
		if (stepUnit === 'day') {
			d.setDate(d.getDate() + 1)
		} else if (stepUnit === 'week') {
			d.setDate(d.getDate() + 7)
		} else {
			d.setMonth(d.getMonth() + 1)
		}
	}
	return result
})
</script>

<style lang="scss" scoped>
.gantt-cell {
	width: 100%;
	height: 100%;
	min-height: 36px;
	display: flex;
	align-items: center;
	padding: 4px 0;
}

.gantt-bar-wrapper {
	position: relative;
	width: 100%;
	height: 28px;
	border-radius: 4px;
	background-color: var(--surface-ground, #f1f5f9);
}

.gantt-grid-line {
	position: absolute;
	top: 0;
	bottom: 0;
	width: 1px;
	background: var(--border-color, #e2e8f0);
	z-index: 0;
}

.gantt-bar {
	position: absolute;
	top: 3px;
	bottom: 3px;
	border-radius: 4px;
	display: flex;
	align-items: center;
	padding: 0px;
	white-space: nowrap;
	overflow: hidden;
	box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
	z-index: 1;
	cursor: grab;
	user-select: none;

	&.is-dragging {
		opacity: 0.8;
		z-index: 50;
		cursor: grabbing;
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
	}

	&:hover {
		filter: brightness(1.1);
		z-index: 2;
	}

	.gantt-resize-handle {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 8px;
		cursor: ew-resize;
		z-index: 3;
		
		&:hover {
			background: rgba(255, 255, 255, 0.3);
		}
		
		&.left {
			left: 0;
		}
		&.right {
			right: 0;
		}
	}

	.gantt-title {
		color: #fff;
		font-size: 0.72rem;
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		user-select: none;
		pointer-events: none;
		padding: 0px 8px;
	}
}
</style>
