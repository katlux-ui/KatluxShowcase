import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { clickOutside } from '../../src/runtime/directives/clickOutside'

describe('clickOutside directive branch coverage', () => {
	it('returns empty object from getSSRProps', () => {
		expect(clickOutside.getSSRProps?.({} as any, {} as any)).toEqual({})
	})

	it('handles mounted, updated, unmounted, function handler, and object handler with extraInside', () => {
		const el = document.createElement('div')
		const insideChild = document.createElement('span')
		el.appendChild(insideChild)
		const extraEl = document.createElement('div')
		extraEl.className = 'extra-inside'
		const outsideEl = document.createElement('button')
		document.body.appendChild(el)
		document.body.appendChild(extraEl)
		document.body.appendChild(outsideEl)

		const handler = vi.fn()
		clickOutside.mounted?.(el, { value: handler } as any, {} as any, null)

		// Click inside el -> ignored
		insideChild.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(handler).not.toHaveBeenCalled()

		// Click outside -> triggers handler
		outsideEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(handler).toHaveBeenCalledTimes(1)

		// Update to object binding with extraInside variants
		const handler2 = vi.fn()
		const extraRef = ref(extraEl)
		const compLike = { $el: extraEl }
		const fnMatcher = vi.fn((t: HTMLElement) => t === extraEl)
		clickOutside.updated?.(el, {
			value: {
				handler: handler2,
				extraInside: ['.extra-inside', extraRef, compLike, fnMatcher, null]
			}
		} as any, {} as any, null as any)

		// Click on extraEl -> ignored
		extraEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(handler2).not.toHaveBeenCalled()

		// Click outside -> triggers handler2
		outsideEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(handler2).toHaveBeenCalledTimes(1)

		// Invalid binding value -> no-op
		clickOutside.updated?.(el, { value: 'invalid' } as any, {} as any, null as any)
		outsideEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))

		clickOutside.unmounted?.(el, {} as any, {} as any, null as any)
		document.body.removeChild(el)
		document.body.removeChild(extraEl)
		document.body.removeChild(outsideEl)
	})
})

