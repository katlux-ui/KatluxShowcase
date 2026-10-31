<script lang="ts" setup>
import { useKDataIteratorLogic, KDataIteratorDefaultProps, type KDataIteratorProps, type KDataIteratorEmits } from './KDataIterator.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots } from 'vue'
import KDataIteratorDefault from '../../presets/default/components/KDataIterator/KDataIterator.vue'
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction, IDataFilter } from '@katlux/providers'

interface Props {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: IKDatatableAction[]
	bulkActions?: IKDatatableAction[]
	loading?: boolean
	search?: string
	itemsPerPage?: number
	pageSize?: number
	page?: number
	currentPage?: number
	filter?: IDataFilter | null
	selectedRows?: any[]
	selectAll?: boolean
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
	loading: false,
	search: '',
	itemsPerPage: 10,
	pageSize: undefined,
	page: 1,
	currentPage: undefined,
	filter: undefined,
	selectedRows: undefined,
	selectAll: undefined,
	virtualScroll: false,
	itemHeight: 60,
	viewportHeight: 500,
	buffer: 5,
	urlPageParam: undefined
})

const emit = defineEmits<{
	(e: 'update:page', value: number): void
	(e: 'update:currentPage', value: number): void
	(e: 'update:itemsPerPage', value: number): void
	(e: 'update:pageSize', value: number): void
	(e: 'update:search', value: string): void
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:filter', value: IDataFilter | null): void
	(e: 'page-change', value: number): void
	(e: 'search-change', value: string): void
}>()

const { selectedRows, selectAll, currentPage, pageSize, setCurrentPage, setPageSize } = useKDataIteratorLogic(props as KDataIteratorProps, emit)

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
	loading: props.loading,
	search: props.search,
	itemsPerPage: pageSize.value,
	page: currentPage.value,
	slots: mergedSlots.value,
	virtualScroll: props.virtualScroll,
	itemHeight: props.itemHeight,
	viewportHeight: props.viewportHeight,
	buffer: props.buffer,
	filter: props.filter,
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
const updatePage = (val: number) => {
	setCurrentPage(val)
	emit('update:page', val)
	emit('update:currentPage', val)
	emit('page-change', val)
}
const updateItemsPerPage = (val: number) => {
	setPageSize(val)
	emit('update:itemsPerPage', val)
	emit('update:pageSize', val)
}
const updateSearch = (val: string) => {
	emit('update:search', val)
	emit('search-change', val)
}
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
	@update:selectedRows="updateSelectedRows"
	@update:selectAll="updateSelectAll"
	@update:page="updatePage"
	@update:itemsPerPage="updateItemsPerPage"
	@update:search="updateSearch"
	@update:filter="emit('update:filter', $event)"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>