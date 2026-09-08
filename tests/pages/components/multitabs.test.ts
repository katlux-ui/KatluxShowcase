import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import MultiTabsPage from '~/pages/components/multitabs.vue'
import MultiTabs from '#toolkit/components/MultiTabs/MultiTabs.global.vue'

describe('MultiTabs Component Page (apps/showcase/pages/components/multitabs.vue)', () => {
  it('should render multitabs page and mount multi-tabs component interactively', async () => {
    const wrapper = mount(MultiTabsPage, {
      global: {
        components: {
          MultiTabs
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

    expect(wrapper.exists()).toBe(true)
    expect(wrapper.find('h1').text()).toContain('MultiTabs')

    const multiTabs = wrapper.findAllComponents(MultiTabs)
    expect(multiTabs.length).toBeGreaterThan(0)
  })
})

