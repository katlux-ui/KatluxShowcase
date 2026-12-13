<template lang="pug">
.gantt-cell(
	:data-row-id="row?.id ?? ''"
	@mouseenter="onCellMouseEnter"
	@mousedown.left="emit('timeline-panstart', $event)"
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
			:data-task-id="task.id"
			:style="getBarStyle(task)"
			:title="task[titleField] || ''"
			:class="[{ 'is-dragging': isDraggingThisTask(task.id) }, 'gantt-bar--' + getTaskAppearance(task)]"
			@mousedown.left.stop="onBarMouseDown($event, task, 'move')"
			@click.left.stop="emit('task-click', { task, row, event: $event })"
			@dblclick.left.stop="$emit('task-dblclick', { task, row })"
			@contextmenu.stop="onContextMenu($event, task)"
		)
			.gantt-resize-handle.left(
				v-if="editable"
				@mousedown.left.stop="onBarMouseDown($event, task, 'resize-left')"
				@click.stop
			)
			span.gantt-title {{ task[titleField] || '' }}
			.gantt-resize-handle.right(
				v-if="editable"
				@mousedown.left.stop="onBarMouseDown($event, task, 'resize-right')"
				@click.stop
			)
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import type { TTreeRow } from '@katlux/providers'
import type { IGanttTaskMapping } from '@katlux/toolkit/types'
import { type IGanttTask, getGanttMarkers } from '#toolkit/components/KGantt/KGantt.logic'

const props = defineProps<{
	row?: TTreeRow | null
	tasks: IGanttTask[]
	titleField: string
	getTaskStyle: (task: Partial<IGanttTask>) => Record<string, string>
	startMs: number
	endMs: number
	editable?: boolean
	snapTo?: string
	resourceTypeField?: string
	resolvedMapping?: IGanttTaskMapping
	// Global drag state provided from KGantt parent
	activeDrag?: {
		taskId: string | number
		currentStartMs: number
		currentEndMs: number
		sourceRowId?: string | number
	} | null
	mode?: 'date' | 'numeric'
}>()

const emit = defineEmits<{
	(e: 'timeline-panstart', event: MouseEvent): void
	(e: 'task-dragstart', payload: { event: MouseEvent; task: IGanttTask; rowId: string | number | undefined; mode: string; wrapperWidth: number }): void
	(e: 'cell-mouseenter', rowId: string | number | undefined): void
	(e: 'task-click', payload: { task: IGanttTask; row: TTreeRow | null | undefined; event?: MouseEvent }): void
	(e: 'task-dblclick', payload: { task: IGanttTask; row: TTreeRow | null | undefined }): void
	(e: 'task-contextmenu' | 'task-rightclick', payload: { event: MouseEvent; task: IGanttTask; row: TTreeRow | null | undefined; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean; clientX: number; clientY: number }): void
}>()

const wrapperRef = ref<{ clientWidth?: number; getBoundingClientRect?: () => { width: number } } | null>(null)

const onBarMouseDown = (event: MouseEvent, task: IGanttTask, mode: 'move' | 'resize-left' | 'resize-right') => {
	if (!props.editable) return
	const wrapperWidth = wrapperRef.value?.getBoundingClientRect?.().width || wrapperRef.value?.clientWidth || 1000
	emit('task-dragstart', {
		event,
		task,
		rowId: props.row?.id,
		mode,
		wrapperWidth
	})
}

const onContextMenu = (event: MouseEvent, task: IGanttTask) => {
	const payload = {
		event,
		task,
		row: props.row,
		ctrlKey: event.ctrlKey,
		shiftKey: event.shiftKey,
		altKey: event.altKey,
		metaKey: event.metaKey,
		clientX: event.clientX,
		clientY: event.clientY
	}
	emit('task-contextmenu', payload)
	emit('task-rightclick', payload)
}

const onCellMouseEnter = () => {
	emit('cell-mouseenter', props.row?.id)
}

const isDraggingThisTask = (taskId: string | number): boolean => {
	return props.activeDrag?.taskId === taskId
}

// Shows live-updated position during drag
const displayTasks = computed(() => {
	const mapping = props.resolvedMapping
	if (!props.activeDrag || !mapping) return props.tasks
	const drag = props.activeDrag
	const startField = mapping.startDate ?? 'startDate'
	const endField = mapping.endDate ?? 'endDate'
	return props.tasks.map(t => {
		if (t.id === drag.taskId) {
			return {
				...t,
				[startField]: drag.currentStartMs,
				[endField]: drag.currentEndMs
			}
		}
		return t
	})
})

const getTaskAppearance = (task: IGanttTask) => {
	const field = props.resolvedMapping?.appearanceField || 'appearance'
	return String(task[field] || 'filled')
}

// Use parent getTaskStyle but pass live task data
const getBarStyle = (task: IGanttTask) => props.getTaskStyle(task)

const gridMarkers = computed(() => getGanttMarkers(props.startMs, props.endMs, props.mode))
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
	background-color: var(--neutral-200);
}

.gantt-grid-line {
	position: absolute;
	top: 0;
	bottom: 0;
	width: 1px;
	background: var(--border-color-light);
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
	transition: filter 0.2s;

	&--filled {
		background-color: var(--task-color);
		.gantt-title { color: #fff; }
	}

	&--bordered {
		background-color: var(--panel-bg-default);
		border: 1px solid var(--task-color);
		.gantt-title { color: var(--font-color-primary); }
	}

	&--dashed {
		background-color: var(--panel-bg-default);
		border: 1px dashed var(--task-color);
		.gantt-title { color: var(--font-color-primary); }
	}

	&--shaded {
		background: repeating-linear-gradient(
			45deg,
			color-mix(in srgb, var(--task-color), transparent 80%),
			color-mix(in srgb, var(--task-color), transparent 80%) 8px,
			var(--panel-bg-default) 8px,
			var(--panel-bg-default) 16px
		);
		border: 1px solid var(--task-color);
		.gantt-title { 
			color: var(--font-color-primary); 
			background: var(--panel-bg-default);
			border-radius: 2px;
		}
	}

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
		font-size: 0.72rem;
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		user-select: none;
		pointer-events: none;
		padding: 0px 8px;
	}
}
</style>
