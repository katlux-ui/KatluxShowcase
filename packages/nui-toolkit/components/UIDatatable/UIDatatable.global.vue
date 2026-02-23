<script lang="ts" setup>
import { useUIDatatableLogic, UIDatatableDefaultProps, type UIDatatableProps } from './UIDatatable.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed, useSlots } from 'vue'
import DatatableDefault from '@nui/toolkit/templates/default/components/UIDatatable/UIDatatable.vue'
import { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider.ts'
import type { IUIDatatableAction } from '@nui/providers/services/types.ts'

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

const { selectedRows, selectAll } = useUIDatatableLogic(props as UIDatatableProps)

const templateComponent = useTemplateComponent('UIDatatable', DatatableDefault)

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
component(:is="templateComponent" v-bind="templateProps" @update:selectedRows="updateSelectedRows" @update:selectAll="updateSelectAll")
</template>
