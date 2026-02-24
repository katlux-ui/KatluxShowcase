<script lang="ts" setup>
import { useUIDataIteratorLogic, KDataIteratorDefaultProps, type KDataIteratorProps } from './KDataIterator.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KDataIteratorDefault from '@katlux/toolkit/templates/default/components/KDataIterator/KDataIterator.vue'
import { ADataProvider } from '@katlux/providers/services/DataProvider/ADataProvider.ts'
import type { IUIDatatableAction } from '@katlux/providers/services/types.ts'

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

const { selectedRows, selectAll } = useUIDataIteratorLogic(props as KDataIteratorProps)

const templateComponent = useTemplateComponent('KDataIterator', KDataIteratorDefault)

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