<template lang="pug">
.k-bulk-actions
	template(v-if="props.bulkActions.length>3")
		KCombobox(:dataProvider="dp" v-model="internalSelected" labelField="label" closeOnSelect :disabled="props.selectedRows.length === 0" placeholder="Select an action")
		KButton(@click="doAction(internalSelected)" size="small" :disabled="props.selectedRows.length === 0 || internalSelected == undefined") Do
	template(v-else-if="props.bulkActions.length<=3" v-for="(action, index) in props.bulkActions")
		KButton(@click="doAction(action)" size="small" :disabled="props.selectedRows.length === 0") {{action.label}}
	.info Selected {{props.selectedRows.length}} items
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers/services/DataProvider/CFlatClientDataProvider.ts'
import type { IUIDatatableAction } from '@katlux/providers/services/types.ts'

const props = defineProps<{
	bulkActions: IUIDatatableAction[]
	selectedRows: any[]
	selectAll: boolean
	selected: any
	dp: CFlatClientDataProvider
	doAction: (action: any) => void
}>()

const emit = defineEmits<{
	(e: 'update:selected', value: any): void
}>()

const internalSelected = computed({
	get: () => props.selected,
	set: (val) => emit('update:selected', val)
})

</script>

<style lang="scss" scoped>
.k-bulk-actions {
	display: flex;
	gap: 10px;
	.info {
		display: flex;
		align-items: center;
	}
}
</style>
