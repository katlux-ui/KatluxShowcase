<template lang="pug">
	.bulk-actions
		template(v-if="bulkActions.value.length>3")
			UICombobox(:dataProvider="dp" v-model="selected" labelField="label" closeOnSelect :disabled="selectedRows.value.length === 0" placeholder="Select an action")
			UIButton(@click="doAction(selected)" size="small" :disabled="selectedRows.value.length === 0 || selected == undefined") Do
		template(v-else-if="bulkActions.value.length<=3" v-for="(action, index) in bulkActions.value")
			UIButton(@click="doAction(action)" size="small" :disabled="selectedRows.value.length === 0") {{action.label}}
		.info Selected {{selectedRows.value.length}} items
</template>

<script setup lang="ts">
	import type { IDatatableAction, TDataRow } from '../../services/DataProvider/types'
	import { CClientSideDataProvider } from '../../services/DataProvider/CClientSideDataProvider'
	interface Props {
		bulkActions: Ref<IDatatableAction[]>
		selectedRows: Ref<TDataRow[]>
		selectAll: Ref<boolean>
	}
	const props = withDefaults(defineProps<Props>(), {})
	const selected = ref<IDatatableAction | null>(null)
	const dp = new CClientSideDataProvider()
	dp.setData(props.bulkActions.value.map((row)=>({
		label: row.label,
		action: row.action
	})))

	function doAction(action: IDatatableAction) {
		action.action(props.selectedRows.value, props.selectAll.value)
	}
</script>

<style lang="scss">
	.bulk-actions {
		display: flex;
		gap: 10px;
		.info {
			display: flex;
			align-items: center;
		}
	}
</style>
