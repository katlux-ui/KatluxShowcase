<template lang="pug">
.KSlider(:class="{ disabled: isDisabled }")
	label.k-input-label(v-if="label") {{ label }}
	.slider-container(@click="handleTrackClick")
		.slider-track
		.slider-fill(:style="{ '--slider-fill': valuePercent + '%' }")
		input.slider-input(
			type="range"
			:min="rangeMin"
			:max="rangeMax"
			:step="rangeStep"
			:value="currentValue"
			:disabled="isDisabled"
			@input="updateValue"
		)
</template>

<script lang="ts" setup>
import { computed } from 'vue'

// Modern template for KSlider
const props = defineProps<{
	label?: string
	rangeMin: number
	rangeMax: number
	rangeStep: number
	isDisabled: boolean
	currentValue: number
	valuePercent: number
}>()

const emit = defineEmits<{
	(e: 'update:value', value: number): void
}>()

const updateValue = (event: Event) => {
	const value = parseFloat((event.target as HTMLInputElement).value)
	emit('update:value', value)
}

const handleTrackClick = (event: MouseEvent) => {
	if (props.isDisabled) return
	
	const target = event.currentTarget as HTMLElement
	const rect = target.getBoundingClientRect()
	const clickX = event.clientX - rect.left
	const percentage = clickX / rect.width
	const rawValue = props.rangeMin + (percentage * (props.rangeMax - props.rangeMin))
	
	// Round to step
	const steppedValue = Math.round(rawValue / props.rangeStep) * props.rangeStep
	const value = Math.max(props.rangeMin, Math.min(props.rangeMax, steppedValue))
	
	emit('update:value', value)
}
</script>

<style lang="scss" scoped>
.KSlider {
	position: relative;
	padding: 20px 0;
	
	&.disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.k-input-label {
		font-size: var(--font-size-sm, 13px);
		color: var(--input-label-color, var(--font-color-primary, currentColor));
		margin-bottom: 8px;
		display: block;
		font-weight: 500;
		line-height: 1.4;
	}
	
	.slider-container {
		position: relative;
		height: 8px;
		cursor: pointer;
	}
	
	.slider-track {
		position: absolute;
		width: 100%;
		height: 8px;
		background: linear-gradient(to right, var(--neutral-200), var(--neutral-300));
		border-radius: 4px;
		box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.1);
	}
	
	.slider-fill {
		position: absolute;
		height: 8px;
		width: var(--slider-fill, 0%);
		background: linear-gradient(90deg, var(--primary-400), var(--primary-600));
		border-radius: 4px;
		z-index: 1;
		box-shadow: 0 2px 8px rgba(var(--primary-500-rgb), 0.3);
	}
	
	.slider-input {
		position: absolute;
		width: 100%;
		height: 4px;
		background: transparent;
		pointer-events: none;
		-webkit-appearance: none;
		appearance: none;
		
		&::-webkit-slider-thumb {
			-webkit-appearance: none;
			appearance: none;
			width: 22px;
			height: 22px;
			background: linear-gradient(135deg, var(--primary-400), var(--primary-600));
			border: 3px solid white;
			border-radius: 50%;
			cursor: pointer;
			pointer-events: auto;
			box-shadow: 0 3px 8px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.1);
			transition: all 0.2s ease;
			
			&:hover {
				transform: scale(1.2);
				box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3), 0 0 0 2px var(--primary-200);
			}
			
			&:active {
				transform: scale(1.1);
			}
		}
		
		&::-moz-range-thumb {
			width: 22px;
			height: 22px;
			background: linear-gradient(135deg, var(--primary-400), var(--primary-600));
			border: 3px solid white;
			border-radius: 50%;
			cursor: pointer;
			pointer-events: auto;
			box-shadow: 0 3px 8px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.1);
			transition: all 0.2s ease;
			
			&:hover {
				transform: scale(1.2);
				box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3), 0 0 0 2px var(--primary-200);
			}
			
			&:active {
				transform: scale(1.1);
			}
		}
		
		&:disabled {
			cursor: not-allowed;
			
			&::-webkit-slider-thumb {
				cursor: not-allowed;
			}
			
			&::-moz-range-thumb {
				cursor: not-allowed;
			}
		}
	}
}
</style>
