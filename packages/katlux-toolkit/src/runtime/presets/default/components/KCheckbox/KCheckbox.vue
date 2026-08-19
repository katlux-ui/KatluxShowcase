<template lang="pug">
.KCheckbox-wrapper
	label.KCheckbox(
		role="checkbox"
		:aria-checked="!!internalModel"
		:aria-disabled="isDisabled"
		tabindex="0"
		@keydown.space.prevent="internalModel = !internalModel"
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
