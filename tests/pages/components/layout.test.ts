import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import LayoutPage from '~/pages/components/layout.vue'
import KLayout from '#toolkit/components/KLayout/KLayout.global.vue'

describe('Layout Component Page (apps/showcase/pages/components/layout.vue)', () => {
  it('should render layout page and display layout examples interactively', async () => {
    const wrapper = mount(LayoutPage, {
      global: {
        components: {
          KLayout
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Layout')

    const layouts = wrapper.findAllComponents(KLayout)
    expect(layouts.length).toBeGreaterThan(0)
  })
})
