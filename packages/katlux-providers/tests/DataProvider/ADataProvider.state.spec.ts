import { describe, it, expect } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'

interface ITestRow {
	id: number
	name: string
}

describe('ADataProvider state lifecycle (TASK-096)', () => {
	it('preserves selectedRows, selectAll, unselectedRows, and selectAllScope through getState/setState', () => {
		const provider = new CFlatClientDataProvider<ITestRow>()
		provider.allData = [
			{ id: 1, name: 'Alice' },
			{ id: 2, name: 'Bob' }
		]

		const initialState = provider.getState()
		expect(initialState.selectedRows).toEqual([])
		expect(initialState.selectAll).toBe(false)
		expect(initialState.unselectedRows).toEqual([])
		expect(initialState.selectAllScope).toBe('page')

		const changedKeys: string[][] = []
		provider.onStateChange((_state, keys) => {
			changedKeys.push(keys as string[])
		})

		provider.setState({
			selectedRows: [{ id: 1, name: 'Alice' }],
			selectAll: true,
			unselectedRows: [{ id: 2, name: 'Bob' }],
			selectAllScope: 'all'
		})

		const updated = provider.getState()
		expect(updated.selectedRows).toEqual([{ id: 1, name: 'Alice' }])
		expect(updated.selectAll).toBe(true)
		expect(updated.unselectedRows).toEqual([{ id: 2, name: 'Bob' }])
		expect(updated.selectAllScope).toBe('all')
		expect(changedKeys[0]).toEqual(
			expect.arrayContaining(['selectedRows', 'selectAll', 'unselectedRows', 'selectAllScope'])
		)
	})

	it('serializes and deserializes selection state', () => {
		const provider = new CFlatClientDataProvider<ITestRow>()
		provider.allData = [
			{ id: 1, name: 'Alice' },
			{ id: 2, name: 'Bob' }
		]

		provider.setState({
			selectedRows: [{ id: 1, name: 'Alice' }],
			selectAll: true,
			unselectedRows: [{ id: 2, name: 'Bob' }],
			selectAllScope: 'all'
		})

		const serialized = provider.serializeState()
		const restoredProvider = new CFlatClientDataProvider<ITestRow>()
		restoredProvider.allData = [
			{ id: 1, name: 'Alice' },
			{ id: 2, name: 'Bob' }
		]
		restoredProvider.deserializeState(serialized)

		const restored = restoredProvider.getState()
		expect(restored.selectedRows).toEqual([{ id: 1, name: 'Alice' }])
		expect(restored.selectAll).toBe(true)
		expect(restored.unselectedRows).toEqual([{ id: 2, name: 'Bob' }])
		expect(restored.selectAllScope).toBe('all')
	})
})

