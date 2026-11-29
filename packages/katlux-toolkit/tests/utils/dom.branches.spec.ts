import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { resolveElements } from '../../src/runtime/utils/dom'

describe('dom.ts branch coverage', () => {
	it('resolveElements handles null, non-element nodes, refs, arrays, and Vue fragment/component vnodes', () => {
		expect(resolveElements(null)).toEqual([])
		expect(resolveElements(undefined)).toEqual([])
		expect(resolveElements(document.createTextNode('plain'))).toEqual([])
		expect(resolveElements({})).toEqual([])

		const div = document.createElement('div')
		const span = document.createElement('span')
		expect(resolveElements(div)).toEqual([div])
		expect(resolveElements(ref(div))).toEqual([div])
		expect(resolveElements([div, null, span])).toEqual([div, span])

		// Component instance with Element $el
		expect(resolveElements({ $el: div })).toEqual([div])

		// Fragment with el + anchor (walks bounded sibling range, skipping text nodes and siblings outside anchor)
		const parent = document.createElement('div')
		const before = document.createElement('em')
		const start = document.createTextNode('start')
		const mid = document.createElement('p')
		const mid2 = document.createElement('b')
		const end = document.createTextNode('end')
		const after = document.createElement('i')
		parent.append(before, start, mid, mid2, end, after)
		expect(resolveElements({ $el: start, $: { subTree: { el: start, anchor: end } } })).toEqual([mid, mid2])
		expect(resolveElements({ $: { subTree: { el: start, anchor: end } } })).toEqual([mid, mid2])

		// Component subTree with direct Element el and nested component.subTree
		expect(resolveElements({ $: { subTree: { el: div } } })).toEqual([div])
		expect(resolveElements({ $: { subTree: { component: { subTree: { el: span } } } } })).toEqual([span])

		// Children array skipping null/primitive entries
		expect(resolveElements({ $: { subTree: { children: [{ el: span }, null, 'text', { el: div }] } } })).toEqual([span, div])
	})
})

