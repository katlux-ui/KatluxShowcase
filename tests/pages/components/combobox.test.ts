import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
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

    expect(wrapper.exists()).toBe(true)
    expect(wrapper.find('h1').text()).toContain('Combobox')

    const comboboxes = wrapper.findAllComponents(KCombobox)
    expect(comboboxes.length).toBeGreaterThan(0)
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
    if (activator.exists()) {
      await activator.trigger('click')
    }

    await wrapper.vm.$nextTick()
    await new Promise((resolve) => setTimeout(resolve, 50))

    // Assert options list is rendered in teleported dropdown on document.body
    expect(document.body.textContent).toContain('Apple')
    expect(document.body.textContent).toContain('Banana')
    expect(document.body.textContent).toContain('Cherry')

    // Find search input inside teleported dropdown content and type "Ban"
    const searchInput = wrapper.findComponent({ name: 'KTextbox' }) || wrapper.find('input')
    if (searchInput.exists()) {
      await searchInput.setValue('Ban')
      await wrapper.vm.$nextTick()
      await new Promise((resolve) => setTimeout(resolve, 50))

      // Verify filtered results contain "Banana" and excludes "Apple" / "Cherry"
      expect(document.body.textContent).toContain('Banana')
      expect(document.body.textContent).not.toContain('Apple')
      expect(document.body.textContent).not.toContain('Cherry')
    }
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
    if (activator.exists()) {
      await activator.trigger('click')
    }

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






