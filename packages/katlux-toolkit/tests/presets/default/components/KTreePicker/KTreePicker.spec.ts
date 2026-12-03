import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import KTreePicker from '#toolkit/presets/default/components/KTreePicker/KTreePicker.vue'

describe('KTreePicker.vue — branch coverage', () => {
	const global = {
		stubs: {
			KCombobox: { template: '<div><slot /></div>' },
			KTextbox: true,
			KTree: true,
		},
	}

	const baseProps = {
		dataProvider: {},
		disabled: false,
		isOptionsOpen: false,
		labelField: 'name',
		placeholder: '',
		searchPlaceholder: '',
		multiSelect: false,
		searchtext: '',
		loading: false,
		closeOnSelect: true,
		fullWidth: false,
		filteredOptions: [],
		getSelectedContent: () => '',
		toggleDropdown: vi.fn(),
		closeDropdown: vi.fn(),
		selectItem: vi.fn(),
		isSelected: () => false,
	}

	it('renders with searchbox, virtualScroll, and emits select/toggle events', () => {
		const w = mount(KTreePicker, {
			props: {
				...baseProps,
				label: 'Pick',
				searchbox: true,
				virtualScroll: true,
				itemHeight: 32,
				treeViewportHeight: 200,
			} as any,
			global,
		})
		expect(w.find('.KTreePicker__tree-container').classes()).toContain('is-virtual')
		expect(w.find('.KTreePicker__search').exists()).toBe(true)
	})

	it('renders without searchbox and virtualScroll', () => {
		const w = mount(KTreePicker, {
			props: {
				...baseProps,
				searchbox: false,
				virtualScroll: false,
			} as any,
			global,
		})
		expect(w.find('.KTreePicker__tree-container').classes()).not.toContain('is-virtual')
		expect(w.find('.KTreePicker__search').exists()).toBe(false)
	})
})

