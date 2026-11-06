import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import IconPage from '~/pages/components/icon.vue'
import KIcon from '#toolkit/components/KIcon/KIcon.global.vue'

describe('Icon Component Page (apps/showcase/pages/components/icon.vue)', () => {
  it('should render icon page and mount icons interactively', async () => {
    const wrapper = mount(IconPage, {
      global: {
        components: {
          KIcon
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const icons = wrapper.findAllComponents(KIcon)
    expect(icons.length).toBeGreaterThan(10)

    // Verify close icon and its SVG rendering
    const closeIcon = icons.find((i) => i.props('iconname') === 'close')
    expect(closeIcon).toBeDefined()
    expect(closeIcon!.props('width')).toBe('30')
    expect(closeIcon!.props('height')).toBe('30')
    expect(closeIcon!.find('svg').exists()).toBe(true)

    // Verify calendar icon with custom sizing
    const calendarIcon = icons.find((i) => i.props('iconname') === 'calendar')
    expect(calendarIcon).toBeDefined()
    expect(calendarIcon!.props('width')).toBe('32')
  })
})

