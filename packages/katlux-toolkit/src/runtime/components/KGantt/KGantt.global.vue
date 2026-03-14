<script lang="ts" setup>
import { computed } from 'vue'
import { useUIGanttLogic, KGanttDefaultProps, type KGanttProps } from './KGantt.logic'
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'
import KGanttDefault from '#toolkit/presets/default/components/KGantt/KGantt.vue'

const props = defineProps(KGanttDefaultProps)

const {
	globalDateRange,
	totalDuration,
	resolvedMapping,
	getTasksForRow,
	getTaskStyle
} = useUIGanttLogic(props as KGanttProps)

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
	mode: props.mode
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
</template>
