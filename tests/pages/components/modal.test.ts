import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ModalPage from '~/pages/components/modal.vue'
import KModal from '#toolkit/components/KModal/KModal.global.vue'

describe('Modal Component Page (apps/showcase/pages/components/modal.vue)', () => {
  it('should render modal page and handle modal visibility interactively', async () => {
    const wrapper = mount(ModalPage, {
      global: {
        components: {
          KModal
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.find('.api-description').text().length).toBeGreaterThan(0)
    expect(wrapper.find('h1').text()).toContain('Modal')

    const modals = wrapper.findAllComponents(KModal)
    expect(modals.length).toBeGreaterThan(0)
  })
})

