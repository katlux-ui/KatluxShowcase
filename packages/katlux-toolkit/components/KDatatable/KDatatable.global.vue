<script lang="ts" setup>
import { useUIDatatableLogic, KDatatableDefaultProps, type KDatatableProps } from './KDatatable.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots } from 'vue'
import DatatableDefault from '@katlux/toolkit/presets/default/components/KDatatable/KDatatable.vue'
import { ADataProvider } from '@katlux/providers/services/DataProvider/ADataProvider.ts'
import type { IUIDatatableAction } from '@katlux/providers/services/types.ts'

interface Props {
	dataProvider: ADataProvider
	visibleFields: Array<string> | null
	rowActions?: Array<IUIDatatableAction>
	bulkActions?: Array<IUIDatatableAction>
	cellSlots?: Record<string, any>
}
const props = withDefaults(defineProps<Props>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
	cellSlots: undefined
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
	cellSlots: mergedCellSlots.value
}))

const updateSelectedRows = (val: any[]) => { selectedRows.value = val }
const updateSelectAll = (val: boolean) => { selectAll.value = val }
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps" @update:selectedRows="updateSelectedRows" @update:selectAll="updateSelectAll")
</template>
