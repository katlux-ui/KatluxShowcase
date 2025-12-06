<template lang="pug">
	.dataIterator
		UIGrid(v-if="dataProvider.pageData.value.length>0" direction="column" gap="10px" align="stretch")
			UIGrid(direction="column" gap="10px" align="stretch")
				.dataIterator-item(v-for="row in dataProvider.pageData.value" :key="row.id")
					slot(name="row" :row="row" :rowActions="resolvedRowActions")
			
			.footer
				DatatableBulkActions(
					v-if="resolvedBulkActions.length > 0" 
					:bulkActions="refs.bulkActions" 
					:selectedRows="dataProvider.selectedRows" 
					:selectAll="dataProvider.selectAll"
				)
				DatatablePagination(:dataProvider="dataProvider")
		span(v-else) No record
</template>

<script lang="ts" setup>
	import { computed, toRef } from 'vue'
	import DatatableBulkActions from './BulkActions.global.vue'
	import DatatablePagination from './Pagination.global.vue'

	import { ADataProvider } from '../../services/DataProvider/ADataProvider'
	import type { IDatatableAction } from '../../services/DataProvider/types'

	interface Props {
		dataProvider: ADataProvider
		visibleFields?: Array<String> | null
		rowActions?: IDatatableAction[]
		bulkActions?: IDatatableAction[]
	}
	const props = withDefaults(defineProps<Props>(), {
		visibleFields: null,
		rowActions: () => [],
		bulkActions: () => [],
	})

	const resolvedBulkActions = computed(() => {
		if (props.bulkActions && props.bulkActions.length > 0) return props.bulkActions
		return props.dataProvider.bulkActions.value
	})

	const refs = {
		bulkActions: resolvedBulkActions
	}

	const resolvedRowActions = computed(() => {
		if (props.rowActions && props.rowActions.length > 0) return props.rowActions
		return props.dataProvider.rowActions.value
	})

</script>
<style lang="sass">

</style>