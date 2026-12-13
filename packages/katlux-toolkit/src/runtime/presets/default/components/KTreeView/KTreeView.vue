<template lang="pug">
.KTreeView
	KDatatable(
		:dataProvider="dataProvider"
		:visibleFields="visibleFields"
		:bulkActions="bulkActions"
		:rowActions="rowActions"
		:cellSlots="cellSlots"
		:headerSlots="headerSlots"
		:columnHeaders="columnHeaders"
		:columnWidths="columnWidths"
		:selectedRows="selectedRows"
		:selectAll="selectAll"
		:selectAllScope="selectAllScope"
		:unselectedRows="unselectedRows"
		:filter="filter"
		:virtualScroll="virtualScroll"
		:itemHeight="itemHeight"
		:viewportHeight="viewportHeight"
		:buffer="buffer"
		@update:selectedRows="$emit('update:selectedRows', $event)"
		@update:selectAll="$emit('update:selectAll', $event)"
		@update:selectAllScope="$emit('update:selectAllScope', $event)"
		@update:unselectedRows="$emit('update:unselectedRows', $event)"
		@update:filter="$emit('update:filter', $event)"
	)
		//- Tree column cell: rendered natively via dynamic slot name — no h() needed
		template(v-if="treeColumnField" v-slot:[treeCellSlotName]="slotProps")
			KTreeCell(
				:value="slotProps.value"
				:depth="slotProps.row.__treeNode?.depth ?? 0"
				:hasChildren="slotProps.row.__treeNode?.hasChildren ?? false"
				:isExpanded="slotProps.row.__treeNode?.isExpanded ?? false"
				:toggle="() => toggleNode(slotProps.row.__treeNode?.id)"
			)
</template>

<script lang="ts" setup>
import { computed, type Component, type Slot } from 'vue'
import KTreeCell from './KTreeCell.vue'
import type { ITreeViewColumn } from '#toolkit/components/KTreeView/KTreeView.logic'
import type { ADataProvider, IKDatatableAction, IDataFilter, ITreeDataProvider, TDataRow } from '@katlux/providers'

const props = defineProps<{
	dataProvider: ADataProvider & Partial<ITreeDataProvider>
	columns: ITreeViewColumn[]
	treeColumnIndex?: number
	bulkActions?: IKDatatableAction[]
	rowActions?: IKDatatableAction[]
	showCheckboxes: boolean
	selectedRows: TDataRow[]
	selectAll: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: TDataRow[]
	filter?: IDataFilter | null
	expandedNodes: Set<string | number>
	toggleNode: (id: string | number) => void
	toggleRowSelection: (row: TDataRow) => void
	toggleSelectAll: () => void
	isRowSelected: (row: TDataRow) => boolean
	// Merged cell slots from global (external slots like gantt timeline)
	cellSlots?: Record<string, Slot | Component | undefined>
	headerSlots?: Record<string, Slot | Component | undefined>
	columnHeaders?: Record<string, string>
	columnWidths?: Record<string, string>
	virtualScroll?: boolean
	itemHeight?: number | ((row: TDataRow, index: number) => number)
	viewportHeight?: number
	buffer?: number
}>()

defineEmits<{
	(e: 'update:selectedRows' | 'update:unselectedRows', value: TDataRow[]): void
	(e: 'update:selectAll', value: boolean): void
	(e: 'update:selectAllScope', value: 'page' | 'dataset'): void
	(e: 'update:filter', value: IDataFilter | null): void
}>()

const visibleFields = computed(() => (props.columns as ITreeViewColumn[]).map(col => col.field))

// Compute the tree column field and the dynamic slot name
const treeColumnField = computed(() => (props.columns as ITreeViewColumn[])[props.treeColumnIndex ?? 0]?.field)
const treeCellSlotName = computed(() => treeColumnField.value ? `cell-${treeColumnField.value}` : null)
</script>

<style lang="scss" scoped>
.KTreeView {
	width: 100%;
}
</style>
