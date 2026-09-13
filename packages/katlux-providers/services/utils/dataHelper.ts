export interface INormalizedDataResult<T = any> {
	rows: T[]
	rowCount: number
}

/**
 * Normalizes varied API / SSR responses into a standard { rows, rowCount } shape.
 * Handles:
 * - Plain arrays: [ { id: 1 }, ... ]
 * - Standard results: { rows: [ ... ], rowCount: 10 }
 * - Alternative formats: { data: [ ... ], total: 10 } or { items: [ ... ] }
 * - Valid empty responses: [] or { rows: [], rowCount: 0 }
 * Returns null only when the input is null or undefined or unparseable.
 */
export function normalizeDataResult<T = any>(result: any): INormalizedDataResult<T> | null {
	if (result === null || result === undefined) return null
	if (Array.isArray(result)) {
		return { rows: result, rowCount: result.length }
	}
	if (typeof result === 'object') {
		const rows = Array.isArray(result.rows)
			? result.rows
			: (Array.isArray(result.data) ? result.data : (Array.isArray(result.items) ? result.items : null))
		if (rows !== null) {
			return { rows, rowCount: result.rowCount ?? result.total ?? rows.length }
		}
	}
	return null
}
