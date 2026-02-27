<script lang="ts" setup>
import { computed } from 'vue'
import { useUITreeViewLogic, KTreeViewDefaultProps, type KTreeViewProps } from './KTreeView.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import KTreeViewDefault from '@katlux/toolkit/presets/default/components/KTreeView/KTreeView.vue'

const props = defineProps(KTreeViewDefaultProps)

// Use the logic composable
const {
	visibleRows,
	expandedNodes,
	selectedRows,
	selectAll,
	showCheckboxes,
	toggleNode,
	toggleRowSelection,
	toggleSelectAll,
	isRowSelected
} = useUITreeViewLogic(props as KTreeViewProps)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KTreeView', KTreeViewDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	dataProvider: props.dataProvider,
	columns: props.columns,
	visibleRows: visibleRows.value,
	treeColumnIndex: props.treeColumnIndex,
	bulkActions: props.bulkActions,
	rowActions: props.rowActions,
	showCheckboxes: showCheckboxes.value,
	selectedRows: selectedRows.value,
	selectAll: selectAll.value,
	expandedNodes: expandedNodes.value, // This comes from DataProvider now
	toggleNode,
	toggleRowSelection,
	toggleSelectAll,
	isRowSelected
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
</template>

<style lang="scss" scoped>
.KTreeView {
	width: 100%;
}
</style>
