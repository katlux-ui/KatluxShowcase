<script lang="ts" setup>
import { useKBulkActionsLogic, KBulkActionsDefaultProps } from './KBulkActions.logic'
import type { KBulkActionsProps } from '@katlux/toolkit/types'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KBulkActionsDefault from '../../presets/default/components/KBulkActions/KBulkActions.vue'
import type { IKDatatableAction, TDataRow, IDataFilter, CFlatClientDataProvider } from '@katlux/providers'

interface Props {
	bulkActions?: IKDatatableAction[]
	selectedRows?: TDataRow[]
	selectAll?: boolean
	unselectedRows?: TDataRow[]
	totalCount?: number
	filter?: IDataFilter | null
	idKey?: string
	datasetRows?: TDataRow[]
	dataProvider?: CFlatClientDataProvider
}
const props = withDefaults(defineProps<Props>(), {
	selectAll: false,
	bulkActions: () => [],
	selectedRows: () => [],
	unselectedRows: () => [],
	totalCount: undefined,
	filter: undefined,
	idKey: 'id',
	datasetRows: undefined,
	dataProvider: undefined
})

const { selected, dp, doAction, visibleBulkActions } = useKBulkActionsLogic(props as KBulkActionsProps)

const presetComponent = usePresetComponent('KBulkActions', KBulkActionsDefault)

const templateProps = computed(() => ({
	bulkActions: visibleBulkActions.value,
	selectedRows: props.selectedRows,
	selectAll: props.selectAll,
	unselectedRows: props.unselectedRows,
	totalCount: props.totalCount,
	filter: props.filter,
	selected: selected.value,
	dp,
	doAction
}))

const updateSelected = (val: any) => { selected.value = val }
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
	@update:selected="updateSelected"
)
</template>
