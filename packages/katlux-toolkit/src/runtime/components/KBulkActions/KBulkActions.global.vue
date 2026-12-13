<script lang="ts" setup>
import { useKBulkActionsLogic, type KBulkActionsProps } from './KBulkActions.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KBulkActionsDefault from '../../presets/default/components/KBulkActions/KBulkActions.vue'
import type { IKDatatableAction } from '@katlux/providers'

const props = withDefaults(defineProps<KBulkActionsProps>(), {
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

const { selected, dp, doAction, visibleBulkActions } = useKBulkActionsLogic(props)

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

const updateSelected = (val: IKDatatableAction | null) => { selected.value = val }
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="templateProps"
	@update:selected="updateSelected"
)
</template>
