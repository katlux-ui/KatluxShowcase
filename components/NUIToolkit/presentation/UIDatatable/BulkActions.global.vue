<script lang="ts" setup>
import { useBulkActionsLogic, BulkActionsDefaultProps, type BulkActionsProps } from './BulkActions.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import BulkActionsDefault from '../../templates/default/BulkActions/BulkActions.vue'
import type { IDatatableAction, TDataRow } from '../../services/types'

interface Props {
	bulkActions: IDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
}
const props = withDefaults(defineProps<Props>(), {})

const { selected, dp, doAction } = useBulkActionsLogic(props as BulkActionsProps)

const templateComponent = useTemplateComponent('BulkActions', BulkActionsDefault)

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
