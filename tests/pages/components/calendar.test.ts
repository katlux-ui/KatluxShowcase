import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import CalendarPage from '~/pages/components/calendar.vue'
import KCalendar from '#toolkit/components/KCalendar/KCalendar.global.vue'
import KCalendarMonth from '#toolkit/components/KCalendar/KCalendarMonth.global.vue'

describe('Calendar Component Page (apps/showcase/pages/components/calendar.vue)', () => {
  it('should render calendar page and mount calendar interactively', async () => {
    const wrapper = mount(CalendarPage, {
      global: {
        components: {
          KCalendar,
          KCalendarMonth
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

    const calendars = wrapper.findAllComponents(KCalendar)
    expect(calendars.length).toBeGreaterThanOrEqual(3)

    // Month view calendar verification
    const monthCalendar = calendars[0]
    expect(monthCalendar.find('.month-view').exists()).toBe(true)
    expect(monthCalendar.text()).toContain('2025')
    expect(monthCalendar.find('.month-name').text()).toBe('June')

    // Navigate to next month interactively
    const nextBtn = monthCalendar.find('.view-header .next')
    expect(nextBtn.exists()).toBe(true)
    await nextBtn.trigger('click')
    await wrapper.vm.$nextTick()

    // Assert that the month name updated to July
    expect(monthCalendar.find('.month-name').text()).toBe('July')

    // Interactive day selection on calendar
    const activeDays = monthCalendar.findAll('.calendar-days .day:not(.empty)')
    expect(activeDays.length).toBeGreaterThan(0)
    await activeDays[14].trigger('click')
    expect(monthCalendar.emitted('dayClicked')).toBeDefined()

    // Week view calendar verification
    const weekCalendar = calendars[2]
    expect(weekCalendar.props('view')).toBe('week')
    expect(weekCalendar.find('.week-view').exists()).toBe(true)
  })
})

