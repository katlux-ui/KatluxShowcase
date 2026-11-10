import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import TooltipPage from '~/pages/components/tooltip.vue'
import KTooltip from '#toolkit/components/KTooltip/KTooltip.global.vue'

describe('Tooltip Component Page (apps/showcase/pages/components/tooltip.vue)', () => {
  it('should render tooltip page and display tooltips interactively', async () => {
    const wrapper = mount(TooltipPage, {
      global: {
        components: {
          KTooltip
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const tooltips = wrapper.findAllComponents(KTooltip)
    expect(tooltips.length).toBeGreaterThanOrEqual(4)

    // Initial state: no tooltips in DOM
    expect(document.body.querySelector('.KTooltip')).toBeNull()

    // Hover over top tooltip trigger
    await tooltips[0].find('.KTooltip-wrapper').trigger('mouseenter')
    await wrapper.vm.$nextTick()

    // Assert tooltip is teleported and displays text
    const tooltipEl = document.body.querySelector('.KTooltip')
    expect(tooltipEl).not.toBeNull()
    expect(tooltipEl?.textContent).toContain('Top Tooltip')
    expect(tooltipEl?.classList.contains('top')).toBe(true)

    // Mouse leave dismisses tooltip
    await tooltips[0].find('.KTooltip-wrapper').trigger('mouseleave')
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('.KTooltip')).toBeNull()
  })
})

