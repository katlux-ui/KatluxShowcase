import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import CompositeInputPage from '~/pages/components/composite-input.vue'
import KCompositeInput from '#toolkit/components/KCompositeInput/KCompositeInput.global.vue'

describe('CompositeInput Component Page (apps/showcase/pages/components/composite-input.vue)', () => {
  it('should render composite-input page and mount component interactively', async () => {
    const wrapper = mount(CompositeInputPage, {
      global: {
        components: {
          KCompositeInput
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTextbox: { template: '<input class="k-textbox-stub" />' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Composite Input')

    const compositeInputs = wrapper.findAllComponents(KCompositeInput)
    expect(compositeInputs.length).toBeGreaterThan(0)
  })
})

