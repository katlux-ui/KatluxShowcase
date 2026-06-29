<template lang="pug">
.KCompositeInput-wrapper
	.KCompositeInput(:class="{'selection-right': selectionSide === 'right'}")
		KGrid(gap="0" align="stretch" :class="validation ? `is-${validation}` : ''")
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
					:validation="validation"
				)
			
			//- Secondary Input
			.KCompositeInput-main
				template(v-if="type === 'textbox'")
					KTextbox(
						v-model="inputValue"
						:type="inputType"
						:placeholder="inputPlaceholder"
						:showClear="showClear"
						:validation="validation"
					)
				template(v-else-if="type === 'textarea'")
					KTextarea(
						v-model="inputValue"
						:placeholder="inputPlaceholder"
						:validation="validation"
					)
				template(v-else-if="type === 'maskedtextbox'")
					KMaskTextbox(
						v-model="inputValue"
						:mask="mask"
						:placeholder="inputPlaceholder"
						:showClear="showClear"
						:validation="validation"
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
						:validation="validation"
					)
				template(v-else-if="type === 'datepicker'")
					KDatePicker(
						v-model="inputValue"
						:placeholder="inputPlaceholder"
						:showClear="showClear"
						:validation="validation"
					)
				template(v-else-if="type === 'datetimepicker'")
					KDateTimePicker(
						v-model="inputValue"
						:placeholder="inputPlaceholder"
						:showClear="showClear"
						:validation="validation"
					)
				template(v-else-if="type === 'hourpicker'")
					KHourPicker(
						v-model="inputValue"
						:placeholder="inputPlaceholder"
						:showClear="showClear"
						:validation="validation"
					)
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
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
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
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
		/*border: 1px solid var(--neutral-200);
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--neutral-50);
		
		&:focus-within {
			border-color: var(--primary-500);
			box-shadow: 0 0 0 2px var(--primary-100);
		}*/
	}

	&-selection {
		/*border-right: 1px solid var(--neutral-200);
		
		:deep(.KGrid).is-error & { border-right-color: var(--error-500); }
		:deep(.KGrid).is-warning & { border-right-color: var(--warning-500); }
		:deep(.KGrid).is-success & { border-right-color: var(--success-500); }

		:deep(.KCombobox) {
			border: none !important;
			background: transparent !important;
			box-shadow: none !important;
			padding: 0 !important;
		}*/
	}

	&-main {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		
		:deep(.KTextbox), :deep(.KTextarea), :deep(.KMaskTextbox), :deep(.KCombobox),
		:deep(.KDatePicker), :deep(.KDateTimePicker), :deep(.KHourPicker) {
			/*width: 100%;
			border: none !important;
			background: transparent !important;
			box-shadow: none !important;
			padding: 0 !important;

			// Ensure they don't have their own internal grids with borders
			.KTextbox, .KGrid, .KCombobox, .KDatePicker, .KDateTimePicker, .KHourPicker {
				border: none !important;
				background: transparent !important;
				box-shadow: none !important;
				padding: 0 !important;
			}

			input, textarea, .KCombobox-trigger {
				border: none !important;
				border-radius: 0 !important;
				background: transparent !important;
				box-shadow: none !important;
				outline: none !important;
				padding: 0 12px !important;
			}*/
		}
	}

	&.selection-right {
		.KGrid {
			flex-direction: row-reverse;
		}
		.KCompositeInput-selection {
			/*border-right: none;
			border-left: 1px solid var(--neutral-200);

			:deep(.KGrid).is-error & { border-left-color: var(--error-500); }
			:deep(.KGrid).is-warning & { border-left-color: var(--warning-500); }
			:deep(.KGrid).is-success & { border-left-color: var(--success-500); }*/
		}
	}
}
</style>
