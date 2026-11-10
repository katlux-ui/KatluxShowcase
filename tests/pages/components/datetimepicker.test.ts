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
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KTextbox: { template: '<div class="k-textbox-stub"></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const dateTimePickers = wrapper.findAllComponents(KDateTimePicker)
    expect(dateTimePickers.length).toBeGreaterThanOrEqual(4)

    // Initial selected date/time readout
    expect(wrapper.text()).toContain('Selected: 2025-04-11 14:30')

    // Interactively update model on bound datetime picker
    await dateTimePickers[3].vm.$emit('update:modelValue', '10-31-2025')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Oct 31 2025')

    // Verify timeStep and timeFormat configurations
    expect(dateTimePickers[1].props('timeStep')).toBe(15)
    expect(dateTimePickers[2].props('timeFormat')).toBe('hh:mm A')
  })
})

