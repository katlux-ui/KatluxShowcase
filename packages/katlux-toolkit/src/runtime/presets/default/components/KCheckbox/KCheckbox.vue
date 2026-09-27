<template lang="pug">
.KCheckbox-wrapper
	label.KCheckbox(
		role="checkbox"
		:aria-checked="isChecked"
		:aria-disabled="isDisabled"
		tabindex="0"
		@keydown.space.prevent="handleSpaceKey"
		@blur="emit('blur', $event)"
	)
		input(type="checkbox" :checked="isChecked" :disabled="isDisabled" tabindex="-1" @change="toggleCheckbox")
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
	idKey?: string
}>()

const emit = defineEmits<{
	(e: 'update:model', value: any): void
	(e: 'blur', event: FocusEvent): void
}>()

const internalModel = computed({
	get: () => props.model,
	set: (value) => emit('update:model', value)
})

const getId = (item: any) => {
	if (item && typeof item === 'object') {
		const key = props.idKey
		if (key && item[key] !== undefined && item[key] !== null) {
			return item[key]
		}
		return item.id ?? item._id ?? item
	}
	return item
}

const findItemIndex = (arr: any[], target: any): number => {
	const targetId = getId(target)
	return arr.findIndex(item => {
		if (item === target) return true
		if (targetId !== undefined && targetId !== null) {
			const itemId = getId(item)
			if (itemId !== undefined && itemId !== null && itemId === targetId) {
				return true
			}
		}
		return false
	})
}

// Correctly compute checked state for both boolean and array models
const isChecked = computed(() => {
	if (Array.isArray(internalModel.value)) {
		return findItemIndex(internalModel.value, props.checkboxValue) !== -1
	}
	return !!internalModel.value
})

function toggleCheckbox() {
	if (props.isDisabled) return
	if (Array.isArray(internalModel.value)) {
		const val = props.checkboxValue
		const arr = [...internalModel.value]
		const idx = findItemIndex(arr, val)
		if (idx === -1) {
			arr.push(val)
		} else {
			arr.splice(idx, 1)
		}
		internalModel.value = arr
	} else {
		internalModel.value = !internalModel.value
	}
}

// Handle Space key correctly for both boolean and array models
function handleSpaceKey() {
	toggleCheckbox()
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
