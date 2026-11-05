import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import CalendarPage from '~/pages/components/calendar.vue'
import KCalendar from '#toolkit/components/KCalendar/KCalendar.global.vue'

describe('Calendar Component Page (apps/showcase/pages/components/calendar.vue)', () => {
  it('should render calendar page and mount calendar interactively', async () => {
    const wrapper = mount(CalendarPage, {
      global: {
        components: {
          KCalendar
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
    expect(wrapper.find('h1').text()).toContain('Calendar')

    const calendars = wrapper.findAllComponents(KCalendar)
    expect(calendars.length).toBeGreaterThan(0)
  })
})

