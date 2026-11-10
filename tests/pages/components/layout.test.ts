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

    const layouts = wrapper.findAllComponents(KLayout)
    expect(layouts.length).toBeGreaterThanOrEqual(2)

    // Verify full application layout slot rendering (header, aside, main, footer)
    expect(layouts[0].text()).toContain('🚀 App Brand')
    expect(layouts[0].text()).toContain('📂 Dashboard')
    expect(layouts[0].text()).toContain('Main Content Area')
    expect(layouts[0].text()).toContain('© 2026 Katlux UI Toolkit')

    // Verify presence-based adaptation layout (header and main only)
    expect(layouts[1].text()).toContain('🛒 Store Checkout')
    expect(layouts[1].text()).toContain('Full-Width Content (No Aside)')
  })
})
