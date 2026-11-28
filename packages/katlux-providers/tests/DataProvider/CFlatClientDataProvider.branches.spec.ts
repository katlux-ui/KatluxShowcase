import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

describe('CFlatClientDataProvider branch coverage', () => {
	it('handles constructor options, isBatchLoading, and batchProgress setters', () => {
		const onBatchLoaded = vi.fn()
		const dp = new CFlatClientDataProvider({
			batchSize: 5,
			batchLoad: 'onDemand',
			onDemandFilterPolicy: 'warnOnly',
			maxCachedBatches: 2,
			onBatchLoaded
		})

		expect(dp.batchSize).toBe(5)
		expect(dp.batchLoad).toBe('onDemand')
		expect(dp.onDemandFilterPolicy).toBe('warnOnly')
		expect(dp.maxCachedBatches).toBe(2)
		expect(dp.onBatchLoaded).toBe(onBatchLoaded)

		const listener = vi.fn()
		dp.subscribe(listener)

		dp.isBatchLoading = true
		expect(dp.isBatchLoading).toBe(true)
		expect(listener).toHaveBeenCalledTimes(1)

		dp.isBatchLoading = true // no-op branch does not re-notify
		expect(dp.isBatchLoading).toBe(true)
		expect(listener).toHaveBeenCalledTimes(1)

		const progress = { loaded: 1, total: 2, percentage: 50, isComplete: false }
		dp.batchProgress = progress as any
		expect(dp.batchProgress).toEqual(progress)
		expect(listener).toHaveBeenCalledTimes(2)
	})
})
