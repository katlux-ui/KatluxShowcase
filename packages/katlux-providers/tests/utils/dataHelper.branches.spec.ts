import { describe, it, expect } from 'vitest'
import { normalizeDataResult } from '../../services/utils/dataHelper'

describe('dataHelper branch coverage', () => {
	it('normalizeDataResult handles null, undefined, arrays, rows, data, items, and invalid objects', () => {
		expect(normalizeDataResult(null)).toBeNull()
		expect(normalizeDataResult(undefined)).toBeNull()
		expect(normalizeDataResult('invalid')).toBeNull()
		expect(normalizeDataResult({})).toBeNull()
		expect(normalizeDataResult([{ id: 1 }])).toEqual({ rows: [{ id: 1 }], rowCount: 1 })
		expect(normalizeDataResult({ rows: [{ id: 1 }], rowCount: 10 })).toEqual({ rows: [{ id: 1 }], rowCount: 10 })
		expect(normalizeDataResult({ data: [{ id: 2 }], total: 5 })).toEqual({ rows: [{ id: 2 }], rowCount: 5 })
		expect(normalizeDataResult({ items: [{ id: 3 }] })).toEqual({ rows: [{ id: 3 }], rowCount: 1 })
	})
})

