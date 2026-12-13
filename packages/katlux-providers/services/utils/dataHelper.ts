export interface INormalizedDataResult<T = unknown> {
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
export function normalizeDataResult<T = unknown>(result: unknown): INormalizedDataResult<T> | null {
	if (result === null || result === undefined) return null
	if (Array.isArray(result)) {
		return { rows: result as T[], rowCount: result.length }
	}
	if (typeof result === 'object') {
		const record = result as {
			rows?: unknown
			data?: unknown
			items?: unknown
			rowCount?: number
			total?: number
		}
		const rows = Array.isArray(record.rows)
			? record.rows
			: (Array.isArray(record.data) ? record.data : (Array.isArray(record.items) ? record.items : null))
		if (rows !== null) {
			return { rows: rows as T[], rowCount: record.rowCount ?? record.total ?? rows.length }
		}
	}
	return null
}
