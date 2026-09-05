import { describe, it, expect, vi } from 'vitest'
import { useMultiTabsLogic, type MultiTabsTab } from './MultiTabs.logic'

function makeTab(id: string, title: string): MultiTabsTab {
	return { id, title }
}

describe('MultiTabs Logic', () => {
	it('starts with a default group', () => {
		const emit = vi.fn()
		const { groups } = useMultiTabsLogic({}, emit)
		expect(groups.value.length).toBe(1)
		expect(groups.value[0].id).toBe('default')
	})

	it('addTab adds a tab to the default group', () => {
		const emit = vi.fn()
		const { groups, addTab } = useMultiTabsLogic({}, emit)
		addTab(makeTab('tab-1', 'Home'))
		expect(groups.value[0].tabs.length).toBe(1)
		expect(groups.value[0].tabs[0].id).toBe('tab-1')
	})

	it('addTab opens the newly added tab', () => {
		const emit = vi.fn()
		const { groups, addTab } = useMultiTabsLogic({}, emit)
		addTab(makeTab('tab-1', 'Home'))
		expect(groups.value[0].tabs[0].isOpen).toBe(true)
	})

	it('addTab closes all other tabs when adding a new one', () => {
		const emit = vi.fn()
		const { groups, addTab } = useMultiTabsLogic({}, emit)
		addTab(makeTab('tab-1', 'Home'))
		addTab(makeTab('tab-2', 'About'))
		expect(groups.value[0].tabs[0].isOpen).toBe(false)
		expect(groups.value[0].tabs[1].isOpen).toBe(true)
	})

	it('addTab reopens an existing tab (by id) instead of adding a duplicate', () => {
		const emit = vi.fn()
		const { groups, addTab } = useMultiTabsLogic({}, emit)
		addTab(makeTab('tab-1', 'Home'))
		addTab(makeTab('tab-2', 'About'))
		addTab(makeTab('tab-1', 'Home')) // re-open existing
		expect(groups.value[0].tabs.length).toBe(2)
		expect(groups.value[0].tabs[0].isOpen).toBe(true)
	})

	it('splitScreen adds a new group', () => {
		const emit = vi.fn()
		const { groups, splitScreen } = useMultiTabsLogic({}, emit)
		splitScreen()
		expect(groups.value.length).toBe(2)
	})

	it('splitScreen returns the new group id', () => {
		const emit = vi.fn()
		const { splitScreen } = useMultiTabsLogic({}, emit)
		const id = splitScreen()
		expect(typeof id).toBe('string')
		expect(id.startsWith('group-')).toBe(true)
	})

	it('splitScreen with initialTab populates the new group', () => {
		const emit = vi.fn()
		const { groups, splitScreen } = useMultiTabsLogic({}, emit)
		splitScreen(makeTab('settings', 'Settings'))
		expect(groups.value[1].tabs.length).toBe(1)
		expect(groups.value[1].tabs[0].id).toBe('settings')
	})

	it('closeSplit removes the specified group', () => {
		const emit = vi.fn()
		const { groups, splitScreen, closeSplit } = useMultiTabsLogic({}, emit)
		const newId = splitScreen()
		closeSplit(newId)
		expect(groups.value.every(g => g.id !== newId)).toBe(true)
	})

	it('closeSplit keeps at least one group when all are removed', () => {
		const emit = vi.fn()
		const { groups, closeSplit } = useMultiTabsLogic({}, emit)
		closeSplit('default')
		expect(groups.value.length).toBe(1)
		expect(groups.value[0].id).toBe('default')
	})
})
