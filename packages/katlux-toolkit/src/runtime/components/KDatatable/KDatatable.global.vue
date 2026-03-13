<script lang="ts" setup>
import { useUIDatatableLogic, KDatatableDefaultProps, type KDatatableProps } from './KDatatable.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots } from 'vue'
import DatatableDefault from '../../presets/default/components/KDatatable/KDatatable.vue'
import { ADataProvider } from '@katlux/providers'
import type { IUIDatatableAction } from '@katlux/providers'

interface Props {
	dataProvider: ADataProvider
	visibleFields: Array<string> | null
	rowActions?: Array<IUIDatatableAction>
	bulkActions?: Array<IUIDatatableAction>
	cellSlots?: Record<string, any>
	headerSlots?: Record<string, any>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
}
const props = withDefaults(defineProps<Props>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
	cellSlots: undefined,
	headerSlots: undefined,
	columnHeaders: undefined,
	columnWidths: undefined
})

const { selectedRows, selectAll } = useUIDatatableLogic(props as KDatatableProps)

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
	columnWidths: props.columnWidths
}))

const updateSelectedRows = (val: any[]) => { selectedRows.value = val }
const updateSelectAll = (val: boolean) => { selectAll.value = val }
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps" @update:selectedRows="updateSelectedRows" @update:selectAll="updateSelectAll")
</template>
