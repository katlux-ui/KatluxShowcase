import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import KComboboxList from '#toolkit/presets/default/components/KCombobox/KComboboxList.vue'

describe('KComboboxList.vue — branch coverage', () => {
	const global = {
		stubs: {
			KTextbox: true,
			KGrid: { template: '<div><slot /></div>' },
			KIcon: true,
		},
	}

	it('renders loading, empty, and options states with virtualScroll', async () => {
		const selectItem = vi.fn()
		const setHighlightedIndex = vi.fn()

		const wLoading = mount(KComboboxList, {
			props: {
				searchbox: true,
				searchtext: '',
				searchPlaceholder: 'Search',
				loading: true,
				initialLoading: true,
				filteredOptions: [],
				labelField: 'label',
				selectItem,
				isSelected: () => false,
			},
			global,
		})
		expect(wLoading.find('.KCombobox__loading').exists()).toBe(true)

		const wEmpty = mount(KComboboxList, {
			props: {
				searchbox: false,
				searchtext: '',
				searchPlaceholder: 'Search',
				loading: false,
				filteredOptions: [],
				labelField: 'label',
				selectItem,
				isSelected: () => false,
			},
			global,
		})
		expect(wEmpty.find('.KCombobox__empty').exists()).toBe(true)

		const options = Array.from({ length: 5 }, (_, i) => ({ id: i + 1, label: `Opt ${i + 1}` }))
		const wList = mount(KComboboxList, {
			props: {
				searchbox: true,
				searchtext: '',
				searchPlaceholder: 'Search',
				loading: false,
				loadingMore: true,
				virtualScroll: true,
				itemHeight: 32,
				filteredOptions: options,
				labelField: 'label',
				selectItem,
				isSelected: (o: any) => o.id === 1,
				highlightedIndex: 0,
				setHighlightedIndex,
			},
			global,
		})
		const items = wList.findAll('.KCombobox__options-list-item')
		expect(items.length).toBeGreaterThan(0)
		await items[0].trigger('mouseenter')
		await items[0].trigger('click')
		expect(setHighlightedIndex).toHaveBeenCalled()
		expect(selectItem).toHaveBeenCalled()
	})
})

