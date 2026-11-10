<script lang="ts" setup>
import { computed, useSlots } from 'vue'
import { useKTreeViewLogic, KTreeViewDefaultProps, type KTreeViewProps } from './KTreeView.logic'
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'
import KTreeViewDefault from '#toolkit/presets/default/components/KTreeView/KTreeView.vue'

import type { IDataFilter } from '@katlux/providers'

const props = defineProps(KTreeViewDefaultProps)

const emit = defineEmits<{
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:unselectedRows', value: any[]): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'update:expandedNodes', value: any): void
	(e: 'node-toggle', nodeId: string | number): void
}>()

const {
	visibleRows,
	expandedNodes,
	selectedRows,
	selectAll,
	selectAllScope,
	unselectedRows,
	showCheckboxes,
	toggleNode,
	toggleRowSelection,
	toggleSelectAll,
	isRowSelected
} = useKTreeViewLogic(props as KTreeViewProps, emit)

const presetComponent = usePresetComponent('KTreeView', KTreeViewDefault)

// Capture external slots from parent (e.g. #cell-ganttTimeline from KGantt)
// KTreeView.vue preset handles the tree column slot natively via dynamic v-slot.
const slots = useSlots()

// Build field → header label map to pass to KDatatable
const columnHeaders = computed(() => {
	const map: Record<string, string> = {}
	;(props.columns as any[]).forEach((col: any) => {
		if (col.field && col.header) map[col.field] = col.header
	})
	return map
})

// Build field → width map to pass to KDatatable
const columnWidths = computed(() => {
	const map: Record<string, string> = {}
	;(props.columns as any[]).forEach((col: any) => {
		if (col.field && col.width) map[col.field] = col.width
	})
	return Object.keys(map).length ? map : undefined
})

const mergedCellSlots = computed(() => {
	return {
		...slots,
		...((props as any).cellSlots || {})
	}
})

const templateProps = computed(() => ({
	dataProvider: props.dataProvider,
	columns: props.columns,
	treeColumnIndex: props.treeColumnIndex,
	bulkActions: props.bulkActions,
	rowActions: props.rowActions,
	showCheckboxes: showCheckboxes.value,
	selectedRows: selectedRows.value,
	selectAll: selectAll.value,
	selectAllScope: selectAllScope.value,
	unselectedRows: unselectedRows.value,
	filter: props.filter,
	expandedNodes: expandedNodes.value,
	toggleNode,
	toggleRowSelection,
	toggleSelectAll,
	isRowSelected,
	cellSlots: mergedCellSlots.value,
	columnHeaders: columnHeaders.value,
	columnWidths: columnWidths.value,
	headerSlots: (props as any).headerSlots || undefined,
	virtualScroll: props.virtualScroll,
	itemHeight: props.itemHeight,
	viewportHeight: props.viewportHeight,
	buffer: props.buffer
}))

const onUpdateSelectedRows = (val: any[]) => {
	selectedRows.value = val
	emit('update:selectedRows', val)
}

const onUpdateSelectAll = (val: boolean) => {
	selectAll.value = val
	emit('update:selectAll', val)
}

const onUpdateSelectAllScope = (val: 'page' | 'dataset') => {
	emit('update:selectAllScope', val)
}

const onUpdateUnselectedRows = (val: any[]) => {
	unselectedRows.value = val
	emit('update:unselectedRows', val)
}

const onUpdateFilter = (val: any) => {
	emit('update:filter', val)
}

const onToggleNode = (nodeId: string | number) => {
	toggleNode(nodeId)
}
</script>

<template lang="pug">
component(
	:is="presetComponent"
	v-bind="templateProps"
	@update:selectedRows="onUpdateSelectedRows"
	@update:selectAll="onUpdateSelectAll"
	@update:selectAllScope="onUpdateSelectAllScope"
	@update:unselectedRows="onUpdateUnselectedRows"
	@update:filter="onUpdateFilter"
)
</template>

<style lang="scss" scoped>
.KTreeView {
	width: 100%;
}
</style>
