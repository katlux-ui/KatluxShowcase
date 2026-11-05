import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TreePickerPage from '~/pages/components/treepicker.vue'
import KTreePicker from '#toolkit/components/KTreePicker/KTreePicker.global.vue'

describe('TreePicker Component Page (apps/showcase/pages/components/treepicker.vue)', () => {
  it('should render treepicker page and mount tree picker interactively', async () => {
    const wrapper = mount(TreePickerPage, {
      global: {
        components: {
          KTreePicker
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
    expect(wrapper.find('h1').text()).toContain('TreePicker')

    const treePickers = wrapper.findAllComponents(KTreePicker)
    expect(treePickers.length).toBeGreaterThan(0)
  })
})

