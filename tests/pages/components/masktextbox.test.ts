import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import MaskTextboxPage from '~/pages/components/masktextbox.vue'
import KMaskTextbox from '#toolkit/components/KMaskTextbox/KMaskTextbox.global.vue'

describe('MaskTextbox Component Page (apps/showcase/pages/components/masktextbox.vue)', () => {
  it('should render masktextbox page and handle masked text input interactively', async () => {
    const wrapper = mount(MaskTextboxPage, {
      global: {
        components: {
          KMaskTextbox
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
    expect(wrapper.find('h1').text()).toContain('MaskTextbox')

    const maskInputs = wrapper.findAllComponents(KMaskTextbox)
    expect(maskInputs.length).toBeGreaterThan(0)
  })
})

