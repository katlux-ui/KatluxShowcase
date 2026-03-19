<script lang="ts" setup>
import { useUIDataIteratorLogic, KDataIteratorDefaultProps, type KDataIteratorProps } from './KDataIterator.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, useSlots } from 'vue'
import KDataIteratorDefault from '../../presets/default/components/KDataIterator/KDataIterator.vue'
import { ADataProvider } from '@katlux/providers'
import type { IUIDatatableAction } from '@katlux/providers'

interface Props {
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: IUIDatatableAction[]
	bulkActions?: IUIDatatableAction[]
	loading?: boolean
	search?: string
	itemsPerPage?: number
	page?: number
}
const props = withDefaults(defineProps<Props>(), {
	visibleFields: null,
	rowActions: () => [],
	bulkActions: () => [],
	loading: false,
	search: '',
	itemsPerPage: 10,
	page: 1
})

const { selectedRows, selectAll } = useUIDataIteratorLogic(props as KDataIteratorProps)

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
	itemsPerPage: props.itemsPerPage,
	page: props.page,
	slots: mergedSlots.value
}))

const updateSelectedRows = (val: any[]) => { selectedRows.value = val }
const updateSelectAll = (val: boolean) => { selectAll.value = val }
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
	@update:selectedRows="updateSelectedRows"
	@update:selectAll="updateSelectAll"
)
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>