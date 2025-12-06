import type { TDataRow, IDataSort } from '~/components/NUIToolkit/services/DataProvider/types'

export const useSortLogic = () => {

	const sortData = (sortList: IDataSort[], rows: TDataRow[]): TDataRow[] => {

		if (!sortList || sortList.length === 0 || !rows || rows.length === 0) {
			return rows
		}

		// Create a copy of the rows array to avoid mutating the original
		const sortedRows = [...rows]

		// Compare function for two rows based on sort criteria
		// Sorts by the order of sortList: first item has highest priority, then second, etc.
		const compare = (a: TDataRow, b: TDataRow): number => {
			// Iterate through sortList in order - first criterion is primary, subsequent are secondary/tertiary
			for (const sort of sortList) {
				const aVal = a[sort.field]
				const bVal = b[sort.field]

				// Handle null/undefined values
				if (aVal === null || aVal === undefined) {
					if (bVal === null || bVal === undefined) continue
					return sort.direction === 'asc' ? -1 : 1
				}
				if (bVal === null || bVal === undefined) {
					return sort.direction === 'asc' ? 1 : -1
				}

				// Compare values - if not equal, use this criterion (respects sortList order priority)
				if (aVal < bVal) {
					return sort.direction === 'asc' ? -1 : 1
				} else if (aVal > bVal) {
					return sort.direction === 'asc' ? 1 : -1
				}
				// If equal, continue to next sort criterion in sortList order
			}
			// All criteria were equal
			return 0
		}

		// Merge function for merge sort
		const merge = (left: TDataRow[], right: TDataRow[]): TDataRow[] => {
			const result: TDataRow[] = []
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

			// Add remaining elements
			return result.concat(left.slice(leftIndex)).concat(right.slice(rightIndex))
		}

		// Merge sort implementation
		const mergeSort = (arr: TDataRow[]): TDataRow[] => {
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

	return {
		sortData
	}
}