import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { resolveModalTeleportTarget, resolveElements } from '#toolkit/utils/dom'

describe('dom utils branch coverage', () => {
	it('resolveModalTeleportTarget handles explicit target, existing portal element, missing portal, and empty id', () => {
		expect(resolveModalTeleportTarget('#custom', 'modal-1')).toBe('#custom')
		expect(resolveModalTeleportTarget(undefined, '')).toBe('body')
		expect(resolveModalTeleportTarget(undefined, ref('non-existent'))).toBe('body')

		const el = document.createElement('div')
		el.id = 'modal-portal-1'
		document.body.appendChild(el)
		expect(resolveModalTeleportTarget(undefined, ref('modal-portal-1'))).toBe('#modal-portal-1')
		document.body.removeChild(el)
	})

	it('resolveElements handles null, arrays, elements, and vnodes', () => {
		expect(resolveElements(null)).toEqual([])
		const div = document.createElement('div')
		expect(resolveElements(div)).toEqual([div])
		expect(resolveElements([div, null])).toEqual([div])

		// Fragment vnode with el and anchor
		const parent = document.createElement('div')
		const c1 = document.createElement('span')
		const c2 = document.createElement('b')
		parent.appendChild(c1)
		parent.appendChild(c2)
		const frag = { $: { subTree: { el: c1, anchor: c2 } } }
		expect(resolveElements(frag)).toEqual([c1, c2])
	})
})

