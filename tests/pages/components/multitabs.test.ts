import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KMultiTabsPage from '~/pages/components/kmultitabs.vue'
import KMultiTabs from '#toolkit/components/KMultiTabs/KMultiTabs.global.vue'

describe('KMultiTabs Component Page (apps/showcase/pages/components/kmultitabs.vue)', () => {
  it('should render kmultitabs page and mount KMultiTabs component interactively', async () => {
    const wrapper = mount(KMultiTabsPage, {
      global: {
        components: {
          KMultiTabs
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

    const kMultiTabs = wrapper.findComponent(KMultiTabs)
    expect(kMultiTabs.exists()).toBe(true)

    // Initial tab content verification
    expect(wrapper.text()).toContain('User Profile')

    // Click Split Screen button
    const splitBtn = wrapper.find('.action-bar button')
    await splitBtn.trigger('click')

    // Close Split button becomes visible when split panes exist
    expect(wrapper.text()).toContain('Close Split')

    // Click Close Split button
    const closeBtn = wrapper.findAll('.action-bar button').find((b) => b.text().includes('Close Split'))
    expect(closeBtn).toBeDefined()
    await closeBtn!.trigger('click')
    expect(wrapper.text()).not.toContain('Close Split')
  })
})
