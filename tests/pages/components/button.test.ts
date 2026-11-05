import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ButtonPage from '~/pages/components/button.vue'
import KButton from '#toolkit/components/KButton/KButton.global.vue'

describe('Button Component Page (apps/showcase/pages/components/button.vue)', () => {
  it('should render button page and handle button clicks interactively', async () => {
    const wrapper = mount(ButtonPage, {
      global: {
        components: {
          KButton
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
    expect(wrapper.find('h1').text()).toContain('Button')

    const buttons = wrapper.findAllComponents(KButton)
    expect(buttons.length).toBeGreaterThan(0)

    // Click first mounted button
    await buttons[0].trigger('click')
    expect(buttons[0].text().length).toBeGreaterThan(0)
  })
})

