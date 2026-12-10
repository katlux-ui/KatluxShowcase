<template lang="pug">
.k-bulk-actions
	template(v-if="props.bulkActions.length>3")
		KCombobox(:dataProvider="dp" v-model="internalSelected" labelField="label" closeOnSelect :disabled="!props.selectAll && props.selectedRows.length === 0" :placeholder="t('Select an action')")
		KButton(@click="doAction(internalSelected)" size="small" :disabled="(!props.selectAll && props.selectedRows.length === 0) || internalSelected == undefined") {{ t('Apply') }}
	template(v-else-if="props.bulkActions.length<=3" v-for="(action, index) in props.bulkActions" :key="action.label || index")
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
	.info {{ infoText }}
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CFlatClientDataProvider, IKDatatableAction, IDataFilter, TDataRow } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()

const props = defineProps<{
	bulkActions: IKDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
	unselectedRows?: TDataRow[]
	totalCount?: number
	filter?: IDataFilter | null
	selected?: IKDatatableAction | null
	dp: CFlatClientDataProvider
	doAction: (action: Partial<IKDatatableAction> | null | undefined) => void
}>()

const selectedCount = computed(() => {
	if (props.selectAll) {
		if (props.totalCount !== undefined) {
			return Math.max(0, props.totalCount - (props.unselectedRows?.length || 0))
		}
		return props.selectedRows?.length || 0
	}
	return props.selectedRows?.length || 0
})

const infoText = computed(() => {
	const excluded = props.unselectedRows?.length || 0
	if (props.selectAll) {
		if (props.totalCount !== undefined) {
			if (excluded > 0) {
				return t('{count} items selected ({excluded} excluded)', { count: selectedCount.value, excluded })
			}
			return t('{count} items selected', { count: selectedCount.value })
		}
		if (excluded > 0) {
			return t('All items selected ({count} excluded)', { count: excluded })
		}
		return t('All items selected')
	}
	return t('{count} items selected', { count: selectedCount.value })
})

const emit = defineEmits<{
	(e: 'update:selected', value: IKDatatableAction | null): void
}>()

const internalSelected = computed({
	get: () => props.selected ?? null,
	set: (val) => emit('update:selected', val ?? null)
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
