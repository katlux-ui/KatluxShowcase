import { describe, it, expect, vi } from 'vitest'
import { ref, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useDataProvider } from './useDataProvider'
import { useVirtualDataset } from './useVirtualDataset'

describe('useVirtualDataset branch coverage', () => {
	it('accepts useDataProvider return, reactive pageSize ref, and 0-arg itemHeight getter', async () => {
		const dp = new CFlatClientDataProvider({
			pageSize: 5
		})
		await dp.setData([{ id: 1, name: 'A', __internal: true }])
		const bridge = useDataProvider(() => dp)
		const pageSizeRef = ref(5)
		const ds = useVirtualDataset({
			dataProvider: bridge,
			pageSize: pageSizeRef,
			itemHeight: () => 40,
			virtualScroll: false
		})

		expect(ds.effectivePageSize.value).toBe(5)
		pageSizeRef.value = 15
		await nextTick()
		expect(ds.effectivePageSize.value).toBe(15)
	})

	it('attaches and detaches custom provider .on("change") listener and watches ref dataProvider', async () => {
		const off1 = vi.fn()
		const off2 = vi.fn()
		const dp1: any = {
			on: vi.fn(() => off1),
			pageData: [],
			rowCount: 0,
			pageSize: 10
		}
		const dp2: any = {
			on: vi.fn(() => undefined),
			off: off2,
			pageData: [{ id: 1, label: 'X', __meta: 1 }],
			rowCount: 1,
			pageSize: 10
		}
		const dpRef = ref(dp1)
		const ds = useVirtualDataset({
			dataProvider: dpRef,
			itemHeight: (_item: any, idx: number) => 30 + idx
		})

		expect(dp1.on).toHaveBeenCalledWith('change', expect.any(Function))
		dpRef.value = dp2
		await nextTick()
		expect(off1).toHaveBeenCalled()
		expect(dp2.on).toHaveBeenCalledWith('change', expect.any(Function))
		expect(ds.dpFields.value).toEqual(['id', 'label'])
	})
})
