import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import PanelPage from '~/pages/components/panel.vue'
import KPanel from '#toolkit/components/KPanel/KPanel.global.vue'

describe('Panel Component Page (apps/showcase/pages/components/panel.vue)', () => {
  it('should render panel page and display panel content interactively', async () => {
    const wrapper = mount(PanelPage, {
      global: {
        components: {
          KPanel
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Panel')

    const panels = wrapper.findAllComponents(KPanel)
    expect(panels.length).toBeGreaterThan(0)
  })
})

