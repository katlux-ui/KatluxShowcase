<script lang="ts" setup>
import { useKDatatableLogic, KDatatableDefaultProps, type KDatatableProps, type KDatatableEmits } from './KDatatable.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots } from 'vue'
import DatatableDefault from '../../presets/default/components/KDatatable/KDatatable.vue'
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction, IDataSort, IDataFilter } from '@katlux/providers'

interface Props {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: Array<IKDatatableAction>
	bulkActions?: Array<IKDatatableAction>
	cellSlots?: Record<string, any>
	headerSlots?: Record<string, any>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
	emptyStateText?: string
	emptyFilterStateText?: string
	currentPage?: number
	pageSize?: number
	sortList?: IDataSort[]
	filter?: IDataFilter | null
	selectedRows?: any[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: any[]
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
}
const props = withDefaults(defineProps<Props>(), {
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

const emit = defineEmits<{
	(e: 'update:currentPage', value: number): void
	(e: 'update:pageSize', value: number): void
	(e: 'update:sortList', value: IDataSort[]): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:unselectedRows', value: any[]): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'page-change', value: number): void
	(e: 'sort-change', value: IDataSort[]): void
	(e: 'filter-change', value: IDataFilter | null): void
}>()

const {
	selectedRows,
	selectAll,
	selectAllScope,
	unselectedRows,
	currentPage,
	pageSize,
	sortList,
	filter,
	setCurrentPage,
	setPageSize,
	setSortList,
	setFilter,
	getRowKey,
	pageData
} = useKDatatableLogic(props as KDatatableProps, emit)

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

const updateSelectedRows = (val: any[]) => {
	selectedRows.value = val
	emit('update:selectedRows', val)
}
const updateSelectAll = (val: boolean) => {
	selectAll.value = val
	emit('update:selectAll', val)
}
const updateUnselectedRows = (val: any[]) => {
	unselectedRows.value = val
	emit('update:unselectedRows', val)
}
const updateSelectAllScope = (val: 'page' | 'dataset') => {
	selectAllScope.value = val
	emit('update:selectAllScope', val)
}
const updateCurrentPage = (val: number) => {
	setCurrentPage(val)
	emit('update:currentPage', val)
	emit('page-change', val)
}
const updatePageSize = (val: number) => {
	setPageSize(val)
	emit('update:pageSize', val)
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
