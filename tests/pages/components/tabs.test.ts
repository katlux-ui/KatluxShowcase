import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TabsPage from '~/pages/components/tabs.vue'
import KTabs from '#toolkit/components/KTabs/KTabs.global.vue'
import KTabItem from '#toolkit/components/KTabs/KTabItem.global.vue'

describe('Tabs Component Page (apps/showcase/pages/components/tabs.vue)', () => {
  it('should render tabs page and switch tabs interactively', async () => {
    const wrapper = mount(TabsPage, {
      global: {
        components: {
          KTabs,
          KTabItem
        },
        stubs: {
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' },
          KButton: {
            props: ['type', 'size'],
            template: '<button class="k-button-stub" @click="$emit(\'click\')"><slot /></button>'
          },
          KRadiobox: { template: '<input type="radio" class="k-radio-stub" />' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Tabs')

    const tabs = wrapper.findAllComponents(KTabs)
    expect(tabs.length).toBeGreaterThan(0)

    // Verify two-way binding status text
    expect(wrapper.text()).toContain('Current Active Tab:')
    expect(wrapper.text()).toContain('overview')

    // Find and click the button that sets activeTab to 'analytics'
    const buttons = wrapper.findAll('button')
    const analyticsBtn = buttons.find(b => b.text().includes('Analytics'))
    if (analyticsBtn) {
      await analyticsBtn.trigger('click')
      expect(wrapper.text()).toContain('analytics')
    }
  })
})

