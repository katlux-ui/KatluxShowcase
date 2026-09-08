<template lang="pug">
.KMaskTextbox
	label.k-input-label(v-if="label") {{ label }}
	KTextbox(
		:modelValue="maskedValue"
		:placeholder="placeholder"
		:showClear="showClear"
		:clear="handleClear"
		:maxlength="mask.length"
		:validation="validation"
		:validationText="validationText"
		@update:modelValue="handleUpdate"
		@beforeinput="handleBeforeInput"
	)
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { getMaskPatternDef } from '#toolkit/components/KMaskTextbox/KMaskTextbox.logic'

const props = defineProps<{
	label?: string
	maskedValue: string
	placeholder: string
	showClear: boolean
	mask: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}>()

const emit = defineEmits<{
	(e: 'update:maskedValue', value: string): void
	(e: 'clear'): void
}>()

// Use beforeinput for better validation (fires before input is accepted)
const handleBeforeInput = (event: InputEvent) => {
	if (!event.data || event.inputType !== 'insertText') {
		return // Allow deletions, etc.
	}
	
	const char = event.data
	if (!/[0-9]/.test(char)) {
		return // Not a digit, let through for other patterns
	}
	
	const target = event.target as HTMLInputElement
	const cursorPos = target.selectionStart || 0
	const currentValue = target.value
	
	// Find the mask pattern at cursor position
	let maskIdx = 0
	let valIdx = 0
	
	// Walk through to find where we are in the mask
	while (valIdx < cursorPos && maskIdx < props.mask.length) {
		const def = getMaskPatternDef(props.mask, maskIdx)
		if (def) {
			// Pattern - check how many chars it uses in value
			let consumed = 0
			while (consumed < def.length && valIdx < currentValue.length) {
				if (def.pattern.test(currentValue[valIdx])) {
					consumed++
				}
				valIdx++
				if (valIdx >= cursorPos) break
			}
			maskIdx += def.length
		} else {
			// Literal
			valIdx++
			maskIdx++
		}
	}
	
	// Get pattern at current position
	const patternType = props.mask.substring(maskIdx, maskIdx + 4)
	const digit = parseInt(char, 10)
	
	// Find how many digits already entered for this specific pattern instance
	let digitsInPattern = 0
	let scanIdx = cursorPos
	
	// Count backwards to start of this pattern
	while (scanIdx > 0 && digitsInPattern < 10) {
		scanIdx--
		const ch = currentValue[scanIdx]
		if (/[0-9]/.test(ch)) {
			digitsInPattern++
		} else {
			break // Hit a literal, stop
		}
	}
	
	// Validate based on pattern
	if (patternType.startsWith('DD')) {
		if (digitsInPattern === 0) {
			if (digit > 3) event.preventDefault()
		} else if (digitsInPattern === 1) {
			const firstDigit = parseInt(currentValue[cursorPos - 1], 10)
			if (firstDigit === 0 && digit === 0) event.preventDefault()
			if (firstDigit === 3 && digit > 1) event.preventDefault()
		}
	} else if (patternType.startsWith('MM')) {
		if (digitsInPattern === 0) {
			if (digit > 1) event.preventDefault()
		} else if (digitsInPattern === 1) {
			const firstDigit = parseInt(currentValue[cursorPos - 1], 10)
			if (firstDigit === 0 && digit === 0) event.preventDefault()
			if (firstDigit === 1 && digit > 2) event.preventDefault()
		}
	} else if (patternType.startsWith('HH')) {
		if (digitsInPattern === 0) {
			if (digit > 2) event.preventDefault()
		} else if (digitsInPattern === 1) {
			const firstDigit = parseInt(currentValue[cursorPos - 1], 10)
			if (firstDigit === 2 && digit > 3) event.preventDefault()
		}
	} else if (patternType.startsWith('mm') || patternType.startsWith('ss')) {
		if (digitsInPattern === 0) {
			if (digit > 5) event.preventDefault()
		}
	}
}

const handleUpdate = (value: string) => {
	emit('update:maskedValue', value)
}

const handleClear = () => {
	emit('clear')
}
</script>

<style lang="scss" scoped>
// No additional styles needed - KTextbox handles everything
</style>
