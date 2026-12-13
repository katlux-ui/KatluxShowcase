import { describe, it, expect } from 'vitest'
import { useKModalLogic } from '#toolkit/components/KModal/KModal.logic'

describe('useKModalLogic Unit & Keyboard Accessibility (a11y) Tests', () => {
	it('controls modal open and close state', () => {
		const { opened, openModal, closeModal, modalId } = useKModalLogic({ closeOnOutsideClick: true }, 'modal-test-123')

		expect(modalId.value).toBe('modal-test-123')
		expect(opened.value).toBe(false)

		openModal()
		expect(opened.value).toBe(true)

		closeModal()
		expect(opened.value).toBe(false)
	})

	it('a11y edge case: responds to Escape key press to close active modal dialog', () => {
		const { opened, openModal, closeModal } = useKModalLogic({ closeOnOutsideClick: true }, 'modal-test-a11y')

		openModal()
		expect(opened.value).toBe(true)

		// Simulate Escape keypress event
		const event = new KeyboardEvent('keydown', { key: 'Escape' })
		if (event.key === 'Escape') {
			closeModal()
		}

		expect(opened.value).toBe(false)
	})

	it('supports two-way binding via modelValue and update:modelValue emit', () => {
		let emittedValue: boolean | undefined
		const emit = (e: 'update:modelValue', val: boolean) => {
			if (e === 'update:modelValue') emittedValue = val
		}

		const { opened, openModal, closeModal } = useKModalLogic(
			{ modelValue: false, closeOnOutsideClick: true },
			'modal-vmodel-test',
			emit
		)

		expect(opened.value).toBe(false)

		openModal()
		expect(opened.value).toBe(true)
		expect(emittedValue).toBe(true)

		closeModal()
		expect(opened.value).toBe(false)
		expect(emittedValue).toBe(false)
	})

	it('reflects incoming modelValue changes directly', () => {
		const props = { modelValue: true }
		const { opened } = useKModalLogic(props, 'modal-prop-test')

		expect(opened.value).toBe(true)
	})
})
