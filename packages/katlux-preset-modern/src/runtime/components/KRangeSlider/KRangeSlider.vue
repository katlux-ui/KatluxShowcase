<template lang="pug">
.KRangeSlider(:class="{ disabled: isDisabled }")
	label.k-input-label(v-if="label") {{ label }}
	.slider-container(@click="handleTrackClick")
		.slider-track
		.slider-range(:style="{ '--range-start': minPercent + '%', '--range-width': (maxPercent - minPercent) + '%' }")
		input.slider-input.slider-min(
			type="range"
			:min="rangeMin"
			:max="rangeMax"
			:step="rangeStep"
			:value="currentMinValue"
			:disabled="isDisabled"
			@input="updateMinValue"
		)
		input.slider-input.slider-max(
			type="range"
			:min="rangeMin"
			:max="rangeMax"
			:step="rangeStep"
			:value="currentMaxValue"
			:disabled="isDisabled"
			@input="updateMaxValue"
		)
</template>

<script lang="ts" setup>
import { computed } from 'vue'

// Modern template for KRangeSlider
const props = defineProps<{
	label?: string
	rangeMin: number
	rangeMax: number
	rangeStep: number
	isDisabled: boolean
	currentMinValue: number
	currentMaxValue: number
	minPercent: number
	maxPercent: number
}>()

const emit = defineEmits<{
	(e: 'update:minValue', value: number): void
	(e: 'update:maxValue', value: number): void
}>()

const updateMinValue = (event: Event) => {
	const value = parseFloat((event.target as HTMLInputElement).value)
	// Ensure min doesn't exceed max
	if (value <= props.currentMaxValue) {
		emit('update:minValue', value)
	}
}

const updateMaxValue = (event: Event) => {
	const value = parseFloat((event.target as HTMLInputElement).value)
	// Ensure max doesn't go below min
	if (value >= props.currentMinValue) {
		emit('update:maxValue', value)
	}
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
	
	// Determine which handle is closer
	const distanceToMin = Math.abs(value - props.currentMinValue)
	const distanceToMax = Math.abs(value - props.currentMaxValue)
	
	if (distanceToMin < distanceToMax) {
		// Move min handle
		if (value <= props.currentMaxValue) {
			emit('update:minValue', value)
		}
	} else {
		// Move max handle
		if (value >= props.currentMinValue) {
			emit('update:maxValue', value)
		}
	}
}
</script>

<style lang="scss" scoped>
.KRangeSlider {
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
	
	.slider-range {
		position: absolute;
		height: 8px;
		left: var(--range-start, 0%);
		width: var(--range-width, 0%);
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
	
	.slider-min {
		z-index: 3;
	}
	
	.slider-max {
		z-index: 4;
	}
}
</style>
