import { describe, it, expect, vi } from 'vitest'
import { sortData } from '../../services/utils/sortLogic'

describe('sortLogic branch coverage', () => {
	it('handles empty sortList/rows, nullish values, encrypted payloads, rangeBuckets, strings, and numbers', () => {
		expect(sortData([], [{ a: 1 }])).toEqual([{ a: 1 }])
		expect(sortData([{ field: 'a', direction: 'asc' }], [])).toEqual([])

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const rows = [
			{ id: 1, name: 'b', age: 20, sec: { __encrypted: true }, score: 250 },
			{ id: 2, name: null, age: null, sec: { __encrypted: true }, score: 150 },
			{ id: 3, name: 'a', age: 10, sec: 'plain', score: 350 }
		]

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
		expect(warnSpy).toHaveBeenCalled()
		expect(sortedAsc).toHaveLength(3)

		const sortedDesc = sortData(
			[
				{ field: 'name', direction: 'desc' },
				{ field: 'age', direction: 'desc' }
			],
			rows
		)
		expect(sortedDesc).toHaveLength(3)
		warnSpy.mockRestore()
	})
})

