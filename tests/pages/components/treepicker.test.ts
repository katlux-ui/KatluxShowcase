import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TreePickerPage from '~/pages/components/treepicker.vue'
import KTreePicker from '#toolkit/components/KTreePicker/KTreePicker.global.vue'
import KTree from '#toolkit/components/KTree/KTree.global.vue'

describe('TreePicker Component Page (apps/showcase/pages/components/treepicker.vue)', () => {
  it('should render treepicker page and mount tree picker interactively', async () => {
    const wrapper = mount(TreePickerPage, {
      global: {
        components: {
          KTreePicker,
          KTree
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KCheckbox: { template: '<input type="checkbox" />' },
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KTextbox: { template: '<div class="k-textbox-stub"></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const treePickers = wrapper.findAllComponents(KTreePicker)
    expect(treePickers.length).toBeGreaterThanOrEqual(3)

    // Initial selected state
    expect(wrapper.text()).toContain('Selected: None')

    // Interactively select a node via model update
    await treePickers[0].vm.$emit('update:modelValue', { id: 1, name: 'Documents' })
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Selected: Documents')

    // Verify virtual scrolling tree picker configuration
    const virtualTreePicker = treePickers.find((t) => t.props('virtualScroll') === true)
    expect(virtualTreePicker).toBeDefined()
    expect(virtualTreePicker!.props('itemHeight')).toBe(32)
    expect(virtualTreePicker!.props('viewportHeight')).toBe(320)

    // Verify zero-trust encrypted tree picker disclosure
    expect(wrapper.text()).toContain('Zero-Trust TreePicker Security Console')
    expect(wrapper.text()).toContain('Total Tree Nodes: 6 (Encrypted)')
  })
})

