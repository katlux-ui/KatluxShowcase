<template lang="pug">
.KCheckbox-wrapper
	label.KCheckbox(
		role="checkbox"
		:aria-checked="isChecked"
		:aria-disabled="isDisabled"
		tabindex="0"
		@keydown.space.prevent="handleSpaceKey"
	)
		input(type="checkbox" v-model="internalModel" :value="checkboxValue" :disabled="isDisabled" tabindex="-1")
		.icon-container(:class="validation ? `is-${validation}` : ''")
			KIcon.icon(iconname="check")
		span
			slot(name="label")
				slot
					| {{ label }}
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { computed } from 'vue'

// Default template for KCheckbox
const props = defineProps<{
	model: any
	checkboxValue: any
	isDisabled: boolean
	label?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}>()

const emit = defineEmits<{
	(e: 'update:model', value: any): void
}>()

const internalModel = computed({
	get: () => props.model,
	set: (value) => emit('update:model', value)
})

// Correctly compute checked state for both boolean and array models
const isChecked = computed(() => {
	if (Array.isArray(internalModel.value)) {
		return internalModel.value.includes(props.checkboxValue)
	}
	return !!internalModel.value
})

// Handle Space key correctly for both boolean and array models
function handleSpaceKey() {
	if (Array.isArray(internalModel.value)) {
		const val = props.checkboxValue
		const arr = [...internalModel.value]
		const idx = arr.indexOf(val)
		if (idx === -1) arr.push(val)
		else arr.splice(idx, 1)
		internalModel.value = arr
	} else {
		internalModel.value = !internalModel.value
	}
}
</script>

<style lang="scss" scoped>
.KCheckbox {
	display: flex;
	gap: 5px;
	cursor: pointer;
	
	input {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
	}
	
	.icon-container {
		border: var(--input-border);
		width: var(--box-padding);
		height: var(--box-padding);
		text-align: center;
		line-height: var(--box-padding);
		border-radius: var(--input-border-radius);
		background-color: var(--checkbox-bg);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	
	.icon {
		display: none;
	}
	
	:checked + .icon-container > .icon {
		display: block;
	}
}
</style>
