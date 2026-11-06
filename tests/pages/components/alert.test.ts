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

    const alerts = wrapper.findAllComponents(KAlert)
    expect(alerts.length).toBeGreaterThanOrEqual(8)

    // Verify presence of all 4 semantic alert types
    expect(alerts.some((a) => a.props('type') === 'info')).toBe(true)
    expect(alerts.some((a) => a.props('type') === 'success')).toBe(true)
    expect(alerts.some((a) => a.props('type') === 'warning')).toBe(true)
    expect(alerts.some((a) => a.props('type') === 'danger')).toBe(true)

    // Verify title rendering on titled alerts
    const titledAlert = alerts.find((a) => a.props('title') === 'Action Required')
    expect(titledAlert).toBeDefined()
    expect(titledAlert!.text()).toContain('Your session will expire in 5 minutes')

    // Test dismiss action on dismissible alert
    const dismissibleAlert = alerts.find((a) => a.props('dismissible') === true)
    expect(dismissibleAlert).toBeDefined()
    const dismissBtn = dismissibleAlert!.find('button.alert-dismiss')
    expect(dismissBtn.exists()).toBe(true)
    await dismissBtn.trigger('click')
    expect(dismissibleAlert!.find('.KAlert').exists()).toBe(false)
  })
})

