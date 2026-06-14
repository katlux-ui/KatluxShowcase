<script lang="ts" setup>
import { useKDatatableLogic, KDatatableDefaultProps, type KDatatableProps } from './KDatatable.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots } from 'vue'
import DatatableDefault from '../../presets/default/components/KDatatable/KDatatable.vue'
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction } from '@katlux/providers'

interface Props {
	dataProvider: ADataProvider
	visibleFields: Array<string> | null
	rowActions?: Array<IKDatatableAction>
	bulkActions?: Array<IKDatatableAction>
	cellSlots?: Record<string, any>
	headerSlots?: Record<string, any>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
	emptyStateText?: string
	emptyFilterStateText?: string
}
const props = withDefaults(defineProps<Props>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
	cellSlots: undefined,
	headerSlots: undefined,
	columnHeaders: undefined,
	columnWidths: undefined,
	emptyStateText: 'no result',
	emptyFilterStateText: 'no result found for filter'
})

const { selectedRows, selectAll } = useKDatatableLogic(props as KDatatableProps)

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
	cellSlots: mergedCellSlots.value,
	headerSlots: props.headerSlots,
	columnHeaders: props.columnHeaders,
	columnWidths: props.columnWidths,
	emptyStateText: props.emptyStateText,
	emptyFilterStateText: props.emptyFilterStateText
}))

const updateSelectedRows = (val: any[]) => { selectedRows.value = val }
const updateSelectAll = (val: boolean) => { selectAll.value = val }
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps" @update:selectedRows="updateSelectedRows" @update:selectAll="updateSelectAll")
</template>
