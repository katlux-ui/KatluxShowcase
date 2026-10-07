<template lang="pug">
.k-bulk-actions
	template(v-if="props.bulkActions.length>3")
		KCombobox(:dataProvider="dp" v-model="internalSelected" labelField="label" closeOnSelect :disabled="!props.selectAll && props.selectedRows.length === 0" :placeholder="t('Select an action')")
		KButton(@click="doAction(internalSelected)" size="small" :disabled="(!props.selectAll && props.selectedRows.length === 0) || internalSelected == undefined") {{ t('Apply') }}
	template(v-else-if="props.bulkActions.length<=3" v-for="(action, index) in props.bulkActions")
		KTooltip(
			:text="action.label"
			:disabled="!(action.iconOnly || !!action.icon)"
		)
			KButton(
				@click="doAction(action)" 
				size="small" 
				:type="action.type || 'default'" 
				:iconOnly="action.iconOnly || !!action.icon"
				:aria-label="action.label"
				:disabled="!props.selectAll && props.selectedRows.length === 0"
			)
				template(#icon v-if="action.icon")
					KIcon(:iconname="action.icon" :width="16" :height="16")
				template(#default v-if="!action.iconOnly && !action.icon") {{action.label}}
	.info {{ props.selectAll ? (props.unselectedRows && props.unselectedRows.length > 0 ? (props.filter?.active ? t('All filtered items selected ({count} excluded)').replace('{count}', props.unselectedRows.length.toString()) : t('All items selected ({count} excluded)').replace('{count}', props.unselectedRows.length.toString())) : (props.filter?.active ? t('All filtered items selected') : t('All items selected'))) : t('Selected {count} items').replace('{count}', props.selectedRows.length.toString()) }}
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import type { IKDatatableAction } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()

const props = defineProps<{
	bulkActions: IKDatatableAction[]
	selectedRows: any[]
	selectAll: boolean
	unselectedRows?: any[]
	filter?: any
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
