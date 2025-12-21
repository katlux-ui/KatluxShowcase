<template lang="pug">
	.datatable(:style="{ '--page-size': props.dataProvider?.pageSize?.value || 10 }")
		UIGrid(:flex-child="true")
			.datatable-container
				div(v-if="props.dataProvider.loading.value") loading...
				table(v-else)
					thead
						tr
							th.check(v-if="props.dataProvider.bulkActions.value.length>0")
								UICheckbox(v-model="props.dataProvider.selectAll.value")
							th(v-for="field in visibleFields || fields") {{field}}
							th(v-if="props.dataProvider.rowActions.value.length>0")

					tbody
						tr(v-for="(row, index) in props.dataProvider.pageData.value")
							td.check(v-if="props.dataProvider.bulkActions.value.length>0")
								UICheckbox(:value="row" v-model="props.dataProvider.selectedRows.value")
							td(v-for="visibleField in visibleFields") {{row[visibleField]}}
							td.rowAction(v-if="rowActions.length>0") 
								UIButton(v-for="rowAction in rowActions" size="small" @click="rowAction.onClick(row)") {{rowAction.label}} 
			.footer
				DatatableBulkActions.bulk-actions(v-if="props.dataProvider.bulkActions.value.length>0" :bulkActions="props.dataProvider.bulkActions" :selectedRows="props.dataProvider.selectedRows" :selectAll="props.dataProvider.selectAll")
				DatatablePagination.pagination(:dataProvider="props.dataProvider") 
</template>

<script setup lang="ts">
	import { computed, ref, watch } from 'vue'
	import DatatableBulkActions from './BulkActions.global.vue'
	import DatatablePagination from './Pagination.global.vue'

	import { ADataProvider } from '../../services/DataProvider/ADataProvider'
	import type { IDatatableAction } from '../../services/types'

	interface Props {
		dataProvider: ADataProvider
		visibleFields: Array<String> | null
		rowActions?: Array<any>
	}
	const props = withDefaults(defineProps<Props>(), {
		visibleFields: null,
		rowActions: () => []
	})
	const selectedRows: Record<string, any> = ref([])


	// Sync rowActions to dataProvider if provided (compatibility)
	watch(() => props.rowActions, (newActions) => {
		if (newActions && newActions.length > 0) {
			props.dataProvider.setRowActions(newActions.map(a => ({
				label: a.label,
				action: a.onClick
			})))
		}
	}, { immediate: true })
</script>

<style lang="scss">
	.datatable {
		--page-height: 40px;
		width: 100%;
		.datatable-container {
			min-height: calc(var(--page-height) * (var(--page-size) + 1));
		}
		table {
			width: 100%;
			border-collapse: collapse;
			border: 1px solid #cccccc;
			thead {
				tr {
					height: var(--page-height);
					th {
						border-bottom: 1px solid #cccccc;
						border-left: 1px solid #cccccc;
						padding: 5px;
						&:first-child {
							border-left: none;
						}
					}
				}
			}
			tbody {
				tr {
					height: 40px;
					background-color: #faf8f8;
					&:nth-child(2n + 1) {
						background-color: #ede9e9;
					}
					&:hover {
						background-color: #f5e2e2;
					}
					td {
						padding: 5px;
					}
				}
			}
		}
		.check {
			width: 30px;
		}
		.rowAction {
			width: 30px;
		}
		.rowAction {
			display: flex;
			gap: 10px;
		}
		.footer {
			display: flex;
			justify-content: space-between;
			align-items: center;
			.pagination {
				flex: 1;
			}
		}
	}
</style>
