<template lang="pug">
.KCompositeInput-wrapper
	label.k-input-label(v-if="label") {{ label }}
	.KCompositeInput(:class="{'selection-right': selectionSide === 'right', 'layout-column': activeType === 'textarea'}")
		KGrid(:direction="activeType === 'textarea' ? 'column' : 'row'" gap="0" align="stretch" :class="activeValidation ? `is-${activeValidation}` : ''")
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
					:validation="activeValidation"
				)
			
			//- Secondary Input (driven by resolvedInputConfig)
			.KCompositeInput-main
				template(v-if="activeType === 'textbox'")
					KTextbox(
						v-model="inputValue"
						:type="activeConfig.inputType"
						:placeholder="activeConfig.placeholder"
						:showClear="activeConfig.showClear"
						:validation="activeValidation"
					)
				template(v-else-if="activeType === 'textarea'")
					KTextarea(
						v-model="inputValue"
						:placeholder="activeConfig.placeholder"
						:validation="activeValidation"
					)
				template(v-else-if="activeType === 'maskedtextbox'")
					KMaskTextbox(
						v-model="inputValue"
						:mask="activeConfig.mask"
						:placeholder="activeConfig.placeholder"
						:showClear="activeConfig.showClear"
						:validation="activeValidation"
					)
				template(v-else-if="activeType === 'combobox'")
					KCombobox(
						v-model="inputValue"
						:dataProvider="activeConfig.inputDataProvider || dataProvider"
						:labelField="activeConfig.inputLabelField || labelField"
						:valueField="activeConfig.inputValueField || valueField"
						:placeholder="activeConfig.placeholder"
						:searchbox="activeConfig.inputSearchbox || false"
						:teleportTo="teleportTo"
						:validation="activeValidation"
						closeOnSelect
					)
				template(v-else-if="activeType === 'datepicker'")
					KDatePicker(
						v-model="inputValue"
						:placeholder="activeConfig.placeholder"
						:showClear="activeConfig.showClear"
						:format="activeConfig.inputFormat"
						:validation="activeValidation"
					)
				template(v-else-if="activeType === 'datetimepicker'")
					KDateTimePicker(
						v-model="inputValue"
						:placeholder="activeConfig.placeholder"
						:showClear="activeConfig.showClear"
						:format="activeConfig.inputFormat"
						:validation="activeValidation"
					)
				template(v-else-if="activeType === 'hourpicker'")
					KHourPicker(
						v-model="inputValue"
						:placeholder="activeConfig.placeholder"
						:showClear="activeConfig.showClear"
						:format="activeConfig.inputFormat"
						:validation="activeValidation"
					)
	span.validation-text(v-if="activeValidation && ['success', 'warning', 'error'].includes(activeValidation) && activeValidationText" :class="`is-${activeValidation}`") {{ activeValidationText }}
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import type { ADataProvider } from '@katlux/providers'
import type {
	CompositeInputType,
	ICompositeInputConfig,
	ICompositeItem,
	KCompositeInputProps,
} from '#toolkit/components/KCompositeInput/KCompositeInput.logic'

const props = defineProps<{
	label?: string
	selectionValue: unknown
	inputValue: unknown
	modelValue: ICompositeItem[]
	dataProvider: ADataProvider
	type: CompositeInputType
	selectionSide: string
	inputType: KCompositeInputProps['inputType']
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
	inputConfigField?: string
	validateAll?: boolean
	resolvedInputConfig?: ICompositeInputConfig
}>()

const emit = defineEmits<{
	(e: 'update:modelValue', value: ICompositeItem[]): void
	(e: 'update:selectionValue' | 'update:inputValue', value: unknown): void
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
	width: activeType.value === 'textarea' ? '100%' : '120px', // Default width for selection, can be made prop if needed
	flex: '0 0 auto'
}))

// Use resolved config from logic layer, with fallback to component-level props
const activeConfig = computed<ICompositeInputConfig>(() => {
	if (props.resolvedInputConfig) {
		return props.resolvedInputConfig
	}
	// Fallback to component-level props
	return {
		type: props.type,
		inputType: props.inputType,
		mask: props.mask,
		placeholder: props.inputPlaceholder,
		showClear: props.showClear,
		validation: props.validation,
		validationText: props.validationText,
	}
})

const activeType = computed(() => activeConfig.value.type || 'textbox')

const activeValidation = computed(() => activeConfig.value.validation || props.validation || null)

const activeValidationText = computed(() => activeConfig.value.validationText || props.validationText || '')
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
