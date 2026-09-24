<template lang="pug">
.KRadiobox-wrapper
	label.KRadiobox.modern-radiobox(
		role="radio"
		:aria-checked="internalModel === value"
		:aria-disabled="disabled"
		tabindex="0"
		@keydown.space.prevent="internalModel = value"
	)
		input(type="radio" v-model="internalModel" :value="value" :disabled="disabled" tabindex="-1")
		.radiobox-box(:class="validation ? `is-${validation}` : ''")
			.radiobox-checkmark
				KIcon.icon(iconname="check")
		.radiobox-label(v-if="$slots.label || $slots.default || label")
			slot(name="label")
				slot
					| {{ label }}
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { computed } from 'vue'

const props = defineProps<{
	modelValue?: any
	model?: any
	value?: any
	disabled?: boolean
	label?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}>()

const emit = defineEmits<{
	(e: 'update:modelValue', value: any): void
	(e: 'update:model', value: any): void
}>()

const internalModel = computed({
	get: () => props.modelValue !== undefined ? props.modelValue : props.model,
	set: (val) => {
		emit('update:model', val)
		emit('update:modelValue', val)
	}
})
</script>

<style lang="scss" scoped>
.KRadiobox.modern-radiobox {
	display: flex;
	align-items: center;
	gap: var(--gap-sm);
	cursor: pointer;
	user-select: none;
	transition: all var(--transition-fast);

	&:hover {
		.radiobox-box {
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
	
	.radiobox-box {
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
	
	.radiobox-checkmark {
		position: relative;
		z-index: 1;
		
		.icon {
			display: none;
			color: white;
			font-size: 14px;
			animation: checkmark-pop 0.3s cubic-bezier(0.68, -0.55, 0.265, 1.55);
		}
	}

	.radiobox-label {
		font-size: 15px;
		color: var(--font-color-primary);
		line-height: 1.5;
	}
	
	// Checked state
	input:checked + .radiobox-box {
		border-color: var(--primary-500);
		
		&::before {
			opacity: 1;
			transform: scale(1);
		}
		
		.radiobox-checkmark .icon {
			display: block;
		}
	}

	// Disabled state
	input:disabled + .radiobox-box {
		background-color: var(--neutral-200);
		border-color: var(--neutral-300);
		cursor: not-allowed;
		
		&::before {
			background: var(--neutral-400);
		}
	}

	input:disabled ~ .radiobox-label {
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
