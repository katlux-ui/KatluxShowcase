<template lang="pug">
	.bulk-actions
		template(v-if="props.bulkActions.length>3")
			UICombobox(:dataProvider="dp" v-model="selected" labelField="label" closeOnSelect :disabled="props.selectedRows.length === 0" placeholder="Select an action")
			UIButton(@click="doAction(selected)" size="small" :disabled="props.selectedRows.length === 0 || selected == undefined") Do
		template(v-else-if="props.bulkActions.length<=3" v-for="(action, index) in props.bulkActions")
			UIButton(@click="doAction(action)" size="small" :disabled="props.selectedRows.length === 0") {{action.label}}
		.info Selected {{props.selectedRows.length}} items
</template>

<script setup lang="ts">
	import { ref, onMounted, watch } from 'vue'
	import type { IDatatableAction, TDataRow } from '../../services/types'
	import { CClientSideDataProvider } from '../../services/DataProvider/CClientSideDataProvider'
	interface Props {
		bulkActions: IDatatableAction[]
		selectedRows: TDataRow[]
		selectAll: boolean
	}
	const props = withDefaults(defineProps<Props>(), {})
	const selected = ref<IDatatableAction | null>(null)
	const dp = new CClientSideDataProvider()
	
	watch(() => props.bulkActions, (actions) => {
		dp.setData(actions.map((row)=>({
			label: row.label,
			action: row.action
		})))
	}, { immediate: true })

	function doAction(action: any) {
		const act = action as IDatatableAction
		if (act && act.action) {
			act.action(props.selectedRows, props.selectAll)
		}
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
