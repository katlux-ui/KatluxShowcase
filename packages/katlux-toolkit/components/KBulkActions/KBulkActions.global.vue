<script lang="ts" setup>
import { useUIBulkActionsLogic, KBulkActionsDefaultProps, type KBulkActionsProps } from './KBulkActions.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KBulkActionsDefault from '@katlux/toolkit/presets/default/components/KBulkActions/KBulkActions.vue'
import type { IUIDatatableAction, TDataRow } from '@katlux/providers/services/types.ts'

interface Props {
	bulkActions: IUIDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
}
const props = withDefaults(defineProps<Props>(), {})

const { selected, dp, doAction } = useUIBulkActionsLogic(props as KBulkActionsProps)

const presetComponent = usePresetComponent('KBulkActions', KBulkActionsDefault)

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
	:is="presetComponent" 
	v-bind="templateProps"
	@update:selected="updateSelected"
)
</template>
