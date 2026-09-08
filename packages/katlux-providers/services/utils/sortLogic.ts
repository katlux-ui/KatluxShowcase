import type { TDataRow, IDataSort } from '../types'

export const sortData = (sortList: IDataSort[], rows: TDataRow[]): TDataRow[] => {
	if (!sortList || sortList.length === 0 || !rows || rows.length === 0) {
		return rows
	}

	const sortedRows = [...rows]

	const compare = (a: TDataRow, b: TDataRow): number => {
		for (const sort of sortList) {
			const aVal = a[sort.field]
			const bVal = b[sort.field]

			if (aVal === null || aVal === undefined) {
				if (bVal === null || bVal === undefined) continue
				return sort.direction === 'asc' ? -1 : 1
			}
			if (bVal === null || bVal === undefined) {
				return sort.direction === 'asc' ? 1 : -1
			}

			if (aVal < bVal) {
				return sort.direction === 'asc' ? -1 : 1
			} else if (aVal > bVal) {
				return sort.direction === 'asc' ? 1 : -1
			}
		}
		return 0
	}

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

		return result.concat(left.slice(leftIndex)).concat(right.slice(rightIndex))
	}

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

export const useSortLogic = () => {
	return {
		sortData
	}
}
