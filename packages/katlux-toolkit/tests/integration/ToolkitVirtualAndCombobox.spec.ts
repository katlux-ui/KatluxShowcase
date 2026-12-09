import { describe, it, expect, vi } from 'vitest'
import { ref, nextTick, effectScope } from 'vue'
import { EDataFilterOperator } from '@katlux/providers'
import { useVirtualDataset, getTreeBranchRows, getTreeAncestorIds } from '#toolkit/composables/useVirtualDataset'
import { useKComboboxLogic, type KComboboxProps } from '#toolkit/components/KCombobox/KCombobox.logic'

function createMockProvider(overrides: Record<string, any> = {}) {
	const pageData = ref<any[]>(overrides.initialPageData ?? [
		{ id: 1, label: 'Alpha', code: 'A' },
		{ id: 2, label: 'Beta', code: 'B' },
		{ id: 3, label: 'Gamma', code: 'C' },
	])
	const loading = ref(overrides.loading ?? false)
	const currentPage = ref(overrides.currentPage ?? 1)
	const pageSize = ref(overrides.pageSize ?? 10)
	const rowCount = ref(overrides.rowCount ?? 3)
	const filter = ref<any>(overrides.filter ?? null)

	return {
		idKey: overrides.idKey ?? 'id',
		pageData,
		allData: ref(overrides.allData ?? pageData.value),
		loading,
		initialLoad: ref(false),
		currentPage,
		pageSize,
		rowCount,
		filter,
		setCurrentPage: vi.fn((p: number) => {
			currentPage.value = p
		}),
		setFilter: overrides.setFilter ?? vi.fn((f: any) => {
			filter.value = f
		}),
		...overrides,
	}
}

describe('useVirtualDataset & KCombobox.logic branch coverage', () => {
	describe('useVirtualDataset branches', () => {
		it('handles virtualScroll enabled/disabled, dynamic itemHeight, and reactive pageSize', async () => {
			const scope = effectScope()
			await scope.run(async () => {
				const pageSizeRef = ref(5)
				const provider = createMockProvider({
					pageSize: 5,
					initialPageData: Array.from({ length: 12 }, (_, i) => ({ id: i + 1, label: `Item ${i + 1}` })),
					rowCount: 12,
				})

				const ds = useVirtualDataset({
					dataProvider: provider as any,
					virtualScroll: true,
					itemHeight: (_item: any, index: number) => (index % 2 === 0 ? 40 : 60),
					viewportHeight: 200,
					pageSize: pageSizeRef,
				})

				expect(ds.visibleItems.value.length).toBeGreaterThan(0)
				pageSizeRef.value = 10
				await nextTick()
				expect(ds.effectivePageSize.value).toBe(10)

				const dsFlat = useVirtualDataset({
					dataProvider: provider as any,
					virtualScroll: false,
					itemHeight: 32,
					containerHeight: 300,
				})
				expect(dsFlat.visibleItems.value.length).toBe(12)
			})
			scope.stop()
		})

		it('attaches and cleans up custom provider .on("change") listener', async () => {
			const offSpy = vi.fn()
			const listeners: Record<string, () => void> = {}
			const customProvider = {
				...createMockProvider(),
				on: vi.fn((ev: string, cb: () => void) => {
					listeners[ev] = cb
					return offSpy
				}),
			}
			const providerRef = ref<any>(customProvider)

			const scope = effectScope()
			await scope.run(async () => {
				useVirtualDataset({ dataProvider: providerRef })
				expect(customProvider.on).toHaveBeenCalledWith('change', expect.any(Function))
				listeners.change?.()
				providerRef.value = createMockProvider()
				await nextTick()
				expect(offSpy).toHaveBeenCalled()
			})
			scope.stop()
		})

		it('computes tree branch rows and ancestor ids', () => {
			const rows = [
				{ id: '1', parentId: null },
				{ id: '2', parentId: '1' },
				{ id: '3', parentId: '2' },
				{ id: '4', parentId: null },
			]
			const branch = getTreeBranchRows({ id: '1' }, { parentKey: 'parentId' }, rows, 'id')
			expect(branch.map((r: any) => r.id)).toEqual(['1', '2', '3'])

			const ancestors = getTreeAncestorIds({ id: '3', parentId: '2' }, { parentKey: 'parentId' }, rows, 'id')
			expect(ancestors).toContain('2')
			expect(ancestors).toContain('1')
		})
	})

	describe('KCombobox.logic branches', () => {
		const makeProps = (overrides: Partial<KComboboxProps> = {}): KComboboxProps => ({
			label: 'Test',
			dataProvider: createMockProvider() as any,
			labelField: 'label',
			closeOnSelect: true,
			disabled: false,
			multiSelect: false,
			...overrides,
		})

		it('handles singleSelect with and without valueField and closeOnSelect', () => {
			const emit = vi.fn()
			const logic = useKComboboxLogic(makeProps({ valueField: 'code', closeOnSelect: false }), emit as any)
			logic.selectItem({ id: 1, label: 'Alpha', code: 'A' })
			expect(logic.isOptionsOpen.value).toBe(true)
			expect(emit).toHaveBeenCalledWith('update:modelValue', 'A')
			expect(emit).not.toHaveBeenCalledWith('change', expect.anything())

			const emitNoVal = vi.fn()
			const logicNoVal = useKComboboxLogic(makeProps({ closeOnSelect: true }), emitNoVal as any)
			logicNoVal.selectItem({ id: 2, label: 'Beta', code: 'B' })
			expect(logicNoVal.isOptionsOpen.value).toBe(false)
			expect(emitNoVal).toHaveBeenCalledWith('update:modelValue', { id: 2, label: 'Beta', code: 'B' })
		})

		it('handles multiSelect toggle, valueField mapping, and maxSelectedDisplay', () => {
			const emit = vi.fn()
			const logic = useKComboboxLogic(
				makeProps({ multiSelect: true, valueField: 'code', maxSelectedDisplay: 2, closeOnSelect: false }),
				emit as any
			)

			const a = { id: 1, label: 'Alpha', code: 'A' }
			const b = { id: 2, label: 'Beta', code: 'B' }
			const c = { id: 3, label: 'Gamma', code: 'C' }

			logic.selectItem(a)
			logic.selectItem(b)
			expect(logic.getSelectedContent()).toHaveLength(2)

			logic.selectItem(c)
			const display = logic.getSelectedContent()
			expect(display).toHaveLength(3)
			expect(display[2].label).toBe('+1')

			// Deselect
			logic.selectItem(b)
			expect(logic.isSelected(b)).toBe(false)
			expect(logic.getSelectedContent()).toHaveLength(2)
		})

		it('handles searchtext filter merging for object and array filters', async () => {
			const scope = effectScope()
			await scope.run(async () => {
				const provider = createMockProvider({
					filter: { operator: EDataFilterOperator.And, field: { role: 'admin' }, active: true },
				})
				const emit = vi.fn()
				const logic = useKComboboxLogic(makeProps({ dataProvider: provider as any }), emit as any)

				logic.searchtext.value = 'alp'
				await nextTick()
				expect(provider.setFilter).toHaveBeenCalledWith(
					expect.objectContaining({
						field: expect.objectContaining({ role: 'admin', label: 'alp' }),
						active: true,
					})
				)

				logic.searchtext.value = ''
				await nextTick()
				expect(provider.setFilter).toHaveBeenLastCalledWith(
					expect.objectContaining({
						field: { role: 'admin' },
					})
				)

				// Compound array filter
				provider.filter.value = {
					operator: EDataFilterOperator.And,
					field: [{ operator: EDataFilterOperator.Equal, field: { status: 'active' }, active: true }],
					active: true,
				}
				logic.searchtext.value = 'bet'
				await nextTick()
				expect(provider.setFilter).toHaveBeenCalled()

				logic.searchtext.value = ''
				await nextTick()
				expect(provider.setFilter).toHaveBeenCalled()
			})
			scope.stop()
		})

		it('handles virtualScroll pagination, loadMore, and keyboard navigation', async () => {
			const scope = effectScope()
			await scope.run(async () => {
				const provider = createMockProvider({
					pageSize: 2,
					rowCount: 4,
					initialPageData: [
						{ id: 1, label: 'Alpha' },
						{ id: 2, label: 'Beta' },
					],
				})
				const emit = vi.fn()
				const logic = useKComboboxLogic(makeProps({ dataProvider: provider as any, searchbox: true, virtualScroll: true }), emit as any)

				expect(logic.canLoadMore.value).toBe(true)
				logic.loadMore()
				expect(provider.setCurrentPage).toHaveBeenCalledWith(2)

				// Append page 2
				provider.pageData.value = [
					{ id: 2, label: 'Beta' },
					{ id: 3, label: 'Gamma' },
				]
				await nextTick()
				expect(logic.filteredOptions.value.map((o: any) => o.id).length).toBeGreaterThanOrEqual(2)

				// Keyboard navigation
				const mkKey = (key: string) => ({ key, preventDefault: vi.fn(), ctrlKey: false, metaKey: false, altKey: false } as any)
				logic.onKeyDown(mkKey('ArrowDown'))
				expect(logic.isOptionsOpen.value).toBe(true)
				expect(logic.highlightedIndex.value).toBe(0)

				logic.onKeyDown(mkKey('End'))
				expect(logic.highlightedIndex.value).toBe(logic.filteredOptions.value.length - 1)

				logic.onKeyDown(mkKey('Home'))
				expect(logic.highlightedIndex.value).toBe(0)

				logic.onKeyDown(mkKey('ArrowUp'))
				expect(logic.highlightedIndex.value).toBe(logic.filteredOptions.value.length - 1)

				logic.onKeyDown(mkKey('Enter'))
				expect(logic.isSelected(logic.filteredOptions.value[logic.filteredOptions.value.length - 1])).toBe(true)

				logic.onKeyDown(mkKey(' '), true) // fromSearchInput = true should not toggle
				logic.onKeyDown(mkKey('Escape'))
				expect(logic.isOptionsOpen.value).toBe(false)

				logic.onKeyDown(mkKey('a'), false)
				expect(logic.isOptionsOpen.value).toBe(true)
				expect(logic.searchtext.value).toBe('a')

				logic.onKeyDown(mkKey('Tab'))
				expect(logic.isOptionsOpen.value).toBe(false)
			})
			scope.stop()
		})
	})
})
