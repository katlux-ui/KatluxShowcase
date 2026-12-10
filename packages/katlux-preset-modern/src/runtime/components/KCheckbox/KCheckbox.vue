<template lang="pug">
.KCheckbox-wrapper
	label.KCheckbox.modern-checkbox(
		role="checkbox"
		:aria-checked="props.indeterminate ? 'mixed' : isChecked"
		:aria-disabled="isDisabled"
		tabindex="0"
		@keydown.space.prevent="handleSpace"
		@blur="emit('blur', $event)"
	)
		input(ref="inputRef" type="checkbox" :checked="isChecked" :indeterminate.prop="props.indeterminate" :value="checkboxValue" :disabled="isDisabled" tabindex="-1" @change="handleSpace" @blur="emit('blur', $event)")
		.checkbox-box(:class="[validation ? `is-${validation}` : '', { 'is-indeterminate': props.indeterminate }]")
			.checkbox-checkmark
				KIcon.icon(:iconname="props.indeterminate ? 'minus' : 'check'")
		.checkbox-label(v-if="$slots.label || $slots.default || label")
			slot(name="label")
				slot
					| {{ label }}
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { ref, computed, watch } from 'vue'

// Modern template for KCheckbox
const props = defineProps<{
	model?: unknown
	modelValue?: unknown
	checkboxValue?: unknown
	isDisabled?: boolean
	label?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	idKey?: string
	indeterminate?: boolean
}>()

const emit = defineEmits<{
	(e: 'update:model' | 'update:modelValue', value: unknown): void
	(e: 'update:indeterminate', value: boolean): void
	(e: 'blur', event: FocusEvent): void
}>()

const formattedModel = computed({
	get: () => (props.modelValue !== undefined ? props.modelValue : props.model),
	set: (value) => {
		emit('update:model', value)
		emit('update:modelValue', value)
	}
})

const inputRef = ref<HTMLInputElement | null>(null)
watch(() => props.indeterminate, (val) => {
	if (inputRef.value) {
		inputRef.value.indeterminate = !!val
	}
}, { immediate: true, flush: 'post' })

const getId = (item: unknown): unknown => {
	if (item && typeof item === 'object') {
		const record = item as Record<string, unknown>
		const key = props.idKey
		if (key && record[key] !== undefined && record[key] !== null) {
			return record[key]
		}
		return record.id ?? record._id ?? record.key ?? record.value
	}
	return item
}

const findModelIndex = (arr: unknown[], value: unknown): number => {
	const refIdx = arr.indexOf(value)
	if (refIdx > -1) return refIdx
	const targetId = getId(value)
	if (targetId !== undefined && targetId !== null) {
		return arr.findIndex((item: unknown) => {
			const itemId = getId(item)
			return itemId !== undefined && itemId !== null && itemId === targetId
		})
	}
	return -1
}

const isChecked = computed(() => {
	if (Array.isArray(formattedModel.value)) {
		return findModelIndex(formattedModel.value, props.checkboxValue) > -1
	}
	return !!formattedModel.value
})

const handleSpace = () => {
	if (props.isDisabled) return
	if (props.indeterminate) {
		emit('update:indeterminate', false)
	}
	if (Array.isArray(formattedModel.value)) {
		const idx = findModelIndex(formattedModel.value, props.checkboxValue)
		if (idx > -1) {
			const updated = [...formattedModel.value]
			updated.splice(idx, 1)
			formattedModel.value = updated
		} else {
			formattedModel.value = [...formattedModel.value, props.checkboxValue]
		}
	} else {
		if (props.indeterminate) {
			formattedModel.value = true
		} else {
			formattedModel.value = !formattedModel.value
		}
	}
}
</script>

<style lang="scss" scoped>
.KCheckbox.modern-checkbox {
	display: flex;
	align-items: center;
	gap: var(--gap-sm);
	cursor: pointer;
	user-select: none;
	transition: all var(--transition-fast);
	width: fit-content;

	&:hover {
		.checkbox-box {
			border-color: var(--primary-500);
			box-shadow: var(--input-focus-shadow);
		}
	}
	
	input {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
	}
	
	.checkbox-box {
		position: relative;
		width: 22px;
		height: 22px;
		border: 2px solid var(--neutral-400);
		border-radius: var(--checkbox-border-radius, 4px);
		background: var(--background-color);
		transition: all var(--transition-bounce);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;

		&::before {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: 4px;
			background: var(--checkbox-checked-bg);
			opacity: 0;
			transform: scale(0.8);
			transition: all var(--transition-bounce);
		}
	}
	
	.checkbox-checkmark {
		position: relative;
		z-index: 1;
		
		.icon {
			display: none;
			color: white;
			font-size: 14px;
			animation: checkmark-pop 0.3s cubic-bezier(0.68, -0.55, 0.265, 1.55);
		}
	}

	.checkbox-label {
		font-size: 15px;
		color: var(--font-color-primary);
		line-height: 1.5;
	}
	
	// Checked and indeterminate states
	input:checked + .checkbox-box,
	input:indeterminate + .checkbox-box,
	.checkbox-box.is-indeterminate {
		border-color: var(--primary-500);
		
		&::before {
			opacity: 1;
			transform: scale(1);
		}
		
		.checkbox-checkmark .icon {
			display: block;
		}
	}

	// Disabled state
	input:disabled + .checkbox-box {
		background-color: var(--neutral-200);
		border-color: var(--neutral-300);
		cursor: not-allowed;
		
		&::before {
			background: var(--neutral-400);
		}
	}

	input:disabled ~ .checkbox-label {
		color: var(--neutral-400);
		cursor: not-allowed;
	}
}

@keyframes checkmark-pop {
	0% {
		transform: scale(0);
		opacity: 0;
	}
	50% {
		transform: scale(1.2);
	}
	100% {
		transform: scale(1);
		opacity: 1;
	}
}
</style>
