<script lang="ts" setup>
import { computed, useSlots } from 'vue'
import { useKTreeViewLogic, KTreeViewDefaultProps, type ITreeViewColumn, type KTreeViewProps, type KTreeViewEmits } from './KTreeView.logic'
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'
import KTreeViewDefault from '#toolkit/presets/default/components/KTreeView/KTreeView.vue'

import type { IDataFilter, TDataRow } from '@katlux/providers'

const props = defineProps(KTreeViewDefaultProps)

const emit = defineEmits<KTreeViewEmits>()

const {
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
	;(props.columns as ITreeViewColumn[]).forEach((col: ITreeViewColumn) => {
		if (col.field && col.header) map[col.field] = col.header
	})
	return map
})

// Build field → width map to pass to KDatatable
const columnWidths = computed(() => {
	const map: Record<string, string> = {}
	;(props.columns as ITreeViewColumn[]).forEach((col: ITreeViewColumn) => {
		if (col.field && col.width) map[col.field] = col.width
	})
	return Object.keys(map).length ? map : undefined
})

const mergedCellSlots = computed(() => {
	return {
		...slots,
		...(props.cellSlots || {})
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
	headerSlots: props.headerSlots || undefined,
	virtualScroll: props.virtualScroll,
	itemHeight: props.itemHeight,
	viewportHeight: props.viewportHeight,
	buffer: props.buffer
}))

const onUpdateSelectedRows = (val: TDataRow[]) => {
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

const onUpdateUnselectedRows = (val: TDataRow[]) => {
	unselectedRows.value = val
	emit('update:unselectedRows', val)
}

const onUpdateFilter = (val: IDataFilter | null) => {
	emit('update:filter', val)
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
