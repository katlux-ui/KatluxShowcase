<template lang="pug">
.ui-datatable(:style="{ '--page-size': props.dataProvider?.pageSize?.value || 10 }")
	UIGrid(:flex-child="true")
		.datatable-container
			UILoader(:loading="isLoading" overlay)
			table
				thead
					tr
						th.check(v-if="props.bulkActions && props.bulkActions.length>0")
							UICheckbox(v-model="selectAll")
						th(v-for="field in visibleFields || props.dataProvider.fields" :key="field") {{field}}
						th(v-if="props.rowActions && props.rowActions.length>0")

				tbody
					tr(v-for="(row, index) in props.dataProvider.pageData.value" :key="index")
						td.check(v-if="props.bulkActions && props.bulkActions.length>0")
							UICheckbox(:value="row" v-model="selectedRows")
						td(v-for="visibleField in visibleFields || props.dataProvider.fields" :key="visibleField")
							component(v-if="getCellSlot(visibleField)" :is="getCellSlot(visibleField)" :row="row" :field="visibleField" :value="row[visibleField]")
							span(v-else) {{ row[visibleField] }}
						td.rowAction(v-if="props.rowActions && props.rowActions.length>0") 
							UIButton(v-for="rowAction in props.rowActions" :key="rowAction.label" size="small" @click="rowAction.action(row)") {{rowAction.label}} 
		.footer
			UIBulkActions.bulk-actions(v-if="props.bulkActions && props.bulkActions.length>0" :bulkActions="props.bulkActions" :selectedRows="selectedRows" :selectAll="selectAll")
			UIPagination.pagination(:dataProvider="props.dataProvider") 
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider.ts'
import type { IUIDatatableAction } from '@nui/providers/services/types.ts'
// Import global components to be used in template
import UIBulkActions from '../../../../components/UIBulkActions/UIBulkActions.global.vue'
import UIPagination from '../../../../components/UIPagination/UIPagination.global.vue'
import UILoader from '../../../../components/UILoader/UILoader.global.vue'

const props = defineProps<{
	dataProvider: ADataProvider
	visibleFields: Array<string> | null
	rowActions: Array<IUIDatatableAction>
	bulkActions: Array<IUIDatatableAction>
	selectedRows: any[]
	selectAll: boolean
	cellSlots?: Record<string, any>
}>()

const emit = defineEmits<{
	(e: 'update:selectedRows', value: any[]): void
	(e: 'update:selectAll', value: boolean): void
}>()

// Bi-directional binding helpers
const selectedRows = computed({
	get: () => props.selectedRows,
	set: (val) => emit('update:selectedRows', val)
})

const selectAll = computed({
	get: () => props.selectAll,
	set: (val) => emit('update:selectAll', val)
})

const getCellSlot = (fieldName: string) => {
	const slotName = 'cell-' + fieldName
	return props.cellSlots?.[slotName]
}

const isLoading = computed(() => {
	return props.dataProvider.loading.value || (props.dataProvider as any).initialLoad?.value || false
})
</script>

<style lang="scss" scoped>
.ui-datatable {
	--page-height: 40px;
	width: 100%;
	.datatable-container {
		min-height: calc(var(--page-height) * (var(--page-size) + 1));
		position: relative; // Ensure loader overlay is contained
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
