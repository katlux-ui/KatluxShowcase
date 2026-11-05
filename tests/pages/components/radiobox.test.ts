import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import RadioboxPage from '~/pages/components/radiobox.vue'
import KRadiobox from '#toolkit/components/KRadiobox/KRadiobox.global.vue'

describe('Radiobox Component Page (apps/showcase/pages/components/radiobox.vue)', () => {
  it('should render radiobox page and handle radio selection interactively', async () => {
    const wrapper = mount(RadioboxPage, {
      global: {
        components: {
          KRadiobox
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
    expect(wrapper.find('h1').text()).toContain('Radiobox')

    const radioboxes = wrapper.findAllComponents(KRadiobox)
    expect(radioboxes.length).toBeGreaterThan(0)

    const firstRadio = radioboxes[0]
    await firstRadio.trigger('click')
    expect(firstRadio.text().length).toBeGreaterThan(0)
  })
})

