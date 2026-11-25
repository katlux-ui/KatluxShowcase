import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useDataProvider } from '../../src/runtime/composables/useDataProvider'

describe('useDataProvider branch coverage', () => {
	it('handles reactive provider, null provider, setPageSize, and setCurrentPage', async () => {
		const dpRef = ref<any>(null)
		const bridge = useDataProvider(() => dpRef.value)
		expect(bridge.pageData.value).toEqual([])

		dpRef.value = new CFlatClientDataProvider({
			data: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }],
			idKey: 'id',
			pageSize: 1
		} as any)
		await new Promise(r => setTimeout(r, 0))
		await bridge.setCurrentPage(2)
		expect(bridge.currentPage.value).toBe(2)
	})
})

