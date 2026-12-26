<script lang="ts" setup>
import { useKDataIteratorLogic, type KDataIteratorProps, type KDataIteratorEmits } from './KDataIterator.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots } from 'vue'
import KDataIteratorDefault from '../../presets/default/components/KDataIterator/KDataIterator.vue'

const props = withDefaults(defineProps<KDataIteratorProps>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
	loading: false,
	search: '',
	pageSize: undefined,
	itemsPerPage: undefined,
	currentPage: undefined,
	page: undefined,
	filter: undefined,
	selectedRows: undefined,
	selectAll: undefined,
	selectAllScope: undefined,
	unselectedRows: undefined,
	virtualScroll: false,
	itemHeight: 60,
	gap: 10,
	viewportHeight: 500,
	buffer: 5,
	urlPageParam: undefined,
	layout: 'list',
	columns: 3,
	showLayoutToggle: false
})

const emit = defineEmits<KDataIteratorEmits>()

const {
	selectedRows,
	selectAll,
	selectAllScope,
	unselectedRows,
	activeLayout,
	activeColumns,
	currentPage,
	pageSize,
	effectivePageSize,
	pageRows,
	iteratorItems,
	inMemoryDatasetRows,
	displayRows,
	startIndex,
	topSpacerHeight,
	bottomSpacerHeight,
	containerCssVars,
	rowIdKey,
	getRowKey,
	isRowSelected,
	isRowIndeterminate,
	isAllSelected,
	isIndeterminate,
	handleSelectAll,
	toggleRow,
	bindContainerRef,
	onScroll,
	onKeyDownDown,
	onKeyDownUp,
	isLoading,
	error,
	retry,
	dpRowCount,
	dpRowCountMeta,
	isRowCountApproximate,
	activeFilter,
	setCurrentPage,
	setPageSize,
	continueLoading,
	setFilter,
	setLayout,
	setColumns,
	setSelectedRows,
	setSelectAll,
	setUnselectedRows,
	setSelectAllScope
} = useKDataIteratorLogic(props, emit)

const slots = useSlots()
const mergedSlots = computed(() => ({
	...slots
}))

const presetComponent = usePresetComponent('KDataIterator', KDataIteratorDefault)

const templateProps = computed(() => ({
	dataProvider: props.dataProvider,
	visibleFields: props.visibleFields,
	rowActions: props.rowActions,
	bulkActions: props.bulkActions,
	selectedRows: selectedRows.value,
	selectAll: selectAll.value,
	selectAllScope: selectAllScope.value,
	unselectedRows: unselectedRows.value,
	loading: props.loading,
	isLoading: isLoading.value,
	search: props.search,
	pageSize: pageSize.value,
	effectivePageSize: effectivePageSize.value,
	currentPage: currentPage.value,
	slots: mergedSlots.value,
	virtualScroll: props.virtualScroll,
	itemHeight: props.itemHeight,
	gap: props.gap,
	viewportHeight: props.viewportHeight,
	buffer: props.buffer,
	filter: props.filter,
	urlPageParam: props.urlPageParam,
	layout: activeLayout.value,
	columns: activeColumns.value,
	showLayoutToggle: props.showLayoutToggle,
	iteratorItems: iteratorItems.value,
	inMemoryDatasetRows: inMemoryDatasetRows.value,
	displayRows: displayRows.value,
	pageRows: pageRows.value,
	startIndex: startIndex.value,
	topSpacerHeight: topSpacerHeight.value,
	bottomSpacerHeight: bottomSpacerHeight.value,
	containerCssVars: containerCssVars.value,
	rowIdKey: rowIdKey.value,
	getRowKey,
	isRowSelected,
	isRowIndeterminate,
	isAllSelected: isAllSelected.value,
	isIndeterminate: isIndeterminate.value,
	handleSelectAll,
	toggleRow,
	bindContainerRef,
	onScroll,
	onKeyDownDown,
	onKeyDownUp,
	error: error.value,
	retry,
	dpRowCount: dpRowCount.value,
	dpRowCountMeta: dpRowCountMeta.value,
	isRowCountApproximate: isRowCountApproximate.value,
	activeFilter: activeFilter.value,
	setCurrentPage,
	setPageSize,
	continueLoading,
	setLayout
}))

const updateSearch = (val: string) => {
	emit('update:search', val)
}
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
	@update:selectedRows="setSelectedRows"
	@update:selectAll="setSelectAll"
	@update:selectAllScope="setSelectAllScope"
	@update:unselectedRows="setUnselectedRows"
	@update:currentPage="setCurrentPage"
	@update:pageSize="setPageSize"
	@update:search="updateSearch"
	@update:filter="setFilter"
	@update:layout="setLayout"
	@update:columns="setColumns"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>