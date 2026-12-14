<script lang="ts" setup>
import { useKDataIteratorLogic, type KDataIteratorProps, type KDataIteratorEmits } from './KDataIterator.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots } from 'vue'
import KDataIteratorDefault from '../../presets/default/components/KDataIterator/KDataIterator.vue'
import type { TDataRow } from '@katlux/providers'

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

const { selectedRows, selectAll, activeLayout, activeColumns, currentPage, pageSize, setCurrentPage, setPageSize, setLayout, setColumns, setSelectedRowsFromPreset } = useKDataIteratorLogic(props, emit)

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

const updateSelectedRows = (val: TDataRow[]) => {
	setSelectedRowsFromPreset(val)
}
const updateSelectAll = (val: boolean) => {
	selectAll.value = val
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
const updateSearch = (val: string) => {
	emit('update:search', val)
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