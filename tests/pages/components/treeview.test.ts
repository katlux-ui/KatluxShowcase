import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TreeViewPage from '~/pages/components/treeview.vue'
import KTreeView from '#toolkit/components/KTreeView/KTreeView.global.vue'
import KDatatable from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KModal from '#toolkit/components/KModal/KModal.global.vue'
import KRadiobox from '#toolkit/components/KRadiobox/KRadiobox.global.vue'
import KPagination from '#toolkit/components/KPagination/KPagination.global.vue'
import KTextbox from '#toolkit/components/KTextbox/KTextbox.global.vue'

describe('TreeView Component Page (apps/showcase/pages/components/treeview.vue)', () => {
  it('should render treeview page and mount tree view component interactively', async () => {
    const wrapper = mount(TreeViewPage, {
      global: {
        components: {
          KTreeView,
          KDatatable,
          KModal,
          KRadiobox,
          KPagination,
          KTextbox
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const treeViews = wrapper.findAllComponents(KTreeView)
    expect(treeViews.length).toBeGreaterThanOrEqual(4)

    const firstTreeView = treeViews[0]
    expect(firstTreeView.props('dataProvider')).toBeDefined()
    expect(firstTreeView.props('columns')).toBeDefined()
    expect(firstTreeView.props('treeColumnIndex')).toBe(1)

    // Verify exact bulk actions configuration
    const bulkActions = firstTreeView.props('bulkActions')
    expect(bulkActions).toHaveLength(2)
    expect(bulkActions[0].label).toBe('Delete Selected')
    expect(bulkActions[1].label).toBe('Export Selected')

    // Interactive name filter input
    const filterInput = wrapper.find('.KTextbox input')
    expect(filterInput.exists()).toBe(true)
    await filterInput.setValue('Engineering')
    expect((wrapper.vm as any).nameFilter1).toBe('Engineering')

    // Verify virtual scrolling treeview configuration
    const virtualTreeView = treeViews.find((t) => t.props('virtualScroll') === true)
    expect(virtualTreeView).toBeDefined()
    expect(virtualTreeView!.props('itemHeight')).toBe(36)
    expect(virtualTreeView!.props('viewportHeight')).toBe(420)

    // Verify zero-trust encrypted treeview disclosure
    expect(wrapper.text()).toContain('Zero-Trust Hierarchical Grid Security Console')
    expect(wrapper.text()).toContain('Total Hierarchy Entities: 6 (Encrypted)')

    wrapper.unmount()
  })
})

