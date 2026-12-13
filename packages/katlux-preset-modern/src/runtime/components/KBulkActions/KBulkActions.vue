<template lang="pug">
.k-bulk-actions-modern
	.actions-wrapper
		//- Display actions as buttons if few, or dropdown if many
		template(v-if="bulkActions.length > 3")
			KCombobox(
				:dataProvider="dp" 
				v-model="internalSelected" 
				labelField="label" 
				closeOnSelect 
				:disabled="!selectAll && selectedRows.length === 0" 
				:placeholder="t('Select an action')"
				class="action-select"
			)
			KButton(
				@click="doAction(internalSelected)" 
				size="small" 
				:disabled="(!selectAll && selectedRows.length === 0) || internalSelected == undefined"
				class="execute-btn"
			) {{ t('Apply') }}
			
		template(v-else v-for="action in bulkActions" :key="action.label")
			KTooltip(
				:text="action.label"
				:disabled="!action.iconOnly"
			)
				KButton(
					@click="doAction(action)" 
					size="small" 
					:type="action.type || 'default'"
					:iconOnly="action.iconOnly"
					:disabled="!selectAll && selectedRows.length === 0"
					class="action-btn"
				)
					template(#icon v-if="action.icon")
						KIcon(:iconname="action.icon" :width="16" :height="16")
					template(#default v-if="!action.iconOnly") {{ action.label }}
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CFlatClientDataProvider, IKDatatableAction, TDataRow } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()

const props = defineProps<{
	bulkActions: IKDatatableAction[]
	selectedRows: TDataRow[]
	selectAll: boolean
	selected?: IKDatatableAction | null
	dp: CFlatClientDataProvider
	doAction: (action: IKDatatableAction | null | undefined) => void
}>()

const emit = defineEmits<{
	(e: 'update:selected', value: IKDatatableAction | null | undefined): void
}>()

const internalSelected = computed({
	get: () => props.selected,
	set: (val) => emit('update:selected', val)
})
</script>

<style lang="scss" scoped>
.k-bulk-actions-modern {
	display: flex;
	align-items: center;

	.actions-wrapper {
		display: flex;
		gap: var(--gap-sm);
		align-items: center;
	}

	.action-select {
		min-width: 180px;
	}

	.action-btn {
		border-radius: var(--border-radius-sm);
		font-weight: var(--font-weight-medium);
		transition: all var(--transition-fast);
		
		&:hover {
			transform: translateY(-1px);
		}
	}
	
	.execute-btn {
		border-radius: var(--border-radius-sm);
	}
}
</style>
