import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import CheckboxPage from '~/pages/components/checkbox.vue'
import KCheckbox from '#toolkit/components/KCheckbox/KCheckbox.global.vue'

describe('Checkbox Component Page (apps/showcase/pages/components/checkbox.vue)', () => {
  it('should render checkbox page and toggle checkboxes interactively', async () => {
    const wrapper = mount(CheckboxPage, {
      global: {
        components: {
          KCheckbox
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
    expect(wrapper.find('h1').text()).toContain('Checkbox')

    const checkboxes = wrapper.findAllComponents(KCheckbox)
    expect(checkboxes.length).toBeGreaterThan(0)

    const firstCheckbox = checkboxes[0]
    await firstCheckbox.trigger('click')
    expect(firstCheckbox.text()).toContain('Standard Checkbox')
  })
})

