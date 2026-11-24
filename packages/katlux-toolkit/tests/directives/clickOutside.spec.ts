import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { clickOutside } from '#toolkit/directives/clickOutside'

describe('clickOutside directive', () => {
	let el: HTMLElement
	let outsideEl: HTMLElement

	beforeEach(() => {
		el = document.createElement('div')
		outsideEl = document.createElement('div')
		document.body.appendChild(el)
		document.body.appendChild(outsideEl)
	})

	afterEach(() => {
		if (el.parentNode) document.body.removeChild(el)
		if (outsideEl.parentNode) document.body.removeChild(outsideEl)
		vi.restoreAllMocks()
	})

	it('triggers callback when click occurs outside the element', () => {
		const handler = vi.fn()
		clickOutside.mounted!(el, { value: handler } as any, null as any, null as any)

		// Click inside: should not trigger
		el.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(handler).not.toHaveBeenCalled()

		// Click outside: should trigger
		outsideEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(handler).toHaveBeenCalledTimes(1)

		// Unmount cleans up listener
		clickOutside.unmounted!(el, {} as any, null as any, null as any)
		outsideEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(handler).toHaveBeenCalledTimes(1)
	})

	it('dynamically updates handler via updated hook without tearing down listener', () => {
		const initialHandler = vi.fn()
		const updatedHandler = vi.fn()

		clickOutside.mounted!(el, { value: initialHandler } as any, null as any, null as any)

		// Update directive binding
		clickOutside.updated!(el, { value: updatedHandler } as any, null as any, null as any)

		outsideEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(initialHandler).not.toHaveBeenCalled()
		expect(updatedHandler).toHaveBeenCalledTimes(1)

		clickOutside.unmounted!(el, {} as any, null as any, null as any)
	})
})
