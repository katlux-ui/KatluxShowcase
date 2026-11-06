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
          KButton: { template: '<button class="k-button-stub" @click="$emit(\'click\')"><slot /></button>' },
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KTextbox: { template: '<div class="k-textbox-stub"></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const hourPickers = wrapper.findAllComponents(KHourPicker)
    expect(hourPickers.length).toBeGreaterThanOrEqual(5)

    // Initial selected state
    expect(wrapper.text()).toContain('Selected: None')

    // Interactively update model on first hour picker
    await hourPickers[0].vm.$emit('update:modelValue', '14:30')
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Selected: 14:30')

    // Test dropdown open toggle via v-model:isOpen
    await hourPickers[4].vm.$emit('update:isOpen', true)
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('Is Open: true')

    // Verify disabled hour picker
    expect(hourPickers[5].props('disabled')).toBe(true)
  })
})

