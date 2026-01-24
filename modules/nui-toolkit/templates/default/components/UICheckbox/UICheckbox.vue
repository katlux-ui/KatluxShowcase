<template lang="pug">
label.UICheckbox
	input(type="checkbox" v-model="internalModel" :value="checkboxValue" :disabled="isDisabled")
	.icon-container
		UIIcon.icon(iconname="check")
	span
		slot
</template>

<script lang="ts" setup>
import { computed } from 'vue'

// Default template for UICheckbox
const props = defineProps<{
	model: any
	checkboxValue: any
	isDisabled: boolean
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
.UICheckbox {
	display: flex;
	gap: 5px;
	cursor: pointer;
	
	input {
		display: none;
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
