import type { TDataRow, IDataSort } from '../types'
import type { TRangeBucketConfig } from '../types/encryption/search'
import { isEncryptedPayload } from './filterLogic'
import { compareRangeBuckets } from '../EncryptionProvider/rangeBucketing'

export interface ISortDataOptions<TRow = TDataRow> {
	resolveValue?: (row: TRow, field: string) => unknown
	rangeBuckets?: Record<string, TRangeBucketConfig>
	locale?: string
}

function createCollator(locale?: string): Intl.Collator {
	try {
		return new Intl.Collator(locale, { numeric: true })
	} catch {
		return new Intl.Collator(undefined, { numeric: true })
	}
}

export const sortData = <TRow = TDataRow>(sortList: IDataSort[], rows: TRow[], options?: ISortDataOptions<TRow>): TRow[] => {
	if (!sortList || sortList.length === 0 || !rows || rows.length === 0) {
		return rows
	}

	const getValue = options?.resolveValue ?? ((row: TRow, field: string) => (row && typeof row === 'object' ? (row as Record<string, unknown>)[field] : undefined))
	let collator: Intl.Collator | undefined
	const getCollator = (): Intl.Collator => {
		if (!collator) {
			collator = createCollator(options?.locale)
		}
		return collator
	}

	// Explicit sort guard for encrypted fields: warn in development and do not execute raw object string comparisons
	for (const sort of sortList) {
		const field = sort.field
		const isEncryptedField = rows.some(r => r !== undefined && r !== null && isEncryptedPayload(getValue(r, field)))
		if (isEncryptedField) {
			console.warn(
				`[Katlux Providers] Sorting on encrypted field "${field}" is not supported without deterministic sortable shadow buckets (TASK-031). Skipping raw envelope comparisons for this field.`
			)
		}
	}

	const sortedRows = rows.filter((r): r is TRow => r !== undefined && r !== null)

	const compare = (a: TRow, b: TRow): number => {
		for (const sort of sortList) {
			const aVal = getValue(a, sort.field)
			const bVal = getValue(b, sort.field)

			if (aVal === null || aVal === undefined) {
				if (bVal === null || bVal === undefined) continue
				return sort.direction === 'asc' ? -1 : 1
			}
			if (bVal === null || bVal === undefined) {
				return sort.direction === 'asc' ? 1 : -1
			}

			// Sort guard: do not execute raw object string comparisons on encrypted envelopes
			if (isEncryptedPayload(aVal) || isEncryptedPayload(bVal)) {
				continue
			}

			const bucketConfig = options?.rangeBuckets?.[sort.field]
			if (bucketConfig) {
				const cmp = compareRangeBuckets(aVal, bVal, bucketConfig)
				if (cmp !== 0) {
					return sort.direction === 'asc' ? cmp : -cmp
				}
				continue
			}

			if (typeof aVal === 'number' && typeof bVal === 'number') {
				if (aVal < bVal) return sort.direction === 'asc' ? -1 : 1
				if (aVal > bVal) return sort.direction === 'asc' ? 1 : -1
				continue
			}

			if (aVal instanceof Date && bVal instanceof Date) {
				const aMs = aVal.getTime()
				const bMs = bVal.getTime()
				if (aMs < bMs) return sort.direction === 'asc' ? -1 : 1
				if (aMs > bMs) return sort.direction === 'asc' ? 1 : -1
				continue
			}

			if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
				if (aVal !== bVal) {
					const cmp = aVal ? 1 : -1
					return sort.direction === 'asc' ? cmp : -cmp
				}
				continue
			}

			const cmp = getCollator().compare(String(aVal), String(bVal))
			if (cmp !== 0) {
				return sort.direction === 'asc' ? cmp : -cmp
			}
		}
		return 0
	}

	const merge = (left: TRow[], right: TRow[]): TRow[] => {
		const result: TRow[] = []
		let leftIndex = 0
		let rightIndex = 0

		while (leftIndex < left.length && rightIndex < right.length) {
			if (compare(left[leftIndex], right[rightIndex]) <= 0) {
				result.push(left[leftIndex])
				leftIndex++
			} else {
				result.push(right[rightIndex])
				rightIndex++
			}
		}

		return result.concat(left.slice(leftIndex)).concat(right.slice(rightIndex))
	}

	const mergeSort = (arr: TRow[]): TRow[] => {
		if (arr.length <= 1) {
			return arr
		}

		const mid = Math.floor(arr.length / 2)
		const left = mergeSort(arr.slice(0, mid))
		const right = mergeSort(arr.slice(mid))

		return merge(left, right)
	}

	return mergeSort(sortedRows)
}

export const useSortLogic = () => {
	return {
		sortData
	}
}
