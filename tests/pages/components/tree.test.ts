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

    const trees = wrapper.findAllComponents(KTree)
    expect(trees.length).toBeGreaterThanOrEqual(3)

    // Verify first client-side tree nodes
    const firstTree = trees[0]
    expect(firstTree.props('dataProvider')).toBeDefined()
    expect(firstTree.text()).toContain('Root Folder')
    expect(firstTree.text()).toContain('Secondary Root')

    // Expand/collapse interaction on tree node toggle
    const toggleBtn = firstTree.find('.tree-toggle')
    expect(toggleBtn.exists()).toBe(true)
    const initialNodeCount = firstTree.findAll('.tree-node').length
    await toggleBtn.trigger('click')
    await wrapper.vm.$nextTick()
    // Child nodes are revealed upon expanding
    expect(firstTree.findAll('.tree-node').length).toBeGreaterThan(initialNodeCount)

    // Verify selectable tree configuration
    expect(trees[2].props('selectable')).toBe(true)

    // Verify virtual scrolling tree configuration
    const virtualTree = trees.find((t) => t.props('virtualScroll') === true)
    expect(virtualTree).toBeDefined()
    expect(virtualTree!.props('itemHeight')).toBe(32)
    expect(virtualTree!.props('viewportHeight')).toBe(360)

    // Verify zero-trust encrypted tree security status
    expect(wrapper.text()).toContain('Total Tree Nodes: 8 (Encrypted)')
  })
})

