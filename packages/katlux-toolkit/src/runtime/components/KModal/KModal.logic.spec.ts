import { describe, it, expect } from 'vitest'
import { useKModalLogic } from './KModal.logic'

describe('useKModalLogic Unit Tests', () => {
	it('controls modal open and close state', () => {
		const { opened, openModal, closeModal, modalId } = useKModalLogic({ closeOnOutsideClick: true }, 'modal-test-123')

		expect(modalId.value).toBe('modal-test-123')
		expect(opened.value).toBe(false)

		openModal()
		expect(opened.value).toBe(true)

		closeModal()
		expect(opened.value).toBe(false)
	})
})
