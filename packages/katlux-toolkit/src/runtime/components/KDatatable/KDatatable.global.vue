<script lang="ts" setup>
import { useKDatatableLogic, type KDatatableProps, type KDatatableEmits } from './KDatatable.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots, type Ref } from 'vue'
import { useAppConfig, useState } from '#app'
import DatatableDefault from '../../presets/default/components/KDatatable/KDatatable.vue'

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

let activePresetState: Ref<string | string[]> | null = null
try {
	activePresetState = useState<string | string[]>('katlux-active-preset-state')
} catch {
	// Outside Nuxt or isolated unit test context
}

let appConfig: ReturnType<typeof useAppConfig> | null = null
try {
	appConfig = useAppConfig()
} catch {
	// Outside Nuxt or isolated unit test context
}

const defaultItemHeight = computed<number>(() => {
	const raw = activePresetState?.value ?? appConfig?.katluxToolkit?.activePreset
	const list = Array.isArray(raw) ? raw : (raw ? [raw] : [])
	for (const preset of list) {
		if (preset === 'modern') return 50
		if (preset === 'default') return 40
	}
	return 40
})

const {
	selectedRows,
	selectAll,
	selectAllScope,
	unselectedRows,
	currentPage,
	pageSize,
	effectivePageSize,
	datatableItems,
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
	focusedIndex,
	handleKeyDown,
	bindContainerRef,
	onScroll,
	isLoading,
	error,
	retry,
	dpRowCount,
	dpRowCountMeta,
	isRowCountApproximate,
	dpFilter,
	dpFields,
	activeFilter,
	isCellEncrypted,
	resolvedItemHeight,
	setCurrentPage,
	setPageSize,
	continueLoading,
	setSelectedRows,
	setSelectAll,
	setUnselectedRows,
	setSelectAllScope
} = useKDatatableLogic(props, emit, { defaultItemHeight })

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
	effectivePageSize: effectivePageSize.value,
	cellSlots: mergedCellSlots.value,
	headerSlots: props.headerSlots,
	columnHeaders: props.columnHeaders,
	columnWidths: props.columnWidths,
	emptyStateText: props.emptyStateText,
	emptyFilterStateText: props.emptyFilterStateText,
	virtualScroll: props.virtualScroll,
	itemHeight: resolvedItemHeight.value,
	viewportHeight: props.viewportHeight,
	buffer: props.buffer,
	urlPageParam: props.urlPageParam,
	datatableItems: datatableItems.value,
	inMemoryDatasetRows: inMemoryDatasetRows.value,
	displayRows: displayRows.value,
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
	focusedIndex: focusedIndex.value,
	handleKeyDown,
	bindContainerRef,
	onScroll,
	isLoading: isLoading.value,
	error: error.value,
	retry,
	dpRowCount: dpRowCount.value,
	dpRowCountMeta: dpRowCountMeta.value,
	isRowCountApproximate: isRowCountApproximate.value,
	dpFilter: dpFilter.value,
	dpFields: dpFields.value,
	activeFilter: activeFilter.value,
	isCellEncrypted,
	setCurrentPage,
	setPageSize,
	continueLoading
}))
</script>

<template lang="pug">
component(
	:is="presetComponent"
	v-bind="templateProps"
	@update:selectedRows="setSelectedRows"
	@update:selectAll="setSelectAll"
	@update:unselectedRows="setUnselectedRows"
	@update:selectAllScope="setSelectAllScope"
	@update:currentPage="setCurrentPage"
	@update:pageSize="setPageSize"
)
</template>
