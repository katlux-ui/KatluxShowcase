import { describe, it, expect, vi } from 'vitest'
import { getApplicableRows } from '../../packages/katlux-toolkit/src/runtime/components/KBulkActions/KBulkActions.logic'
import type { IKDatatableAction } from '@katlux/providers'

describe('KBulkActions Predicate Evaluation and Error Handling', () => {
	const sampleRows = [
		{ id: 1, name: 'Alice', status: 'active', tags: ['admin'] },
		{ id: 2, name: 'Bob', status: 'pending', tags: ['user'] },
		{ id: 3, name: 'Charlie', status: 'active', tags: ['editor'] }
	]

	it('safely handles per-row predicate without passing array or throwing TypeError', () => {
		// Predicate calls string method on row field. If an Array was passed, row.status would be undefined and throw.
		const action: IKDatatableAction = {
			label: 'Activate',
			action: () => {},
			visible: (row: any) => row.status.toUpperCase() === 'ACTIVE'
		}

		const result = getApplicableRows(action, sampleRows, false)
		expect(result).toHaveLength(2)
		expect(result.map(r => r.id)).toEqual([1, 3])
	})

	it('safely evaluates bulk predicate that uses Array methods (length, filter)', () => {
		const action: IKDatatableAction = {
			label: 'Batch Process',
			action: () => {},
			visible: (rows: any[]) => rows.length >= 2
		}

		const result = getApplicableRows(action, sampleRows, false)
		expect(result).toHaveLength(3)

		const smallBatch = [sampleRows[0]]
		const smallResult = getApplicableRows(action, smallBatch, false)
		expect(smallResult).toHaveLength(0)
	})

	it('respects explicit isBulk flag', () => {
		const action: IKDatatableAction & { isBulk?: boolean } = {
			label: 'Bulk Export',
			isBulk: true,
			action: () => {},
			visible: (rows: any[]) => rows.length > 0
		}

		const result = getApplicableRows(action as any, sampleRows, false)
		expect(result).toEqual(sampleRows)
	})

	it('respects explicit row scope flag', () => {
		const action: IKDatatableAction & { scope?: string } = {
			label: 'Row Delete',
			scope: 'row',
			action: () => {},
			visible: (row: any) => row.id === 2
		}

		const result = getApplicableRows(action as any, sampleRows, false)
		expect(result).toEqual([sampleRows[1]])
	})

	it('logs console.error and excludes invalid items when predicate throws an error', () => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

		const action: IKDatatableAction = {
			label: 'Faulty Action',
			action: () => {},
			visible: (row: any) => {
				if (row.id === 2) {
					throw new Error('Boom in predicate')
				}
				return row.status === 'active'
			}
		}

		const result = getApplicableRows(action, sampleRows, false)
		// id 1: active (true)
		// id 2: throws -> caught, logged, excluded (false)
		// id 3: active (true)
		expect(result.map(r => r.id)).toEqual([1, 3])
		expect(errorSpy).toHaveBeenCalledWith(
			expect.stringContaining('[KBulkActions] Error evaluating row visible predicate for "Faulty Action":'),
			expect.any(Error)
		)

		errorSpy.mockRestore()
	})

	it('logs console.error and returns empty array when bulk predicate throws an error', () => {
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

		const action: IKDatatableAction = {
			label: 'Faulty Bulk',
			isBulk: true,
			action: () => {},
			visible: () => {
				throw new Error('Bulk error')
			}
		} as any

		const result = getApplicableRows(action, sampleRows, false)
		expect(result).toEqual([])
		expect(errorSpy).toHaveBeenCalledWith(
			expect.stringContaining('[KBulkActions] Error evaluating bulk action visible predicate for "Faulty Bulk":'),
			expect.any(Error)
		)

		errorSpy.mockRestore()
	})
})
