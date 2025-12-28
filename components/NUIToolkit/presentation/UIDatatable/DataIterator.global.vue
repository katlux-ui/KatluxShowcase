<template lang="pug">
	.dataIterator
		UIGrid(v-if="props.dataProvider.pageData.value.length>0" direction="column" gap="10px" align="stretch")
			UIGrid(direction="column" gap="10px" align="stretch")
				.dataIterator-item(v-for="row in props.dataProvider.pageData.value" :key="row.id")
					slot(name="row" :row="row" :rowActions="props.rowActions")
			
			.footer
				DatatableBulkActions(
					v-if="props.bulkActions && props.bulkActions.length > 0" 
					:bulkActions="props.bulkActions" 
					:selectedRows="selectedRows" 
					:selectAll="selectAll"
				)
				DatatablePagination(:dataProvider="props.dataProvider")
		span(v-else) No record
</template>

<script lang="ts" setup>
	import { computed, ref, watch } from 'vue'
	import DatatableBulkActions from './BulkActions.global.vue'
	import DatatablePagination from './Pagination.global.vue'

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

	const selectedRows = ref<any[]>([])
	const selectAll = ref(false)

	watch(selectAll, (newVal) => {
		if (newVal === false) {
			selectedRows.value = []
		} else {
			selectedRows.value = [...(props.dataProvider.pageData.value || [])]
		}
	})

</script>
<style lang="sass">

</style>