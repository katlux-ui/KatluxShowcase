<script lang="ts" setup>
import { computed, useSlots } from 'vue'
import { useKGanttLogic, KGanttDefaultProps, type KGanttProps } from './KGantt.logic'
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'
import { createLegacyEventEmitter } from '#toolkit/utils/deprecation'
import KGanttDefault from '#toolkit/presets/default/components/KGantt/KGantt.vue'

const props = defineProps(KGanttDefaultProps)

const {
	globalDateRange,
	totalDuration,
	resolvedMapping,
	getTasksForRow,
	getTaskStyle,
	moveTime: moveTimeLogic,
	zoom: zoomLogic,
	selectedRows,
	selectAll,
	selectAllScope,
	unselectedRows
} = useKGanttLogic(props as KGanttProps)

const emit = defineEmits([
	'update:startingPoint',
	'update:endingPoint',
	'update:task',
	'task-change',
	'update:selectedRows',
	'update:selectAll',
	'update:selectAllScope',
	'update:unselectedRows',
	'update:filter',
	'task-click',
	'task-dblclick',
	'task-contextmenu',
	'task-rightclick'
])

const emitWithLegacy = createLegacyEventEmitter('KGantt', emit)
const onUpdateTask = (payload: any) => {
	emitWithLegacy('update:task', ['task-change'], payload)
}

const moveTime = (amount: number) => {
	const result = moveTimeLogic(amount, props.startingPoint, props.endingPoint)
	if (result) {
		emit('update:startingPoint', result.startingPoint)
		emit('update:endingPoint', result.endingPoint)
	}
}

const zoom = (factor: number) => {
	const result = zoomLogic(factor, props.startingPoint, props.endingPoint)
	if (result) {
		emit('update:startingPoint', result.startingPoint)
		emit('update:endingPoint', result.endingPoint)
	}
}

defineExpose({
	moveTime,
	zoom
})

const slots = useSlots()
const presetComponent = usePresetComponent('KGantt', KGanttDefault)

const templateProps = computed(() => ({
	dataProvider: props.dataProvider,
	columns: props.columns,
	treeColumnIndex: props.treeColumnIndex,
	bulkActions: props.bulkActions,
	rowActions: props.rowActions,
	
	globalDateRange: globalDateRange.value,
	totalDuration: totalDuration.value,
	resolvedMapping: resolvedMapping.value,
	getTasksForRow,
	getTaskStyle,
	editable: props.editable,
	snapTo: props.snapTo,
	resourceTypeField: props.resourceTypeField,
	taskTypeField: props.taskTypeField,
	startingPoint: props.startingPoint,
	endingPoint: props.endingPoint,
	mode: props.mode,
	inclusiveEndDate: props.inclusiveEndDate,
	moveTime,
	zoom,
	selectedRows: selectedRows.value,
	selectAll: selectAll.value,
	selectAllScope: selectAllScope.value,
	unselectedRows: unselectedRows.value,
	filter: (props as any).filter,
	cellSlots: { ...slots, ...((props as any).cellSlots || {}) },
	virtualScroll: props.virtualScroll,
	itemHeight: props.itemHeight,
	viewportHeight: props.viewportHeight,
	buffer: props.buffer
}))
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps" 
	@update:task="onUpdateTask"
	@update:selectedRows="$emit('update:selectedRows', $event)"
	@update:selectAll="$emit('update:selectAll', $event)"
	@update:selectAllScope="$emit('update:selectAllScope', $event)"
	@update:unselectedRows="$emit('update:unselectedRows', $event)"
	@update:filter="$emit('update:filter', $event)"
	@task-click="$emit('task-click', $event)"
	@task-dblclick="$emit('task-dblclick', $event)"
	@task-contextmenu="$emit('task-contextmenu', $event)"
	@task-rightclick="$emit('task-rightclick', $event)"
)
</template>
