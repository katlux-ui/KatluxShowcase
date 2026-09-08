<template lang="pug">
.k-data-iterator(role="region" :aria-label="t('Data Iterator')")
	KLoader(:loading="isLoading" overlay)
	KGrid(v-if="hasData" direction="column" gap="10px" align="stretch")
		KGrid(direction="column" gap="10px" align="stretch")
			.k-data-iterator-item(v-for="(row, index) in pageRows" :key="getRowKey(row, index)")
				slot(name="row" :row="row" :index="index" :rowActions="props.rowActions")
					slot(:row="row" :index="index" :rowActions="props.rowActions")
		
		.footer
			KBulkActions(
				v-if="props.bulkActions && props.bulkActions.length > 0" 
				:bulkActions="props.bulkActions" 
				:selectedRows="selectedRows" 
				:selectAll="selectAll"
			)
			KPagination(:dataProvider="props.dataProvider")
	span.no-record(v-if="showNoRecord") {{ t('No record') }}
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ADataProvider } from '@katlux/providers'
import type { IKDatatableAction } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useDataProvider } from '#toolkit/composables/useDataProvider'

const { t } = useKatluxI18n()

const props = defineProps<{
	dataProvider: ADataProvider
	visibleFields?: Array<string> | null
	rowActions?: Array<IKDatatableAction>
	bulkActions?: Array<IKDatatableAction>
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

const { pageData, loading: dpLoading, initialLoad: dpInitialLoad } = useDataProvider(props.dataProvider)
const pageRows = computed(() => pageData.value || [])

const isLoading = computed(() => props.loading || dpLoading.value || dpInitialLoad.value || false)
const hasData = computed(() => pageRows.value.length > 0)
const showNoRecord = computed(() => !isLoading.value && !hasData.value)

const getRowKey = (row: any, index: number): string | number => {
	const idKey = (props.dataProvider as any)?.idKey || 'id'
	if (row && row[idKey] !== undefined && row[idKey] !== null) {
		return row[idKey]
	}
	if (row && row.id !== undefined && row.id !== null) {
		return row.id
	}
	if (row && row._id !== undefined && row._id !== null) {
		return row._id
	}
	return index
}
</script>

<style lang="scss" scoped>
.k-data-iterator {
	position: relative;
	width: 100%;
	.no-record {
		display: block;
		padding: 1rem;
		text-align: center;
		color: var(--font-color-secondary, #6b7280);
	}
}
</style>
