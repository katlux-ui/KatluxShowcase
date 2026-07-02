<script lang="ts" setup>
import { computed, watch, shallowRef, ref, onMounted } from 'vue'
import { 
	useKCompositeInputLogic, 
	KCompositeInputDefaultProps, 
	type KCompositeInputProps, 
	type KCompositeInputEmits 
} from './KCompositeInput.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import KCompositeInputDefault from '../../presets/default/components/KCompositeInput/KCompositeInput.vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const props = defineProps(KCompositeInputDefaultProps)
const emit = defineEmits<KCompositeInputEmits>()

// Logic (Removed internal items-to-provider conversion as KCompositeInput now requires dataProvider)

// Use the logic composable
const {
	internalSelectionValue,
	internalInputValue,
	selectionProps,
	inputProps,
	resolvedInputConfig,
	resolvedValidation,
	resolvedValidationText,
} = useKCompositeInputLogic(props as KCompositeInputProps, emit)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KCompositeInput', KCompositeInputDefault)

const templateProps = computed(() => ({
	label: props.label,
	...props,
	selectionValue: internalSelectionValue.value,
	inputValue: internalInputValue.value,
	modelValue: props.modelValue,
	// Determine if searchbox is needed
	searchbox: props.searchbox,
	// Pass resolved input config for per-selection rendering
	resolvedInputConfig: resolvedInputConfig.value,
	// Pass resolved validation based on active vs validate-all logic
	validation: resolvedValidation.value,
	validationText: resolvedValidationText.value,
}))

function updateSelection(val: any) {
	internalSelectionValue.value = val
}

function updateInput(val: any) {
	internalInputValue.value = val
}

function updateModelValue(val: any) {
	emit('update:modelValue', val)
}
</script>

<template lang="pug">
component(
	:is="presetComponent" 
	v-bind="{...templateProps, ...$attrs}"
	@update:selectionValue="updateSelection"
	@update:inputValue="updateInput"
	@update:modelValue="updateModelValue"
)
</template>
