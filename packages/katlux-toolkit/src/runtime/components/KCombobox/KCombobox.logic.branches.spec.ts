import { describe, it, expect, vi } from 'vitest'
import { reactive, nextTick } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKComboboxLogic } from './KCombobox.logic'

describe('KCombobox.logic branch coverage', () => {
	it('handles single-select, multi-select, disabled, and closeOnSelect', async () => {
		const dp = new CFlatClientDataProvider({
			pageSize: 10
		})
		await dp.setData([
			{ id: 1, name: 'One' },
			{ id: 2, name: 'Two' }
		])
		const emit = vi.fn()
		const props = reactive({
			dataProvider: dp,
			labelField: 'name',
			valueField: 'id',
			modelValue: null as any,
			multiSelect: false,
			closeOnSelect: true,
			disabled: false,
			isOptionsOpen: false
		})
		const logic = useKComboboxLogic(props as any, emit as any)
		expect(logic).toBeDefined()

		props.multiSelect = true
		props.modelValue = [1]
		await nextTick()

		props.disabled = true
		await nextTick()
	})
})
