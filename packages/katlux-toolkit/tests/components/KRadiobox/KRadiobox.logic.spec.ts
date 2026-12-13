import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKRadioboxLogic } from '#toolkit/components/KRadiobox/KRadiobox.logic'

describe('useKRadioboxLogic Unit Tests', () => {
	it('passes through label and value props correctly', () => {
		const model = ref('option_a')
		const result = useKRadioboxLogic({ label: 'Option A', value: 'option_a', disabled: false }, model)

		expect(result.label).toBe('Option A')
		expect(result.value).toBe('option_a')
	})
})
