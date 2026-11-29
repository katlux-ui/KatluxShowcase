import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { clickOutside } from '../../src/runtime/directives/clickOutside'

describe('clickOutside directive branch coverage', () => {
	it('returns empty object from getSSRProps', () => {
		expect(clickOutside.getSSRProps?.({} as any, {} as any)).toEqual({})
	})

	it('handles mounted, updated, unmounted, function handler, and each extraInside matcher variant', () => {
		const el = document.createElement('div')
		const insideChild = document.createElement('span')
		el.appendChild(insideChild)
		const selectorEl = document.createElement('div')
		selectorEl.className = 'extra-inside'
		const refEl = document.createElement('div')
		const compEl = document.createElement('div')
		const fnEl = document.createElement('div')
		const outsideEl = document.createElement('button')
		document.body.append(el, selectorEl, refEl, compEl, fnEl, outsideEl)

		try {
			const handler = vi.fn()
			clickOutside.mounted?.(el, { value: handler } as any, {} as any, null)

			// Click inside el -> ignored
			insideChild.dispatchEvent(new MouseEvent('click', { bubbles: true }))
			expect(handler).not.toHaveBeenCalled()

			// Click and contextmenu outside -> triggers handler with the dispatched event
			const outsideClick = new MouseEvent('click', { bubbles: true })
			outsideEl.dispatchEvent(outsideClick)
			expect(handler).toHaveBeenCalledTimes(1)
			expect(handler).toHaveBeenLastCalledWith(outsideClick)

			const outsideContextMenu = new MouseEvent('contextmenu', { bubbles: true })
			outsideEl.dispatchEvent(outsideContextMenu)
			expect(handler).toHaveBeenCalledTimes(2)
			expect(handler).toHaveBeenLastCalledWith(outsideContextMenu)

			// Update to object binding with distinct targets for every extraInside variant
			const handler2 = vi.fn()
			const extraRef = ref(refEl)
			const compLike = { $el: compEl }
			const fnMatcher = vi.fn((t: HTMLElement) => t === fnEl)
			clickOutside.updated?.(el, {
				value: {
					handler: handler2,
					extraInside: ['.extra-inside', extraRef, compLike, fnMatcher, null]
				}
			} as any, {} as any, null as any)

			// Clicking each distinct extraInside target must be ignored
			selectorEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
			refEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
			compEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
			fnEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
			expect(handler2).not.toHaveBeenCalled()
			expect(fnMatcher).toHaveBeenCalledWith(fnEl)

			// Click outside all targets -> triggers handler2 and not old handler
			const outsideClick2 = new MouseEvent('click', { bubbles: true })
			outsideEl.dispatchEvent(outsideClick2)
			expect(handler2).toHaveBeenCalledTimes(1)
			expect(handler2).toHaveBeenLastCalledWith(outsideClick2)
			expect(handler).toHaveBeenCalledTimes(2)

			// Invalid binding value -> safely ignored without firing previous handlers
			clickOutside.updated?.(el, { value: 'invalid' } as any, {} as any, null as any)
			outsideEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
			expect(handler2).toHaveBeenCalledTimes(1)
			expect(handler).toHaveBeenCalledTimes(2)

			// Unmount removes document listeners and cleans up internal references
			clickOutside.updated?.(el, { value: handler2 } as any, {} as any, null as any)
			clickOutside.unmounted?.(el, {} as any, {} as any, null as any)
			expect(el._clickOutside).toBeUndefined()
			expect(el._clickOutsideBinding).toBeUndefined()

			outsideEl.dispatchEvent(new MouseEvent('click', { bubbles: true }))
			outsideEl.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))
			expect(handler2).toHaveBeenCalledTimes(1)
		} finally {
			el.remove()
			selectorEl.remove()
			refEl.remove()
			compEl.remove()
			fnEl.remove()
			outsideEl.remove()
		}
	})
})

