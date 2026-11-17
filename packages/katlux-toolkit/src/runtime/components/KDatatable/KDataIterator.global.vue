<script lang="ts" setup>
import { useKDataIteratorLogic, KDataIteratorDefaultProps, type KDataIteratorProps, type KDataIteratorEmits, type KDataIteratorLayout } from './KDataIterator.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots } from 'vue'
import KDataIteratorDefault from '../../presets/default/components/KDataIterator/KDataIterator.vue'
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction, IDataFilter } from '@katlux/providers'
import { createLegacyEventEmitter } from '../../utils/deprecation'

interface Props {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: IKDatatableAction[]
	bulkActions?: IKDatatableAction[]
	loading?: boolean
	search?: string
	pageSize?: number
	itemsPerPage?: number
	currentPage?: number
	page?: number
	filter?: IDataFilter | null
	selectedRows?: any[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: any[]
	virtualScroll?: boolean
	itemHeight?: number | ((row: any, index: number) => number)
	gap?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
	layout?: KDataIteratorLayout
	columns?: number | string
	showLayoutToggle?: boolean
}
const props = withDefaults(defineProps<Props>(), {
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

const emit = defineEmits<{
	(e: 'update:currentPage', value: number): void
	(e: 'update:page', value: number): void
	(e: 'update:pageSize', value: number): void
	(e: 'update:itemsPerPage', value: number): void
	(e: 'update:search', value: string): void
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:unselectedRows', value: any[]): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'update:layout', value: KDataIteratorLayout): void
	(e: 'update:columns', value: number): void
	(e: 'page-change', value: number): void
	(e: 'search-change', value: string): void
}>()

const emitWithLegacy = createLegacyEventEmitter('KDataIterator', emit)

const { selectedRows, selectAll, activeLayout, activeColumns, currentPage, pageSize, setCurrentPage, setPageSize, setLayout, setColumns } = useKDataIteratorLogic(props as KDataIteratorProps, emit)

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
	selectAllScope: props.selectAllScope,
	unselectedRows: props.unselectedRows,
	loading: props.loading,
	search: props.search,
	pageSize: pageSize.value,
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
	showLayoutToggle: props.showLayoutToggle
}))

const updateSelectedRows = (val: any[]) => {
	selectedRows.value = val
	emit('update:selectedRows', val)
}
const updateSelectAll = (val: boolean) => {
	selectAll.value = val
	emit('update:selectAll', val)
}
const updateCurrentPage = (val: number) => {
	setCurrentPage(val)
	emitWithLegacy('update:currentPage', ['update:page', 'page-change'], val)
}
const updatePageSize = (val: number) => {
	setPageSize(val)
	emitWithLegacy('update:pageSize', ['update:itemsPerPage'], val)
}
const updateSearch = (val: string) => {
	emitWithLegacy('update:search', ['search-change'], val)
}
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
	@update:selectedRows="updateSelectedRows"
	@update:selectAll="updateSelectAll"
	@update:selectAllScope="emit('update:selectAllScope', $event)"
	@update:unselectedRows="emit('update:unselectedRows', $event)"
	@update:currentPage="updateCurrentPage"
	@update:pageSize="updatePageSize"
	@update:search="updateSearch"
	@update:filter="emit('update:filter', $event)"
	@update:layout="setLayout"
	@update:columns="setColumns"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>