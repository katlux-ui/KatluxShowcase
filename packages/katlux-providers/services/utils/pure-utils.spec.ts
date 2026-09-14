import { describe, it, expect, vi } from 'vitest'
import { sortData } from './sortLogic'
import { debounce, useDebounce } from './debounce'
import { filterData } from './filterLogic'
import { EDataFilterOperator } from '../types'

describe('Pure Utilities in @katlux/providers (Issue 11 & 12)', () => {
	describe('sortData (sortLogic.ts)', () => {
		it('sorts numbers in ascending and descending order', () => {
			const rows = [{ id: 3 }, { id: 1 }, { id: 2 }]
			const asc = sortData([{ field: 'id', direction: 'asc' }], rows)
			expect(asc.map(r => r.id)).toEqual([1, 2, 3])

			const desc = sortData([{ field: 'id', direction: 'desc' }], rows)
			expect(desc.map(r => r.id)).toEqual([3, 2, 1])
		})

		it('handles nullish values gracefully', () => {
			const rows = [{ val: 10 }, { val: null }, { val: 5 }, { val: undefined }]
			const asc = sortData([{ field: 'val', direction: 'asc' }], rows)
			expect(asc[0].val).toBeNull()
			expect(asc[1].val).toBeUndefined()
			expect(asc[2].val).toBe(5)
			expect(asc[3].val).toBe(10)
		})
	})

	describe('debounce (debounce.ts)', () => {
		it('debounces function execution by specified delay', async () => {
			vi.useFakeTimers()
			const fn = vi.fn()
			const debounced = debounce(fn, 100)

			debounced(1)
			debounced(2)
			debounced(3)

			expect(fn).not.toHaveBeenCalled()
			vi.advanceTimersByTime(99)
			expect(fn).not.toHaveBeenCalled()

			vi.advanceTimersByTime(1)
			expect(fn).toHaveBeenCalledOnce()
			expect(fn).toHaveBeenCalledWith(3)

			vi.useRealTimers()
		})

		it('cancels pending execution via debounced.cancel()', () => {
			vi.useFakeTimers()
			const fn = vi.fn()
			const debounced = debounce(fn, 100)

			debounced(1)
			debounced.cancel()

			vi.advanceTimersByTime(200)
			expect(fn).not.toHaveBeenCalled()

			vi.useRealTimers()
		})
	})

	describe('filterData (filterLogic.ts)', () => {
		it('filters flat rows with equal and contains operators', () => {
			const rows = [
				{ id: 1, name: 'Alice', role: 'admin' },
				{ id: 2, name: 'Bob', role: 'user' },
				{ id: 3, name: 'Charlie', role: 'user' }
			]

			const { results: roleResults } = filterData(rows, {
				active: true,
				operator: EDataFilterOperator.Equal,
				field: { role: 'user' }
			})
			expect(roleResults.map(r => r.name)).toEqual(['Bob', 'Charlie'])

			const { results: nameResults } = filterData(rows, {
				active: true,
				operator: EDataFilterOperator.In,
				field: { name: 'li' }
			})
			expect(nameResults.map(r => r.name)).toEqual(['Alice', 'Charlie'])
		})
	})
})
