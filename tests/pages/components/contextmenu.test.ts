import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ContextMenuPage from '~/pages/components/contextmenu.vue'
import KContextMenu from '#toolkit/components/KContextMenu/KContextMenu.global.vue'

describe('ContextMenu Component Page (apps/showcase/pages/components/contextmenu.vue)', () => {
  it('should render contextmenu page and mount context menu component interactively', async () => {
    const wrapper = mount(ContextMenuPage, {
      global: {
        components: {
          KContextMenu
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTree: { template: '<div class="k-tree-stub"></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Context Menu')

    const contextMenus = wrapper.findAllComponents(KContextMenu)
    expect(contextMenus.length).toBeGreaterThan(0)
  })
})

