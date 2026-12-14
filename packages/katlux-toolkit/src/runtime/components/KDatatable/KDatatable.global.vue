<script lang="ts" setup>
import { useKDatatableLogic, type KDatatableProps, type KDatatableEmits } from './KDatatable.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots } from 'vue'
import DatatableDefault from '../../presets/default/components/KDatatable/KDatatable.vue'
import type { TDataRow } from '@katlux/providers'

const props = withDefaults(defineProps<KDatatableProps>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
	cellSlots: undefined,
	headerSlots: undefined,
	columnHeaders: () => ({}),
	columnWidths: () => ({}),
	emptyStateText: 'no result',
	emptyFilterStateText: 'no result found for filter',
	currentPage: undefined,
	pageSize: undefined,
	sortList: undefined,
	filter: undefined,
	selectedRows: undefined,
	selectAll: undefined,
	selectAllScope: undefined,
	unselectedRows: undefined,
	virtualScroll: false,
	itemHeight: undefined,
	viewportHeight: 500,
	buffer: 5,
	urlPageParam: undefined
})

const emit = defineEmits<KDatatableEmits>()

const {
	selectedRows,
	selectAll,
	selectAllScope,
	unselectedRows,
	currentPage,
	pageSize,
	setCurrentPage,
	setPageSize,
	setSelectedRowsFromPreset,
	setUnselectedRowsFromPreset
} = useKDatatableLogic(props, emit)

const presetComponent = usePresetComponent('KDatatable', DatatableDefault)

const slots = useSlots()

// Merge slots from parent with cellSlots prop
const mergedCellSlots = computed(() => ({
	...slots,
	...(props.cellSlots || {})
}))

const templateProps = computed(() => ({
	dataProvider: props.dataProvider,
	visibleFields: props.visibleFields,
	rowActions: props.rowActions,
	bulkActions: props.bulkActions,
	selectedRows: selectedRows.value,
	selectAll: selectAll.value,
	selectAllScope: selectAllScope.value,
	unselectedRows: unselectedRows.value,
	currentPage: currentPage.value,
	pageSize: pageSize.value,
	cellSlots: mergedCellSlots.value,
	headerSlots: props.headerSlots,
	columnHeaders: props.columnHeaders,
	columnWidths: props.columnWidths,
	emptyStateText: props.emptyStateText,
	emptyFilterStateText: props.emptyFilterStateText,
	virtualScroll: props.virtualScroll,
	itemHeight: props.itemHeight,
	viewportHeight: props.viewportHeight,
	buffer: props.buffer,
	urlPageParam: props.urlPageParam
}))

const updateSelectedRows = (val: TDataRow[]) => {
	setSelectedRowsFromPreset(val)
}
const updateSelectAll = (val: boolean) => {
	selectAll.value = val
}
const updateUnselectedRows = (val: TDataRow[]) => {
	setUnselectedRowsFromPreset(val)
}
const updateSelectAllScope = (val: 'page' | 'dataset') => {
	selectAllScope.value = val
}
const updateCurrentPage = (val: number) => {
	setCurrentPage(val)
	if (props.virtualScroll) {
		emit('update:currentPage', val)
	}
}
const updatePageSize = (val: number) => {
	setPageSize(val)
}
</script>

<template lang="pug">
component(
	:is="presetComponent"
	v-bind="templateProps"
	@update:selectedRows="updateSelectedRows"
	@update:selectAll="updateSelectAll"
	@update:unselectedRows="updateUnselectedRows"
	@update:selectAllScope="updateSelectAllScope"
	@update:currentPage="updateCurrentPage"
	@update:pageSize="updatePageSize"
)
</template>
