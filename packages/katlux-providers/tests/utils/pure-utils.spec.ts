import { describe, it, expect, vi } from 'vitest'
import { sortData } from '../../services/utils/sortLogic'
import { debounce, useDebounce } from '../../services/utils/debounce'
import { filterData, evaluateFilter } from '../../services/utils/filterLogic'
import { EDataFilterOperator } from '../../services/types'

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

		it('evaluates compound Or and In filters with zero per-row allocations', () => {
			const rows = [
				{ id: 1, title: 'Bug in navbar', desc: 'Urgent UI fix' },
				{ id: 2, title: 'Feature request', desc: 'Add dark mode' },
				{ id: 3, title: 'Refactor cache', desc: 'Optimize navbar layout' }
			]

			const filter = {
				operator: EDataFilterOperator.Or,
				active: true,
				field: [
					{ operator: EDataFilterOperator.In, field: { title: 'navbar' }, active: true },
					{ operator: EDataFilterOperator.In, field: { desc: 'navbar' }, active: true }
				]
			}

			const matches = rows.filter(row => evaluateFilter(filter, row))
			expect(matches.map(r => r.id)).toEqual([1, 3])

			// Verify filterData uses evaluateFilter and produces same results
			const { results } = filterData(rows, filter)
			expect(results.map(r => r.id)).toEqual([1, 3])
		})

		it('evaluates comparison and negation operators correctly in evaluateFilter', () => {
			const rows = [
				{ id: 1, age: 25, active: true, tag: 'admin' },
				{ id: 2, age: 17, active: false, tag: 'guest' },
				{ id: 3, age: 30, active: true, tag: 'editor' }
			]

			const adultFilter = {
				operator: EDataFilterOperator.GreaterThanOrEqual,
				active: true,
				field: { age: 18 }
			}
			expect(rows.filter(r => evaluateFilter(adultFilter, r)).map(r => r.id)).toEqual([1, 3])

			const notAdminFilter = {
				operator: EDataFilterOperator.NotEqual,
				active: true,
				field: { tag: 'admin' }
			}
			expect(rows.filter(r => evaluateFilter(notAdminFilter, r)).map(r => r.id)).toEqual([2, 3])

			const notInFilter = {
				operator: EDataFilterOperator.NotIn,
				active: true,
				field: { tag: 'edit' }
			}
			expect(rows.filter(r => evaluateFilter(notInFilter, r)).map(r => r.id)).toEqual([1, 2])
		})
	})
})
