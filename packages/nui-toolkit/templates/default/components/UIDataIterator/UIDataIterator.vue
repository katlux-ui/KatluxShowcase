<template lang="pug">
.ui-data-iterator
	UILoader(:loading="isLoading" overlay)
	UIGrid(v-if="hasData" direction="column" gap="10px" align="stretch")
		UIGrid(direction="column" gap="10px" align="stretch")
			.ui-data-iterator-item(v-for="row in props.dataProvider.pageData.value" :key="row.id")
				slot(name="row" :row="row" :rowActions="props.rowActions")
		
		.footer
			UIBulkActions(
				v-if="props.bulkActions && props.bulkActions.length > 0" 
				:bulkActions="props.bulkActions" 
				:selectedRows="selectedRows" 
				:selectAll="selectAll"
			)
			UIPagination(:dataProvider="props.dataProvider")
	span(v-if="showNoRecord") No record
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider.ts'
import type { IUIDatatableAction } from '@nui/providers/services/types.ts'
import UIBulkActions from '../UIBulkActions/UIBulkActions.vue'
import UIPagination from '../UIPagination/UIPagination.vue'
import UILoader from '../../../../components/UILoader/UILoader.global.vue'

const props = defineProps<{
	dataProvider: ADataProvider
	visibleFields: Array<string> | null
	rowActions: Array<IUIDatatableAction>
	bulkActions: Array<IUIDatatableAction>
	selectedRows: any[]
	selectAll: boolean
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

const isLoading = computed(() => props.dataProvider.loading?.value || (props.dataProvider as any).initialLoad?.value || false)
const hasData = computed(() => (props.dataProvider.pageData.value?.length || 0) > 0)
const showNoRecord = computed(() => !isLoading.value && !hasData.value)
</script>

<style lang="sass" scoped>
.ui-data-iterator
	position: relative
</style>
