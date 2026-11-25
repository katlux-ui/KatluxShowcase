import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useVirtualDataset } from '../../src/runtime/composables/useVirtualDataset'

describe('useVirtualDataset branch coverage', () => {
	it('handles reactive pageSize, reactive dataProvider, and virtualScroll=true', async () => {
		const pageSize = ref(5)
		const dp = ref(new CFlatClientDataProvider({
			data: [
				{ id: 1, name: 'A' },
				{ id: 2, name: 'B' },
				{ id: 3, name: 'C' }
			],
			idKey: 'id',
			pageSize: 5
		}))

		const vd = useVirtualDataset({
			dataProvider: dp,
			pageSize,
			virtualScroll: true,
			itemHeight: () => 40
		})

		expect(vd.effectivePageSize.value).toBe(5)
		pageSize.value = 10
		await new Promise(r => setTimeout(r, 0))
		expect(vd.effectivePageSize.value).toBe(10)

		// Switch dataProvider
		dp.value = new CFlatClientDataProvider({
			data: [{ id: 10, name: 'X' }],
			idKey: 'id',
			pageSize: 10
		})
		await new Promise(r => setTimeout(r, 0))
		expect(vd.dpFields.value).toBeDefined()
	})

	it('handles custom provider on/off events and selection', () => {
		const offFn = vi.fn()
		const customDp = {
			pageData: ref([{ id: 1, name: 'One' }, { id: 2, name: 'Two' }]),
			pageSize: 10,
			idKey: 'id',
			on: vi.fn(() => offFn),
			off: vi.fn()
		}

		const vd = useVirtualDataset({
			dataProvider: customDp as any,
			virtualScroll: false,
			itemHeight: (_item: any, idx: number) => 30 + idx
		})

		expect(vd.dpFields.value).toEqual(['id', 'name'])
		expect(vd.datasetItems.value).toHaveLength(2)
	})
})
