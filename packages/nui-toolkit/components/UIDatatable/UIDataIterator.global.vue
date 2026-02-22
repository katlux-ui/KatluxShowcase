<script lang="ts" setup>
import { useUIDataIteratorLogic, UIDataIteratorDefaultProps, type UIDataIteratorProps } from './UIDataIterator.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIDataIteratorDefault from '@nui/toolkit/templates/default/components/UIDataIterator/UIDataIterator.vue'
import { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider.ts'
import type { IUIDatatableAction } from '@nui/providers/services/types.ts'

interface Props {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: IUIDatatableAction[]
	bulkActions?: IUIDatatableAction[]
}
const props = withDefaults(defineProps<Props>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
})

const { selectedRows, selectAll } = useUIDataIteratorLogic(props as UIDataIteratorProps)

const templateComponent = useTemplateComponent('UIDataIterator', UIDataIteratorDefault)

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