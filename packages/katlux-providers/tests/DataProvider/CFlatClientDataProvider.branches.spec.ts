import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'

describe('CFlatClientDataProvider branch coverage', () => {
	it('handles constructor options, isBatchLoading, and batchProgress setters', () => {
		const onBatchLoaded = vi.fn()
		const dp = new CFlatClientDataProvider({
			batchSize: 5,
			batchLoad: 'onDemand',
			onDemandFilterPolicy: 'warnOnly',
			maxCachedBatches: 2,
			onBatchLoaded
		} as any)

		expect(dp.batchSize).toBe(5)
		expect(dp.batchLoad).toBe('onDemand')
		expect(dp.onDemandFilterPolicy).toBe('warnOnly')
		expect(dp.maxCachedBatches).toBe(2)

		dp.isBatchLoading = true
		expect(dp.isBatchLoading).toBe(true)
		dp.isBatchLoading = true // no-op branch

		dp.batchProgress = { loaded: 1, total: 2, percentage: 50, isComplete: false } as any
		expect(dp.batchProgress?.loaded).toBe(1)
	})
})
