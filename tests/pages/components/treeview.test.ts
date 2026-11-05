import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TreeViewPage from '~/pages/components/treeview.vue'
import KTreeView from '#toolkit/components/KTreeView/KTreeView.global.vue'

describe('TreeView Component Page (apps/showcase/pages/components/treeview.vue)', () => {
  it('should render treeview page and mount tree view component interactively', async () => {
    const wrapper = mount(TreeViewPage, {
      global: {
        components: {
          KTreeView
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('TreeView')

    const treeViews = wrapper.findAllComponents(KTreeView)
    expect(treeViews.length).toBeGreaterThan(0)
  })
})

