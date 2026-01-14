<script lang="ts" setup>
import { useDataIteratorLogic, DataIteratorDefaultProps, type DataIteratorProps } from './DataIterator.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import DataIteratorDefault from '../../templates/default/DataIterator/DataIterator.vue'
import { ADataProvider } from '../../services/DataProvider/ADataProvider'
import type { IDatatableAction } from '../../services/types'

interface Props {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: IDatatableAction[]
	bulkActions?: IDatatableAction[]
}
const props = withDefaults(defineProps<Props>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
})

const { selectedRows, selectAll } = useDataIteratorLogic(props as DataIteratorProps)

const templateComponent = useTemplateComponent('DataIterator', DataIteratorDefault)

const templateProps = computed(() => ({
	dataProvider: props.dataProvider,
	visibleFields: props.visibleFields,
	rowActions: props.rowActions,
	bulkActions: props.bulkActions,
	selectedRows: selectedRows.value,
	selectAll: selectAll.value
}))

const updateSelectedRows = (val: any[]) => { selectedRows.value = val }
const updateSelectAll = (val: boolean) => { selectAll.value = val }
</script>

<template lang="pug">
component(
	:is="templateComponent" 
	v-bind="templateProps"
	@update:selectedRows="updateSelectedRows"
	@update:selectAll="updateSelectAll"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>