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
          KButton: { template: '<button class="k-button-stub" @click="$emit(\'click\')"><slot /></button>' },
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KTextbox: { template: '<div class="k-textbox-stub"></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const datePickers = wrapper.findAllComponents(KDatePicker)
    expect(datePickers.length).toBeGreaterThan(0)

    // Initial date and calendar open state readouts
    expect(wrapper.text()).toContain('Selected Date: 2025-04-11')
    expect(wrapper.text()).toContain('Calendar Open: false')

    // Open calendar via prop button trigger
    const openBtn = wrapper.findAll('button').find((b) => b.text().includes('Open via Prop'))
    expect(openBtn).toBeDefined()
    await openBtn!.trigger('click')
    expect(wrapper.text()).toContain('Calendar Open: true')

    // Interactively update date model
    await datePickers[0].vm.$emit('update:modelValue', '2025-10-31')
    expect(wrapper.text()).toContain('Selected Date:')
    expect(wrapper.text()).toContain('Oct 31 2025')
  })
})

