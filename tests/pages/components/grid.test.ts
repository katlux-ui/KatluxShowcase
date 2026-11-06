import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import GridPage from '~/pages/components/grid.vue'
import KGrid from '#toolkit/components/KGrid/KGrid.global.vue'

describe('Grid Component Page (apps/showcase/pages/components/grid.vue)', () => {
  it('should render grid page and render layout grid interactively', async () => {
    const wrapper = mount(GridPage, {
      global: {
        components: {
          KGrid
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const grids = wrapper.findAllComponents(KGrid)
    expect(grids.length).toBeGreaterThanOrEqual(3)

    // Verify grid layout properties (direction and flexChild)
    const columnGrids = grids.filter((g) => g.props('direction') === 'column')
    expect(columnGrids.length).toBeGreaterThanOrEqual(1)

    const flexGrid = grids.find((g) => Boolean(g.props('flexChild')))
    expect(flexGrid).toBeDefined()
    expect(flexGrid!.props('align')).toBe('stretch')

    // Verify slotted content renders properly inside grids
    expect(wrapper.text()).toContain('content1asdasdasdasd')
  })
})

