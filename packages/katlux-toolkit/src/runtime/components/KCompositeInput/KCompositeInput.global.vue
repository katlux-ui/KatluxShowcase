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

// Logic for selection data provider
const internalDataProvider = shallowRef<any>(null)

function updateDataProvider(items: any) {
	if (Array.isArray(items)) {
		const provider = new CFlatClientDataProvider()
		provider.setData(items.map(item => {
			if (typeof item === 'string') {
				return { [props.labelField || 'label']: item, [props.valueField || 'value']: item }
			}
			return item
		}))
		internalDataProvider.value = provider
	} else {
		internalDataProvider.value = items
	}
}

watch(() => props.items, (newItems) => {
	updateDataProvider(newItems)
}, { immediate: true })

// Use the logic composable
const {
	internalSelectionValue,
	internalInputValue,
	selectionProps,
	inputProps,
} = useKCompositeInputLogic(props as KCompositeInputProps, emit)

// Dynamically load the preset component
const presetComponent = usePresetComponent('KCompositeInput', KCompositeInputDefault)

// Prepare props to pass to preset component
const templateProps = computed(() => ({
	...props,
	dataProvider: internalDataProvider.value,
	selectionValue: internalSelectionValue.value,
	inputValue: internalInputValue.value,
	modelValue: props.modelValue,
	// Determine if searchbox is needed (> 10 items)
	searchbox: Array.isArray(props.items) ? props.items.length > 10 : true,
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
