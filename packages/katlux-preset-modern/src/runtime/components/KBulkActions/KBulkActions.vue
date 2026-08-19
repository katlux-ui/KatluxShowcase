<template lang="pug">
.k-bulk-actions-modern
	.actions-wrapper
		//- Display actions as buttons if few, or dropdown if many
		template(v-if="bulkActions.length > 3")
			KCombobox(
				:dataProvider="dp" 
				v-model="selected" 
				labelField="label" 
				closeOnSelect 
				:disabled="selectedRows.length === 0" 
				:placeholder="t('Select an action')"
				class="action-select"
			)
			KButton(
				@click="doAction(selected)" 
				size="small" 
				:disabled="selectedRows.length === 0 || selected == undefined"
				class="execute-btn"
			) {{ t('Apply') }}
			
		template(v-else v-for="action in bulkActions" :key="action.label")
			KTooltip(
				:text="action.label"
				:disabled="!(action.iconOnly || !!action.icon)"
			)
				KButton(
					@click="doAction(action)" 
					size="small" 
					:type="action.type || 'default'"
					:iconOnly="action.iconOnly || !!action.icon"
					class="action-btn"
				)
					template(#icon v-if="action.icon")
						KIcon(:iconname="action.icon" :width="16" :height="16")
					template(#default v-if="!action.iconOnly && !action.icon") {{ action.label }}
</template>

<script setup lang="ts">
import { CFlatClientDataProvider } from '@katlux/providers'
import type { IKDatatableAction } from '@katlux/providers'

const nuxtApp = useNuxtApp?.()
const t = (key: string) => nuxtApp?.$t ? nuxtApp.$t(key) : key

// Use defineModel for simpler two-way binding
const selected = defineModel<any>('selected')

defineProps<{
	bulkActions: IKDatatableAction[]
	selectedRows: any[]
	selectAll: boolean
	dp: CFlatClientDataProvider
	doAction: (action: any) => void
}>()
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
