import { describe, it, expect, vi } from 'vitest'
import { useKAlertLogic } from './KAlert.logic'

describe('KAlert Logic', () => {
	it('is visible by default', () => {
		const { visible } = useKAlertLogic({ type: 'info' }, vi.fn())
		expect(visible.value).toBe(true)
	})

	it('dismiss() hides the alert and emits dismiss event', () => {
		const emit = vi.fn()
		const { visible, dismiss } = useKAlertLogic({ type: 'info', dismissible: true }, emit)
		dismiss()
		expect(visible.value).toBe(false)
		expect(emit).toHaveBeenCalledWith('dismiss')
	})

	it('shows correct icon for each type', () => {
		const types = ['info', 'success', 'warning', 'danger'] as const
		types.forEach(type => {
			const { icon } = useKAlertLogic({ type }, vi.fn())
			expect(icon.value).toBeTruthy()
		})
	})

	it('defaults to info icon when type is not specified', () => {
		const { icon } = useKAlertLogic({}, vi.fn())
		expect(icon.value).toBe('ℹ️')
	})

	it('success type shows checkmark icon', () => {
		const { icon } = useKAlertLogic({ type: 'success' }, vi.fn())
		expect(icon.value).toBe('✅')
	})

	it('warning type shows warning icon', () => {
		const { icon } = useKAlertLogic({ type: 'warning' }, vi.fn())
		expect(icon.value).toBe('⚠️')
	})

	it('danger type shows error icon', () => {
		const { icon } = useKAlertLogic({ type: 'danger' }, vi.fn())
		expect(icon.value).toBe('❌')
	})
})
