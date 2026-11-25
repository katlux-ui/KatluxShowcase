import { describe, it, expect } from 'vitest'
import { resolveElements } from '../../src/runtime/utils/dom'

describe('dom.ts branch coverage', () => {
	it('resolveElements handles null, arrays, Elements, and Vue fragment/component vnodes', () => {
		expect(resolveElements(null)).toEqual([])

		const div = document.createElement('div')
		const span = document.createElement('span')
		expect(resolveElements(div)).toEqual([div])
		expect(resolveElements([div, span])).toEqual([div, span])

		// Fragment with el + anchor
		const parent = document.createElement('div')
		const start = document.createTextNode('start')
		const mid = document.createElement('p')
		const end = document.createTextNode('end')
		parent.append(start, mid, end)
		expect(resolveElements({ $: { subTree: { el: start, anchor: end } } })).toEqual([mid])

		// Component subTree with el
		expect(resolveElements({ $: { subTree: { el: div } } })).toEqual([div])

		// Children array
		expect(resolveElements({ $: { subTree: { children: [{ el: span }, null] } } })).toEqual([span])
	})
})

