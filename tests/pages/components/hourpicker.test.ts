import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import HourPickerPage from '~/pages/components/hourpicker.vue'
import KHourPicker from '#toolkit/components/KHourPicker/KHourPicker.global.vue'

describe('HourPicker Component Page (apps/showcase/pages/components/hourpicker.vue)', () => {
  it('should render hourpicker page and mount hour picker interactively', async () => {
    const wrapper = mount(HourPickerPage, {
      global: {
        components: {
          KHourPicker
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
    expect(wrapper.find('h1').text()).toContain('HourPicker')

    const hourPickers = wrapper.findAllComponents(KHourPicker)
    expect(hourPickers.length).toBeGreaterThan(0)
  })
})

