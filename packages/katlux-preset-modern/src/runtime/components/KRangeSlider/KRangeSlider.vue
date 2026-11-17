<template lang="pug">
.KRangeSlider(:class="{ disabled: isDisabled }")
	label.k-input-label(v-if="label") {{ label }}
	.slider-container
		.slider-track
		.slider-range(:style="{ '--range-start': minPercent + '%', '--range-width': (maxPercent - minPercent) + '%' }")
		input.slider-input.slider-min(
			v-model.number="minInputValue"
			type="range"
			:min="rangeMin"
			:max="rangeMax"
			:step="rangeStep"
			:disabled="isDisabled"
		)
		input.slider-input.slider-max(
			v-model.number="maxInputValue"
			type="range"
			:min="rangeMin"
			:max="rangeMax"
			:step="rangeStep"
			:disabled="isDisabled"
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

const minInputValue = computed({
	get: () => props.currentMinValue,
	set: (val: number) => {
		const numeric = Number(val)
		if (!Number.isNaN(numeric) && numeric <= props.currentMaxValue) {
			emit('update:minValue', numeric)
		}
	}
})

const maxInputValue = computed({
	get: () => props.currentMaxValue,
	set: (val: number) => {
		const numeric = Number(val)
		if (!Number.isNaN(numeric) && numeric >= props.currentMinValue) {
			emit('update:maxValue', numeric)
		}
	}
})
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
