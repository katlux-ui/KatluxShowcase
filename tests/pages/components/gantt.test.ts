import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import GanttPage from '~/pages/components/gantt.vue'
import KGantt from '#toolkit/components/KGantt/KGantt.global.vue'
import KTreeView from '#toolkit/components/KTreeView/KTreeView.global.vue'
import KDatatable from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KPagination from '#toolkit/components/KPagination/KPagination.global.vue'

describe('Gantt Component Page (apps/showcase/pages/components/gantt.vue)', () => {
  it('should render gantt page and mount gantt component interactively', async () => {
    const wrapper = mount(GanttPage, {
      global: {
        components: {
          KGantt,
          KTreeView,
          KDatatable,
          KPagination
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KButton: { template: '<button class="k-button-stub" @click="$emit(\'click\')"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const gantts = wrapper.findAllComponents(KGantt)
    expect(gantts.length).toBeGreaterThanOrEqual(2)

    const gantt = gantts[0]
    expect(gantt.props('columns')).toBeDefined()
    expect(gantt.props('editable')).toBe(true)

    // Interactively click zoom in button and verify timeline update events
    const buttons = wrapper.findAll('button')
    const zoomInBtn = buttons.find((b) => b.text().includes('Zoom In'))
    expect(zoomInBtn).toBeDefined()
    await zoomInBtn!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(gantt.emitted('update:startingPoint')).toBeDefined()
    expect(gantt.emitted('update:endingPoint')).toBeDefined()

    // Verify virtual scrolling high-density gantt configuration
    const virtualGantt = gantts[1]
    expect(virtualGantt.props('virtualScroll')).toBe(true)
    expect(virtualGantt.props('itemHeight')).toBe(40)
    expect(virtualGantt.props('viewportHeight')).toBe(450)
    expect(wrapper.text()).toContain('Renders 500+ nested hierarchical resource rows')
    expect(wrapper.text()).toContain('Zero-Trust Gantt Resource Security Console')
  })
})

