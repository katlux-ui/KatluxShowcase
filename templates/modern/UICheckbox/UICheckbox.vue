<template lang="pug">
label.UICheckbox.modern-checkbox
	input(type="checkbox" v-model="formattedModel" :value="checkboxValue" :disabled="isDisabled")
	.checkbox-box
		.checkbox-checkmark
			UIIcon.icon(iconname="check")
	.checkbox-label
		slot
</template>

<script lang="ts" setup>
// Modern template for UICheckbox
const props = defineProps<{
	model: any
	checkboxValue: any
	isDisabled: boolean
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
.UICheckbox.modern-checkbox {
	display: flex;
	align-items: center;
	gap: 12px;
	cursor: pointer;
	user-select: none;
	transition: all 0.2s ease;

	&:hover {
		.checkbox-box {
			border-color: #667eea;
			box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
		}
	}
	
	input {
		display: none;
	}
	
	.checkbox-box {
		position: relative;
		width: 22px;
		height: 22px;
		border: 2px solid #d1d5db;
		border-radius: 6px;
		background: white;
		transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
		display: flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;

		&::before {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: 4px;
			background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
			opacity: 0;
			transform: scale(0.8);
			transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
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
		color: #374151;
		line-height: 1.5;
	}
	
	// Checked state
	input:checked + .checkbox-box {
		border-color: #667eea;
		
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
		background-color: #f3f4f6;
		border-color: #e5e7eb;
		cursor: not-allowed;
		
		&::before {
			background: #9ca3af;
		}
	}

	input:disabled ~ .checkbox-label {
		color: #9ca3af;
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
