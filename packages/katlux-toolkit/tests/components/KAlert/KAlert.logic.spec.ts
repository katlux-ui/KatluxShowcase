import { describe, it, expect, vi } from 'vitest'
import { useKAlertLogic } from '#toolkit/components/KAlert/KAlert.logic'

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
		expect(icon.value).toBe('info')
	})

	it('success type shows check icon', () => {
		const { icon } = useKAlertLogic({ type: 'success' }, vi.fn())
		expect(icon.value).toBe('check')
	})

	it('warning type shows warning icon', () => {
		const { icon } = useKAlertLogic({ type: 'warning' }, vi.fn())
		expect(icon.value).toBe('warning')
	})

	it('danger type shows close icon', () => {
		const { icon } = useKAlertLogic({ type: 'danger' }, vi.fn())
		expect(icon.value).toBe('close')
	})

	it('allows custom icon override via icon prop', () => {
		const { icon } = useKAlertLogic({ type: 'info', icon: 'bell' }, vi.fn())
		expect(icon.value).toBe('bell')
	})

	it('supports hideIcon to suppress icon', () => {
		const { icon } = useKAlertLogic({ type: 'info', hideIcon: true }, vi.fn())
		expect(icon.value).toBe('')
	})

	it('respects initial modelValue', () => {
		const { visible } = useKAlertLogic({ type: 'info', modelValue: false }, vi.fn())
		expect(visible.value).toBe(false)
	})

	it('dismiss emits update:modelValue false', () => {
		const emit = vi.fn()
		const { visible, dismiss } = useKAlertLogic({ type: 'info', dismissible: true, modelValue: true }, emit)
		dismiss()
		expect(visible.value).toBe(false)
		expect(emit).toHaveBeenCalledWith('update:modelValue', false)
		expect(emit).toHaveBeenCalledWith('dismiss')
	})
})
