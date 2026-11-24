import { describe, it, expect, vi } from 'vitest'
import { useKMultiTabsLogic, type KMultiTabsTab } from '#toolkit/components/KMultiTabs/KMultiTabs.logic'

function makeTab(id: string, title: string): KMultiTabsTab {
	return { id, title }
}

describe('KMultiTabs Logic', () => {
	it('starts with a default group', () => {
		const emit = vi.fn()
		const { groups } = useKMultiTabsLogic({}, emit)
		expect(groups.value.length).toBe(1)
		expect(groups.value[0].id).toBe('default')
	})

	it('addTab adds a tab to the default group', () => {
		const emit = vi.fn()
		const { groups, addTab } = useKMultiTabsLogic({}, emit)
		addTab(makeTab('tab-1', 'Home'))
		expect(groups.value[0].tabs.length).toBe(1)
		expect(groups.value[0].tabs[0].id).toBe('tab-1')
	})

	it('addTab opens the newly added tab', () => {
		const emit = vi.fn()
		const { groups, addTab } = useKMultiTabsLogic({}, emit)
		addTab(makeTab('tab-1', 'Home'))
		expect(groups.value[0].tabs[0].isOpen).toBe(true)
	})

	it('addTab closes all other tabs when adding a new one', () => {
		const emit = vi.fn()
		const { groups, addTab } = useKMultiTabsLogic({}, emit)
		addTab(makeTab('tab-1', 'Home'))
		addTab(makeTab('tab-2', 'About'))
		expect(groups.value[0].tabs[0].isOpen).toBe(false)
		expect(groups.value[0].tabs[1].isOpen).toBe(true)
	})

	it('addTab reopens an existing tab (by id) instead of adding a duplicate', () => {
		const emit = vi.fn()
		const { groups, addTab } = useKMultiTabsLogic({}, emit)
		addTab(makeTab('tab-1', 'Home'))
		addTab(makeTab('tab-2', 'About'))
		addTab(makeTab('tab-1', 'Home')) // re-open existing
		expect(groups.value[0].tabs.length).toBe(2)
		expect(groups.value[0].tabs[0].isOpen).toBe(true)
	})

	it('splitScreen adds a new group', () => {
		const emit = vi.fn()
		const { groups, splitScreen } = useKMultiTabsLogic({}, emit)
		splitScreen()
		expect(groups.value.length).toBe(2)
	})

	it('splitScreen returns the new group id', () => {
		const emit = vi.fn()
		const { splitScreen } = useKMultiTabsLogic({}, emit)
		const id = splitScreen()
		expect(typeof id).toBe('string')
		expect(id.startsWith('group-')).toBe(true)
	})

	it('splitScreen with initialTab populates the new group', () => {
		const emit = vi.fn()
		const { groups, splitScreen } = useKMultiTabsLogic({}, emit)
		splitScreen(makeTab('settings', 'Settings'))
		expect(groups.value[1].tabs.length).toBe(1)
		expect(groups.value[1].tabs[0].id).toBe('settings')
	})

	it('closeSplit removes the specified group', () => {
		const emit = vi.fn()
		const { groups, splitScreen, closeSplit } = useKMultiTabsLogic({}, emit)
		const newId = splitScreen()
		closeSplit(newId)
		expect(groups.value.every((g: any) => g.id !== newId)).toBe(true)
	})

	it('closeSplit keeps at least one group when all are removed', () => {
		const emit = vi.fn()
		const { groups, closeSplit } = useKMultiTabsLogic({}, emit)
		closeSplit('default')
		expect(groups.value.length).toBe(1)
		expect(groups.value[0].id).toBe('default')
	})

	it('does NOT mutate modelValue in-place when adding or switching tabs', () => {
		const emit = vi.fn()
		const initialTab = Object.freeze({ id: 'tab-1', title: 'Dashboard', isOpen: true })
		const initialGroup = Object.freeze({ id: 'g1', tabs: Object.freeze([initialTab]) as any })
		const modelValue = Object.freeze([initialGroup])

		const { groups, addTab } = useKMultiTabsLogic({ modelValue }, emit)

		expect(() => {
			addTab({ id: 'tab-2', title: 'Analytics' }, 'g1')
		}).not.toThrow()

		expect(initialTab.isOpen).toBe(true)
		expect(modelValue[0].tabs.length).toBe(1)
		expect(emit).toHaveBeenCalledWith('update:modelValue', expect.any(Array))
		const emittedArg = emit.mock.calls[0][1]
		expect(emittedArg[0].tabs.length).toBe(2)
	})
})
