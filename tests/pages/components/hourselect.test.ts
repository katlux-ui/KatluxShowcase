import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import HourSelectPage from '~/pages/components/hourselect.vue'
import KHourSelect from '#toolkit/components/KHourSelect/KHourSelect.global.vue'

describe('HourSelect Component Page (apps/showcase/pages/components/hourselect.vue)', () => {
  it('should render hourselect page and mount hour select interactively', async () => {
    const wrapper = mount(HourSelectPage, {
      global: {
        components: {
          KHourSelect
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

    const hourSelects = wrapper.findAllComponents(KHourSelect)
    expect(hourSelects.length).toBe(4)

    // Initial selected state
    expect(wrapper.text()).toContain('Selected: None')

    // Click a time slot in the first hour select
    const timeItems = hourSelects[0].findAll('.time-item')
    expect(timeItems.length).toBeGreaterThan(0)
    const targetItem = timeItems.find((item) => item.text() === '09:30')
    expect(targetItem).toBeDefined()
    await targetItem!.trigger('click')

    // Selected text updates and item gets selected class
    expect(wrapper.text()).toContain('Selected: 09:30')
    expect(targetItem!.classes()).toContain('selected')

    // Custom range check on 4th hour select (09:00 to 17:00)
    const rangeItems = hourSelects[3].findAll('.time-item')
    expect(rangeItems[0].text()).toBe('09:00')
    expect(rangeItems[rangeItems.length - 1].text()).toBe('17:00')
  })
})

