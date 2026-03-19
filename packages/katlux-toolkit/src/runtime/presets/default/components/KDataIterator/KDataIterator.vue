<template lang="pug">
.k-data-iterator
	KLoader(:loading="isLoading" overlay)
	KGrid(v-if="hasData" direction="column" gap="10px" align="stretch")
		KGrid(direction="column" gap="10px" align="stretch")
			.k-data-iterator-item(v-for="row in props.dataProvider.pageData.value" :key="row.id")
				slot(name="row" :row="row" :rowActions="props.rowActions")
		
		.footer
			KBulkActions(
				v-if="props.bulkActions && props.bulkActions.length > 0" 
				:bulkActions="props.bulkActions" 
				:selectedRows="selectedRows" 
				:selectAll="selectAll"
			)
			KPagination(:dataProvider="props.dataProvider")
	span(v-if="showNoRecord") No record
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ADataProvider } from '@katlux/providers'
import type { IUIDatatableAction } from '@katlux/providers'
import KBulkActions from '../KBulkActions/KBulkActions.vue'
import KPagination from '../KPagination/KPagination.vue'
import KLoader from '../../../../components/KLoader/KLoader.global.vue'

const props = defineProps<{
	dataProvider: ADataProvider
	visibleFields: Array<string> | null
	rowActions: Array<IUIDatatableAction>
	bulkActions: Array<IUIDatatableAction>
	selectedRows: any[]
	selectAll: boolean
	loading?: boolean
	search?: string
	itemsPerPage?: number
	page?: number
	slots?: any
}>()

const emit = defineEmits<{
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
}>()

const selectedRows = computed({
	get: () => props.selectedRows,
	set: (val) => emit('update:selectedRows', val)
})

const selectAll = computed({
	get: () => props.selectAll,
	set: (val) => emit('update:selectAll', val)
})

const isLoading = computed(() => props.loading || props.dataProvider.loading?.value || (props.dataProvider as any).initialLoad?.value || false)
const hasData = computed(() => (props.dataProvider.pageData.value?.length || 0) > 0)
const showNoRecord = computed(() => !isLoading.value && !hasData.value)
</script>

<style lang="scss" scoped>
.k-data-iterator {
	position: relative;
}
</style>
