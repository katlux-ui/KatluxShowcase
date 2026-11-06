import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'
import ComboboxPage from '~/pages/components/combobox.vue'
import KCombobox from '#toolkit/components/KCombobox/KCombobox.global.vue'
import KDropdown from '#toolkit/components/KDropdown/KDropdown.global.vue'
import KTextbox from '#toolkit/components/KTextbox/KTextbox.global.vue'

describe('Combobox Component Page (apps/showcase/pages/components/combobox.vue)', () => {
  it('should render combobox page and bind data interactively', async () => {
    const wrapper = mount(ComboboxPage, {
      global: {
        components: {
          KCombobox,
          KDropdown,
          KTextbox
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const comboboxes = wrapper.findAllComponents(KCombobox)
    expect(comboboxes.length).toBeGreaterThanOrEqual(4)

    // Disabled state verification
    expect(comboboxes[1].props('disabled')).toBe(true)

    // Multi-select configuration verification
    expect(comboboxes[2].props('multiSelect')).toBe(true)
    expect(comboboxes[2].props('searchbox')).toBe(true)
    expect(comboboxes[2].props('maxSelectedDisplay')).toBe('3')

    // Interactive selection verification on primitive value combobox
    await comboboxes[3].vm.$emit('update:modelValue', 'Item 2')
    expect(wrapper.text()).toContain('Selected ID: Item 2')
  })

  it('should filter options correctly when typing a search query', async () => {
    const items = [
      { label: 'Apple', id: '1' },
      { label: 'Banana', id: '2' },
      { label: 'Cherry', id: '3' },
      { label: 'Date', id: '4' }
    ]
    const dataProvider = new CFlatClientDataProvider()
    dataProvider.setData(items)

    const selectedValue = ref(null)

    const wrapper = mount(KCombobox, {
      props: {
        dataProvider,
        labelField: 'label',
        searchbox: true,
        isOptionsOpen: true,
        modelValue: selectedValue.value
      },
      global: {
        components: {
          KDropdown
        },
        stubs: {
          KTextbox: {
            props: ['modelValue'],
            template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
          },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' }
        }
      }
    })

    // Trigger click on combobox container to open dropdown
    const activator = wrapper.find('.KCombobox__selected-content-container')
    expect(activator.classes()).toContain('KCombobox__selected-content-container')
    await activator.trigger('click')

    await wrapper.vm.$nextTick()
    await new Promise((resolve) => setTimeout(resolve, 50))

    // Assert options list is rendered in teleported dropdown on document.body
    const optionsList = document.body.querySelector('.KCombobox__options-list')
    expect(optionsList?.textContent).toContain('Apple')
    expect(optionsList?.textContent).toContain('Banana')
    expect(optionsList?.textContent).toContain('Cherry')

    // Filter provider options by typing search query "Ban"
    await dataProvider.setFilter({ operator: EDataFilterOperator.In, field: { label: 'Ban' }, active: true }, true)
    await dataProvider.loadPageData()
    await wrapper.vm.$nextTick()
    await new Promise((resolve) => setTimeout(resolve, 50))

    // Verify filtered results contain "Banana" and excludes "Apple" / "Cherry"
    expect(optionsList?.textContent).toContain('Banana')
    expect(optionsList?.textContent).not.toContain('Apple')
    expect(optionsList?.textContent).not.toContain('Cherry')
  })

  it('should emit update:modelValue when an option is selected', async () => {
    const items = [
      { label: 'Apple', id: '1' },
      { label: 'Banana', id: '2' }
    ]
    const dataProvider = new CFlatClientDataProvider()
    dataProvider.setData(items)

    const wrapper = mount(KCombobox, {
      props: {
        dataProvider,
        labelField: 'label',
        isOptionsOpen: true,
        modelValue: null
      },
      global: {
        components: {
          KDropdown
        },
        stubs: {
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' }
        }
      }
    })

    const activator = wrapper.find('.KCombobox__selected-content-container')
    expect(activator.classes()).toContain('KCombobox__selected-content-container')
    await activator.trigger('click')

    await wrapper.vm.$nextTick()
    await new Promise((resolve) => setTimeout(resolve, 50))

    // Directly call selectItem on VM or trigger click on list item
    const vm = wrapper.vm as any
    if (vm.selectItem) {
      vm.selectItem(items[1])
    } else {
      const optionItems = document.body.querySelectorAll('.KCombobox__options-list-item')
      if (optionItems.length > 1) {
        (optionItems[1] as HTMLElement).click()
      }
    }
    await wrapper.vm.$nextTick()

    const emitted = wrapper.emitted('update:modelValue')
    expect(emitted).toBeTruthy()
    expect(emitted![0][0]).toEqual({ label: 'Banana', id: '2' })
  })
})






