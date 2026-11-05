import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import AlertPage from '~/pages/components/alert.vue'
import KAlert from '#toolkit/components/KAlert/KAlert.global.vue'

describe('Alert Component Page (apps/showcase/pages/components/alert.vue)', () => {
  it('should render alert page and display alerts interactively', async () => {
    const wrapper = mount(AlertPage, {
      global: {
        components: {
          KAlert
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
    expect(wrapper.find('h1').text()).toContain('Alert')

    const alerts = wrapper.findAllComponents(KAlert)
    expect(alerts.length).toBeGreaterThan(0)
  })
})

