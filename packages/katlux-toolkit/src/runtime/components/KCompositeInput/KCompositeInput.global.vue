<script lang="ts" setup>
import { computed } from 'vue'
import { 
	useKCompositeInputLogic, 
	KCompositeInputDefaultProps, 
	type ICompositeItem,
	type KCompositeInputProps, 
	type KCompositeInputEmits 
} from './KCompositeInput.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import KCompositeInputDefault from '../../presets/default/components/KCompositeInput/KCompositeInput.vue'

const props = defineProps(KCompositeInputDefaultProps)
const emit = defineEmits<KCompositeInputEmits>()

// Logic (Removed internal items-to-provider conversion as KCompositeInput now requires dataProvider)

// Use the logic composable
const {
	internalSelectionValue,
	internalInputValue,
	resolvedInputConfig,
	resolvedValidation,
	resolvedValidationText,
} = useKCompositeInputLogic(props as KCompositeInputProps, emit)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KCompositeInput', KCompositeInputDefault)

const templateProps = computed(() => ({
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

function updateSelection(val: unknown) {
	internalSelectionValue.value = val
}

function updateInput(val: unknown) {
	internalInputValue.value = val
}

function updateModelValue(val: ICompositeItem[]) {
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
