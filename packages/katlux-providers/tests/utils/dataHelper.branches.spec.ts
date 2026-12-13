import { describe, it, expect } from 'vitest'
import { normalizeDataResult } from '../../services/utils/dataHelper'

describe('dataHelper branch coverage', () => {
	it('normalizeDataResult handles nullish, invalid, empty, array, and prioritized object response shapes', () => {
		expect(normalizeDataResult(null)).toBeNull()
		expect(normalizeDataResult(undefined)).toBeNull()
		expect(normalizeDataResult('invalid')).toBeNull()
		expect(normalizeDataResult(123)).toBeNull()
		expect(normalizeDataResult({})).toBeNull()
		expect(normalizeDataResult({ rows: 'not-array', data: 42, items: {} })).toBeNull()

		// Empty and non-empty plain arrays
		expect(normalizeDataResult([])).toEqual({ rows: [], rowCount: 0 })
		expect(normalizeDataResult([{ id: 1 }])).toEqual({ rows: [{ id: 1 }], rowCount: 1 })

		// Explicit zero rowCount/total preserved via nullish coalescing
		expect(normalizeDataResult({ rows: [], rowCount: 0 })).toEqual({ rows: [], rowCount: 0 })
		expect(normalizeDataResult({ data: [{ id: 2 }], total: 0 })).toEqual({ rows: [{ id: 2 }], rowCount: 0 })

		// Fallback order: rows > data > items and rowCount > total > rows.length
		expect(normalizeDataResult({ rows: [{ id: 1 }], rowCount: 10, total: 99 })).toEqual({ rows: [{ id: 1 }], rowCount: 10 })
		expect(normalizeDataResult({ rows: [{ id: 1 }], total: 7 })).toEqual({ rows: [{ id: 1 }], rowCount: 7 })
		expect(normalizeDataResult({ rows: [{ id: 1 }], data: [{ id: 2 }], items: [{ id: 3 }] })).toEqual({ rows: [{ id: 1 }], rowCount: 1 })
		expect(normalizeDataResult({ data: [{ id: 2 }], total: 5 })).toEqual({ rows: [{ id: 2 }], rowCount: 5 })
		expect(normalizeDataResult({ items: [{ id: 3 }, { id: 4 }] })).toEqual({ rows: [{ id: 3 }, { id: 4 }], rowCount: 2 })
	})
})

