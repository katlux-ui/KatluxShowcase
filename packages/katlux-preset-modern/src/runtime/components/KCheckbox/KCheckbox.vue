<template lang="pug">
.KCheckbox-wrapper
	label.KCheckbox.modern-checkbox
		input(type="checkbox" v-model="formattedModel" :value="checkboxValue" :disabled="isDisabled")
		.checkbox-box(:class="validation ? `is-${validation}` : ''")
			.checkbox-checkmark
				KIcon.icon(iconname="check")
		.checkbox-label(v-if="$slots.label || $slots.default || label")
			slot(name="label")
				slot
					| {{ label }}
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { computed } from 'vue'
// Modern template for KCheckbox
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

const formattedModel = computed({
	get: () => props.model,
	set: (value) => emit('update:model', value)
})
</script>

<style lang="scss" scoped>
.KCheckbox.modern-checkbox {
	display: flex;
	align-items: center;
	gap: var(--gap-sm);
	cursor: pointer;
	user-select: none;
	transition: all var(--transition-fast);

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
	
	// Checked state
	input:checked + .checkbox-box {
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
