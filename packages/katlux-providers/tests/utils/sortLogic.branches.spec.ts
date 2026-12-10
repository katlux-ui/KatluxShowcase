import { describe, it, expect, vi } from 'vitest'
import { sortData, useSortLogic } from '../../services/utils/sortLogic'

describe('sortLogic branch coverage', () => {
	it('returns input unchanged when sortList or rows are empty and exposes sortData via useSortLogic', () => {
		const single = [{ a: 1 }]
		expect(sortData([], single)).toBe(single)
		expect(sortData([{ field: 'a', direction: 'asc' }], [])).toEqual([])
		expect(useSortLogic().sortData).toBe(sortData)
	})

	it('warns on encrypted fields, skips raw envelope comparison, and sorts deterministically by rangeBuckets, strings, and numbers', () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const rows = [
			{ id: 1, name: 'b', age: 20, sec: { __encrypted: true }, score: 250 },
			{ id: 2, name: null, age: null, sec: { __encrypted: true }, score: 150 },
			{ id: 3, name: 'a', age: 10, sec: 'plain', score: 350 }
		]
		const snapshot = rows.map(r => ({ ...r }))

		const sortedAsc = sortData(
			[
				{ field: 'sec', direction: 'asc' },
				{ field: 'score', direction: 'asc' },
				{ field: 'name', direction: 'asc' },
				{ field: 'age', direction: 'asc' }
			],
			rows,
			{
				locale: 'invalid-locale-fallback',
				rangeBuckets: { score: { type: 'stepped', step: 100 } }
			}
		)
		expect(warnSpy).toHaveBeenCalledTimes(1)
		expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Sorting on encrypted field "sec"'))
		// sec is skipped (encrypted), so rangeBuckets on score (150 -> 250 -> 350) determines exact order
		expect(sortedAsc.map(r => r.id)).toEqual([2, 1, 3])
		// Input array is not mutated
		expect(rows).toEqual(snapshot)

		// Descending rangeBuckets with actual bucket keys ('1000-1099' > '200-299' numerically, unlike ASCII)
		// and same-bucket tie-breaking falling through to numeric string collation ('item2' < 'item10') and age
		const tieRows = [
			{ id: 10, name: 'item10', age: 30, score: '100-199' },
			{ id: 11, name: 'item2', age: 40, score: '100-199' },
			{ id: 12, name: 'item2', age: 15, score: '100-199' },
			{ id: 13, name: 'item1', age: 5, score: '200-299' },
			{ id: 14, name: 'item9', age: 1, score: '1000-1099' }
		]
		const sortedBucketDesc = sortData(
			[
				{ field: 'score', direction: 'desc' },
				{ field: 'name', direction: 'asc' },
				{ field: 'age', direction: 'asc' }
			],
			tieRows,
			{
				locale: 'invalid-locale-fallback',
				rangeBuckets: { score: { type: 'stepped', step: 100 } }
			}
		)
		// '1000-1099' (id 14) > '200-299' (id 13) > '100-199' ties sorted by name asc ('item2' < 'item10') then age asc (15 < 40)
		expect(sortedBucketDesc.map(r => r.id)).toEqual([14, 13, 12, 11, 10])

		warnSpy.mockRestore()
	})

	it('orders nullish values first in asc and last in desc, breaks ties across fields, filters null rows, and supports resolveValue', () => {
		const rows: any[] = [
			{ id: 1, name: 'b', age: 20 },
			null,
			{ id: 2, name: null, age: 50 },
			undefined,
			{ id: 3, name: 'a', age: 30 },
			{ id: 4, name: 'a', age: 10 },
			{ id: 5, name: undefined, age: 5 }
		]

		const sortedAsc = sortData(
			[
				{ field: 'name', direction: 'asc' },
				{ field: 'age', direction: 'asc' }
			],
			rows
		)
		// Nullish names tie on name and break ties on age (5 before 50), followed by 'a' (10 before 30), then 'b'
		expect(sortedAsc.map(r => r.id)).toEqual([5, 2, 4, 3, 1])

		const sortedDesc = sortData(
			[
				{ field: 'name', direction: 'desc' },
				{ field: 'age', direction: 'desc' }
			],
			rows
		)
		// Non-nulls descending ('b', then 'a' with age 30 before 10), then nullish names descending by age (50 before 5)
		expect(sortedDesc.map(r => r.id)).toEqual([1, 3, 4, 2, 5])

		// Custom resolveValue accessor
		const nested = [
			{ id: 'x', meta: { rank: 3 } },
			{ id: 'y', meta: { rank: 1 } },
			{ id: 'z', meta: { rank: 2 } }
		]
		const resolved = sortData([{ field: 'rank', direction: 'asc' }], nested, {
			resolveValue: (row, field) => (row.meta as Record<string, unknown>)?.[field]
		})
		expect(resolved.map(r => r.id)).toEqual(['y', 'z', 'x'])
	})
})

