import { computed, ref, watch } from 'vue'


export interface KMaskTextboxProps {
	label?: string
	modelValue?: string
	placeholder?: string
	showClear?: boolean
	mask: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}

export interface KMaskTextboxEmits {
	(e: 'update:modelValue', value: string): void
}

export const KMaskTextboxDefaultProps = {
	label: {
		type: String,
		default: '',
	},
	modelValue: {
		type: String,
		default: '',
	},
	placeholder: {
		type: String,
		default: '',
	},
	showClear: {
		type: Boolean,
		default: false,
	},
	mask: {
		type: String,
		required: true,
	},
	validation: {
		type: String as import('vue').PropType<KMaskTextboxProps['validation']>,
		default: null,
		validator: (value: string) => [null, 'success', 'warning', 'error'].includes(value)
	},
	validationText: {
		type: String,
		default: ''
	}
}

/**
 * Pattern definition for mask characters
 */
interface MaskPatternDef {
	pattern: RegExp
	length: number
	validate?: (value: string) => boolean
	convert?: (value: string) => string
}

/**
 * Get the mask pattern definition at a given position
 * Supports both single-char (9, A, a, L, *) and multi-char (DD, MM, YYYY, HH, mm, ss) patterns
 */
function getMaskPatternDef(mask: string, position: number): MaskPatternDef | null {
	const remaining = mask.substring(position)

	// Check multi-character patterns first
	if (remaining.startsWith('YYYY')) {
		return {
			pattern: /[0-9]/,
			length: 4,
		}
	}

	if (remaining.startsWith('DD')) {
		return {
			pattern: /[0-9]/,
			length: 2,
			validate: (val) => {
				const d = Number(val)
				return val.length === 1 ? d <= 3 : d >= 1 && d <= 31
			}
		}
	}

	if (remaining.startsWith('MM')) {
		return {
			pattern: /[0-9]/,
			length: 2,
			validate: (val) => {
				const m = Number(val)
				return val.length === 1 ? m <= 1 : m >= 1 && m <= 12
			}
		}
	}

	if (remaining.startsWith('HH')) {
		return {
			pattern: /[0-9]/,
			length: 2,
			validate: (val) => {
				const h = Number(val)
				return val.length === 1 ? h <= 2 : h >= 0 && h <= 23
			}
		}
	}

	// mm and ss - check they're not part of a larger pattern
	if (remaining.length >= 2 && remaining.startsWith('mm') &&
		(position === 0 || mask[position - 1] !== 'm')) {
		return {
			pattern: /[0-9]/,
			length: 2,
			validate: (val) => {
				const s = Number(val)
				return val.length === 1 ? s <= 5 : s >= 0 && s <= 59
			}
		}
	}

	if (remaining.length >= 2 && remaining.startsWith('ss') &&
		(position === 0 || mask[position - 1] !== 's')) {
		return {
			pattern: /[0-9]/,
			length: 2,
			validate: (val) => {
				const s = Number(val)
				return val.length === 1 ? s <= 5 : s >= 0 && s <= 59
			}
		}
	}

	// Single character patterns
	const char = mask[position]
	switch (char) {
		case '9':
		case '#':
			return { pattern: /[0-9]/, length: 1 }
		case 'A':
			return {
				pattern: /[a-zA-Z]/,
				length: 1,
				convert: (val) => val.toUpperCase()
			}
		case 'a':
			return {
				pattern: /[a-zA-Z]/,
				length: 1,
				convert: (val) => val.toLowerCase()
			}
		case 'L':
			return { pattern: /[a-zA-Z]/, length: 1 }
		case '*':
			return { pattern: /[0-9a-zA-Z]/, length: 1 }
		default:
			return null // Literal character
	}
}

/**
 * Check if position in mask is a pattern (not a literal)
 */
function isMaskPattern(mask: string, position: number): boolean {
	return getMaskPatternDef(mask, position) !== null
}

/**
 * Get the length of the pattern at this position
 */
function getPatternLength(mask: string, position: number): number {
	const def = getMaskPatternDef(mask, position)
	return def ? def.length : 1
}

/**
 * Apply mask to raw input value with case conversion
 * Does NOT validate - just formats the input
 */
export function applyMask(rawValue: string, mask: string): string {
	if (!rawValue) return ''
	let result = ''
	let valueIndex = 0
	let maskIndex = 0

	// Process character by character, strictly following the mask
	while (maskIndex < mask.length && valueIndex < rawValue.length) {
		const patternDef = getMaskPatternDef(mask, maskIndex)

		if (patternDef === null) {
			// Literal character - auto-insert
			result += mask[maskIndex]
			maskIndex++
		} else {
			// Pattern character - collect characters for this pattern
			let patternValue = ''
			let collected = 0

			while (collected < patternDef.length && valueIndex < rawValue.length) {
				const inputChar = rawValue[valueIndex]

				if (patternDef.pattern.test(inputChar)) {
					let charToAdd = inputChar
					// Apply case conversion if defined
					if (patternDef.convert) {
						charToAdd = patternDef.convert(inputChar)
					}
					const candidate = patternValue + charToAdd
					if (!patternDef.validate || patternDef.validate(candidate)) {
						patternValue = candidate
						collected++
					}
					valueIndex++
				} else {
					// Invalid character - skip it
					valueIndex++
				}
			}

			// Add the collected value (no validation check here - allow partial)
			if (patternValue.length > 0) {
				result += patternValue
			}

			maskIndex += patternDef.length

			// If we didn't collect any characters, stop
			if (collected === 0) break
		}
	}

	// Add any remaining literal characters at the end if we've consumed all input
	while (maskIndex < mask.length && !isMaskPattern(mask, maskIndex)) {
		result += mask[maskIndex]
		maskIndex++
	}

	return result
}

/**
 * Extract raw value from masked value
 * Removes all literal characters, keeps only user input
 */
export function extractRawValue(maskedValue: string, mask: string): string {
	let raw = ''
	let maskIndex = 0
	let valueIndex = 0

	while (valueIndex < maskedValue.length && maskIndex < mask.length) {
		const patternDef = getMaskPatternDef(mask, maskIndex)

		if (patternDef === null) {
			// Literal character - skip it in the value
			if (maskedValue[valueIndex] === mask[maskIndex]) {
				valueIndex++
			}
			maskIndex++
		} else {
			// Pattern - extract the characters
			for (let i = 0; i < patternDef.length && valueIndex < maskedValue.length; i++) {
				raw += maskedValue[valueIndex]
				valueIndex++
			}
			maskIndex += patternDef.length
		}
	}

	return raw
}

/**
 * Handle input event - apply mask to new value
 * Strictly enforces mask length - prevents input beyond mask pattern
 */
export function handleMaskInput(newValue: string, mask: string, currentValue: string): string {
	// If user is trying to input beyond mask length, reject by returning current value
	const maxMaskLength = mask.length
	if (newValue.length > maxMaskLength) {
		return currentValue
	}

	// Extract raw characters from the new value
	const raw = extractRawValue(newValue, mask)

	// Apply mask to raw value (with case conversion)
	const masked = applyMask(raw, mask)

	// Double-check: never return value longer than mask
	if (masked.length > maxMaskLength) {
		return currentValue
	}

	return masked
}

export function useKMaskTextboxLogic(props: KMaskTextboxProps, emit: KMaskTextboxEmits) {
	const internalValue = ref('')

	// Sync internalValue when modelValue or mask props change
	watch(() => [props.modelValue, props.mask], () => {
		const raw = extractRawValue(internalValue.value, props.mask)
		if (raw !== props.modelValue || internalValue.value === '') {
			internalValue.value = applyMask(props.modelValue || '', props.mask)
		} else {
			// If only the mask changed, re-mask the current value
			internalValue.value = applyMask(raw, props.mask)
		}
	}, { immediate: true })

	const maskedValue = computed({
		get: () => internalValue.value,
		set: (newValue: string) => {
			const masked = handleMaskInput(newValue, props.mask, internalValue.value)
			internalValue.value = masked

			// Emit the raw value (without literals) as the model value
			const raw = extractRawValue(masked, props.mask)
			emit('update:modelValue', raw)
		},
	})

	const handleClear = () => {
		internalValue.value = ''
		emit('update:modelValue', '')
	}

	return {
		maskedValue,
		handleClear,
		placeholder: computed(() => props.placeholder || ''),
		showClear: computed(() => props.showClear || false),
	}
}

/**
 * Export getMaskPatternDef for use in templates
 */
export { getMaskPatternDef }
