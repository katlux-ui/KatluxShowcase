import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ContextMenuPage from '~/pages/components/contextmenu.vue'
import KContextMenu from '#toolkit/components/KContextMenu/KContextMenu.global.vue'

describe('ContextMenu Component Page (apps/showcase/pages/components/contextmenu.vue)', () => {
  it('should render contextmenu page and mount context menu component interactively', async () => {
    const wrapper = mount(ContextMenuPage, {
      attachTo: document.body,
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

    await flushPromises()

    const contextArea = wrapper.find('.context-area')
    expect(contextArea.exists()).toBe(true)

    // Context menu is closed initially
    expect(document.body.querySelector('.KContextMenu')).toBeNull()

    // Right-click to trigger context menu
    contextArea.element.dispatchEvent(new MouseEvent('contextmenu', { clientX: 100, clientY: 100, bubbles: true }))
    await flushPromises()
    await wrapper.vm.$nextTick()

    // Verify teleported context menu items are rendered
    const menu = document.body.querySelector('.KContextMenu')
    expect(menu).not.toBeNull()
    expect(menu?.textContent).toContain('Edit')
    expect(menu?.textContent).toContain('Duplicate')
    expect(menu?.textContent).toContain('Delete')

    // Click menu item to dismiss
    const editLink = document.body.querySelector('.menu-link') as HTMLElement
    editLink?.click()
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('.KContextMenu')).toBeNull()

    wrapper.unmount()
  })
})

