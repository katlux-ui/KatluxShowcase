<template lang="pug">
.ui-data-iterator
	UIGrid(v-if="props.dataProvider.pageData.value.length>0" direction="column" gap="10px" align="stretch")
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
	span(v-else) No record
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider'
import type { IUIDatatableAction } from '@nui/providers/services/types'
import UIBulkActions from '../../../../components/presentation/UIDatatable/UIBulkActions.global.vue'
import UIPagination from '../../../../components/presentation/UIDatatable/UIPagination.global.vue'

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
</script>

<style lang="sass" scoped>
</style>
