import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DateTimePickerPage from '~/pages/components/datetimepicker.vue'
import KDateTimePicker from '#toolkit/components/KDateTimePicker/KDateTimePicker.global.vue'

describe('DateTimePicker Component Page (apps/showcase/pages/components/datetimepicker.vue)', () => {
  it('should render datetimepicker page and mount datetime picker interactively', async () => {
    const wrapper = mount(DateTimePickerPage, {
      global: {
        components: {
          KDateTimePicker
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
    expect(wrapper.find('h1').text()).toContain('DateTimePicker')

    const dateTimePickers = wrapper.findAllComponents(KDateTimePicker)
    expect(dateTimePickers.length).toBeGreaterThan(0)
  })
})

