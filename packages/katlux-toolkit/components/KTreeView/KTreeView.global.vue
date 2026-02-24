<script lang="ts" setup>
import { computed } from 'vue'
import { useUITreeViewLogic, KTreeViewDefaultProps, type KTreeViewProps } from './KTreeView.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import KTreeViewDefault from '@katlux/toolkit/templates/default/components/KTreeView/KTreeView.vue'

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

// Dynamically load the template component
const templateComponent = useTemplateComponent('KTreeView', KTreeViewDefault)

// Prepare props to pass to template component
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
component(:is="templateComponent" v-bind="templateProps")
</template>

<style lang="scss" scoped>
.KTreeView {
	width: 100%;
}
</style>
