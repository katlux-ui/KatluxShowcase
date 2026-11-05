import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TreePage from '~/pages/components/tree.vue'
import KTree from '#toolkit/components/KTree/KTree.global.vue'

describe('Tree Component Page (apps/showcase/pages/components/tree.vue)', () => {
  it('should render tree page and mount tree component interactively', async () => {
    const wrapper = mount(TreePage, {
      global: {
        components: {
          KTree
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

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Tree')

    const trees = wrapper.findAllComponents(KTree)
    expect(trees.length).toBeGreaterThan(0)
  })
})

