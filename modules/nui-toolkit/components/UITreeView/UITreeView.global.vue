<script lang="ts" setup>
import { computed } from 'vue'
import { useUITreeViewLogic, UITreeViewDefaultProps, type UITreeViewProps } from './UITreeView.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import UITreeViewDefault from '@nui/toolkit/templates/default/components/UITreeView/UITreeView.vue'

const props = defineProps(UITreeViewDefaultProps)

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
} = useUITreeViewLogic(props as UITreeViewProps)

// Dynamically load the template component
const templateComponent = useTemplateComponent('UITreeView', UITreeViewDefault)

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
.UITreeView {
	width: 100%;
}
</style>
