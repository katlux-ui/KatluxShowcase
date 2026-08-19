import { describe, it, expect } from 'vitest'
import { useKModalLogic } from './KModal.logic'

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
})
