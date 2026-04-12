<template lang="pug">
.KCompositeInput(:class="{'selection-right': selectionSide === 'right'}")
	KGrid(gap="0" align="stretch")
		//- Selection Combobox
		.KCompositeInput-selection(:style="selectionStyle")
			KCombobox(
				v-model="selectionValue"
				:dataProvider="dataProvider"
				:labelField="labelField"
				:valueField="valueField"
				:placeholder="placeholder"
				:searchbox="searchbox"
				closeOnSelect
				:teleportTo="teleportTo"
			)
		
		//- Secondary Input
		.KCompositeInput-main
			template(v-if="type === 'textbox'")
				KTextbox(
					v-model="inputValue"
					:type="inputType"
					:placeholder="inputPlaceholder"
					:showClear="showClear"
				)
			template(v-else-if="type === 'textarea'")
				KTextarea(
					v-model="inputValue"
					:placeholder="inputPlaceholder"
				)
			template(v-else-if="type === 'maskedtextbox'")
				KMaskTextbox(
					v-model="inputValue"
					:mask="mask"
					:placeholder="inputPlaceholder"
					:showClear="showClear"
				)
			template(v-else-if="type === 'combobox'")
				//- For internal combobox, we assume same items for now or specific logic could be added
				KCombobox(
					v-model="inputValue"
					:dataProvider="dataProvider"
					:labelField="labelField"
					:valueField="valueField"
					:placeholder="inputPlaceholder"
					:searchbox="searchbox"
					:teleportTo="teleportTo"
				)
			template(v-else-if="type === 'datepicker'")
				KDatePicker(
					v-model="inputValue"
					:placeholder="inputPlaceholder"
					:showClear="showClear"
				)
			template(v-else-if="type === 'datetimepicker'")
				KDateTimePicker(
					v-model="inputValue"
					:placeholder="inputPlaceholder"
					:showClear="showClear"
				)
			template(v-else-if="type === 'hourpicker'")
				KHourPicker(
					v-model="inputValue"
					:placeholder="inputPlaceholder"
					:showClear="showClear"
				)
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import type { ADataProvider } from '@katlux/providers'

const props = defineProps<{
	selectionValue: any
	inputValue: any
	modelValue: any[]
	dataProvider: ADataProvider
	type: string
	selectionSide: string
	inputType: any
	mask: string
	labelField: string
	valueField: string
	placeholder: string
	inputPlaceholder: string
	searchbox: boolean
	showClear: boolean
	teleportTo?: string
}>()

const emit = defineEmits<{
	(e: 'update:selectionValue', value: any): void
	(e: 'update:inputValue', value: any): void
}>()

const selectionValue = computed({
	get: () => props.selectionValue,
	set: (val) => emit('update:selectionValue', val)
})

const inputValue = computed({
	get: () => props.inputValue,
	set: (val) => emit('update:inputValue', val)
})

const selectionStyle = computed(() => ({
	width: '120px', // Default width for selection, can be made prop if needed
	flex: '0 0 auto'
}))
</script>

<style lang="scss" scoped>
.KCompositeInput {
	width: 100%;
	
	:deep(.KGrid) {
		border: 1px solid var(--neutral-200);
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--neutral-50);
		
		&:focus-within {
			border-color: var(--primary-500);
			box-shadow: 0 0 0 2px var(--primary-100);
		}
	}

	&-selection {
		border-right: 1px solid var(--neutral-200);
		
		:deep(.KCombobox) {
			.KCombobox-trigger {
				border: none !important;
				border-radius: 0 !important;
				background: var(--neutral-100) !important;
				height: 100%;
			}
		}
	}

	&-main {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		
		:deep(.KTextbox), :deep(.KTextarea), :deep(.KMaskTextbox), :deep(.KCombobox),
		:deep(.KDatePicker), :deep(.KDateTimePicker), :deep(.KHourPicker) {
			width: 100%;
			border: none !important;
			background: transparent !important;
			box-shadow: none !important;

			// Target inputs and triggers
			input, textarea, .KCombobox-trigger {
				border: none !important;
				border-radius: 0 !important;
				background: transparent !important;
				box-shadow: none !important;
				outline: none !important;
				padding: 0 12px !important;
			}
			
			// Ensure secondary inputs (like in MaskTextbox) are also borderless
			:deep(.KTextbox), :deep(.KMaskTextbox) {
				border: none !important;
				background: transparent !important;
				box-shadow: none !important;
				width: 100%;
			}

			// Do NOT force height on icons, let flexbox handle it
			.closeIcon, .KIcon {
				margin: 0 8px !important;
				flex-shrink: 0;
			}
		}
	}

	&.selection-right {
		.KGrid {
			flex-direction: row-reverse;
		}
		.KCompositeInput-selection {
			border-right: none;
			border-left: 1px solid var(--neutral-200);
		}
	}
}
</style>
