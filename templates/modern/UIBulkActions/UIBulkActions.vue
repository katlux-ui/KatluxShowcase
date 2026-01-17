<template lang="pug">
.ui-bulk-actions-modern
	.actions-wrapper
		//- Display actions as buttons if few, or dropdown if many
		template(v-if="bulkActions.length > 3")
			UICombobox(
				:dataProvider="dp" 
				v-model="selected" 
				labelField="label" 
				closeOnSelect 
				:disabled="selectedRows.length === 0" 
				placeholder="Select Action"
				class="action-select"
			)
			UIButton(
				@click="doAction(selected)" 
				size="small" 
				:disabled="selectedRows.length === 0 || selected == undefined"
				class="execute-btn"
			) Go
			
		template(v-else v-for="action in bulkActions" :key="action.label")
			UIButton(
				@click="doAction(action)" 
				size="small" 
				variant="outline"
				class="action-btn"
			) {{ action.label }}
</template>

<script setup lang="ts">
import { CClientSideDataProvider } from '../../../components/NUIToolkit/services/DataProvider/CClientSideDataProvider'
import type { IUIDatatableAction } from '../../../components/NUIToolkit/services/types'
// Explicitly importing UIButton/UICombobox might be needed if not auto-imported, 
// but usually in Nuxt they are. Assuming auto-imports for global components.

// Use defineModel for simpler two-way binding
const selected = defineModel<any>('selected')

defineProps<{
	bulkActions: IUIDatatableAction[]
	selectedRows: any[]
	selectAll: boolean
	dp: CClientSideDataProvider
	doAction: (action: any) => void
}>()
</script>

<style lang="scss" scoped>
.ui-bulk-actions-modern {
	display: flex;
	align-items: center;

	.actions-wrapper {
		display: flex;
		gap: 8px;
		align-items: center;
	}

	.action-btn {
		border-radius: 8px;
		font-weight: 500;
		transition: all 0.2s;
		
		&:hover {
			transform: translateY(-1px);
		}
	}
	
	.execute-btn {
		border-radius: 8px;
	}
}
</style>
