import { describe, it, expect, vi } from 'vitest'
import { ref, nextTick, effectScope } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useDataProvider } from '../../src/runtime/composables/useDataProvider'

describe('useDataProvider branch coverage', () => {
	it('handles reactive provider swaps, null provider resets, setPageSize, setCurrentPage, and scope disposal', async () => {
		const dpRef = ref<any>(null)
		const scope = effectScope()

		const bridge = scope.run(() => useDataProvider(() => dpRef.value))!
		expect(bridge.pageData.value).toEqual([])
		expect(bridge.rowCount.value).toBe(0)
		expect(bridge.currentPage.value).toBe(1)
		expect(bridge.pageSize.value).toBe(10)
		expect(bridge.fields.value).toEqual([])

		// Calling setters while provider is null is a safe no-op
		bridge.setCurrentPage(3)
		bridge.setPageSize(25)
		expect(bridge.currentPage.value).toBe(1)
		expect(bridge.pageSize.value).toBe(10)

		const dp = new CFlatClientDataProvider({
			data: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }],
			idKey: 'id',
			pageSize: 1
		} as any)
		await dp.setData([{ id: 1, name: 'A' }, { id: 2, name: 'B' }])

		dpRef.value = dp
		await nextTick()
		expect(bridge.rowCount.value).toBe(2)
		expect(bridge.pageSize.value).toBe(1)
		expect(bridge.currentPage.value).toBe(1)
		expect(bridge.pageData.value).toEqual([{ id: 1, name: 'A' }])
		expect(bridge.fields.value).toEqual(['id', 'name'])

		bridge.setCurrentPage(2)
		await nextTick()
		expect(bridge.currentPage.value).toBe(2)
		expect(dp.currentPage).toBe(2)
		expect(bridge.pageData.value).toEqual([{ id: 2, name: 'B' }])

		bridge.setPageSize(2)
		await nextTick()
		expect(bridge.pageSize.value).toBe(2)
		expect(dp.pageSize).toBe(2)
		expect(bridge.pageData.value).toEqual([{ id: 1, name: 'A' }, { id: 2, name: 'B' }])

		// Swapping provider back to null resets reactive state
		const cancelSpy = vi.spyOn(dp as any, 'cancelPending')
		dpRef.value = null
		await nextTick()
		expect(bridge.pageData.value).toEqual([])
		expect(bridge.rowCount.value).toBe(0)
		expect(bridge.currentPage.value).toBe(1)
		expect(bridge.pageSize.value).toBe(10)
		expect(bridge.fields.value).toEqual([])

		// Re-attach and verify scope disposal cancels pending work and unsubscribes
		dpRef.value = dp
		await nextTick()
		scope.stop()
		expect(cancelSpy).toHaveBeenCalledTimes(1)
	})
})

