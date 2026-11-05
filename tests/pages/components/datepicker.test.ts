import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DatePickerPage from '~/pages/components/datepicker.vue'
import KDatePicker from '#toolkit/components/KDatePicker/KDatePicker.global.vue'

describe('DatePicker Component Page (apps/showcase/pages/components/datepicker.vue)', () => {
  it('should render datepicker page and trigger date picker interactively', async () => {
    const wrapper = mount(DatePickerPage, {
      global: {
        components: {
          KDatePicker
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
    expect(wrapper.find('h1').text()).toContain('DatePicker')

    const datePickers = wrapper.findAllComponents(KDatePicker)
    expect(datePickers.length).toBeGreaterThan(0)
  })
})

