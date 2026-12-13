import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKCheckboxLogic } from '#toolkit/components/KCheckbox/KCheckbox.logic'

describe('useKCheckboxLogic Unit Tests', () => {
	it('computes disabled state and label correctly', () => {
		const model = ref(false)
		const { isDisabled, label } = useKCheckboxLogic({ disabled: true, label: 'Accept Terms' }, model)

		expect(isDisabled.value).toBe(true)
		expect(label.value).toBe('Accept Terms')
	})
})
