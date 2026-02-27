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
				placeholder="Select Action"
				class="action-select"
			)
			KButton(
				@click="doAction(selected)" 
				size="small" 
				:disabled="selectedRows.length === 0 || selected == undefined"
				class="execute-btn"
			) Go
			
		template(v-else v-for="action in bulkActions" :key="action.label")
			KButton(
				@click="doAction(action)" 
				size="small" 
				variant="outline"
				class="action-btn"
			) {{ action.label }}
</template>

<script setup lang="ts">
import { CFlatClientDataProvider } from '@katlux/providers'
import type { IUIDatatableAction } from '@katlux/providers'

// Use defineModel for simpler two-way binding
const selected = defineModel<any>('selected')

defineProps<{
	bulkActions: IUIDatatableAction[]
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
