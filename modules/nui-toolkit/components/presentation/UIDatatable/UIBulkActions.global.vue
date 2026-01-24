<script lang="ts" setup>
import { useUIBulkActionsLogic, UIBulkActionsDefaultProps, type UIBulkActionsProps } from './UIBulkActions.logic'
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIBulkActionsDefault from '@nui/toolkit/templates/default/components/UIBulkActions/UIBulkActions.vue'
import type { IUIDatatableAction, TDataRow } from '@nui/providers/services/types'

interface Props {
	bulkActions: IUIDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
}
const props = withDefaults(defineProps<Props>(), {})

const { selected, dp, doAction } = useUIBulkActionsLogic(props as UIBulkActionsProps)

const templateComponent = useTemplateComponent('UIBulkActions', UIBulkActionsDefault)

const templateProps = computed(() => ({
	bulkActions: props.bulkActions,
	selectedRows: props.selectedRows,
	selectAll: props.selectAll,
	selected: selected.value,
	dp,
	doAction
}))

const updateSelected = (val: any) => { selected.value = val }
</script>

<template lang="pug">
component(
	:is="templateComponent" 
	v-bind="templateProps"
	@update:selected="updateSelected"
)
</template>
