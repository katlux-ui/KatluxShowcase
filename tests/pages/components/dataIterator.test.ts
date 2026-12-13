import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DataIteratorPage from '~/pages/components/dataIterator.vue'
import KDataIterator from '#toolkit/components/KDatatable/KDataIterator.global.vue'
import KPagination from '#toolkit/components/KPagination/KPagination.global.vue'
import KTextbox from '#toolkit/components/KTextbox/KTextbox.global.vue'

describe('DataIterator Component Page (apps/showcase/pages/components/dataIterator.vue)', () => {
  it('should render dataIterator page and iterate over data items interactively', async () => {
    const wrapper = mount(DataIteratorPage, {
      global: {
        components: {
          KDataIterator,
          KPagination,
          KTextbox
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTooltip: { template: '<div class="k-tooltip-stub"><slot /></div>' },
          KButton: { template: '<button class="k-button-stub"><slot /></button>' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    const dataIterators = wrapper.findAllComponents(KDataIterator)
    expect(dataIterators.length).toBeGreaterThanOrEqual(2)

    // Verify basic data iterator props and exact action definitions
    expect(dataIterators[0].props('dataProvider')).toBeDefined()
    expect(dataIterators[0].props('dataProvider').pageSize).toBe(12)
    expect(dataIterators[0].props('columns')).toBe(3)
    expect(dataIterators[0].props('showLayoutToggle')).toBe(true)
    const bulkActions = dataIterators[0].props('bulkActions')
    expect(bulkActions).toHaveLength(2)
    expect(bulkActions[0].label).toBe('Delete Selected')
    expect(bulkActions[0].type).toBe('danger')
    expect(bulkActions[1].label).toBe('Edit Selected')
    expect(bulkActions[1].type).toBe('primary')

    // Verify virtual scrolling iterator configuration
    expect(dataIterators[1].props('virtualScroll')).toBe(true)
    expect(dataIterators[1].props('itemHeight')).toBe(80)
    expect(dataIterators[1].props('viewportHeight')).toBe(400)

    // Verify zero-trust encrypted cards disclosure
    expect(wrapper.text()).toContain('Total Encrypted Cards: 30 (In-Memory)')
    expect(wrapper.text()).toContain('Zero-Trust In-Memory Security Console')

    // Interactive search query input
    const searchInput = wrapper.find('.KTextbox input')
    expect(searchInput.exists()).toBe(true)
    await searchInput.setValue('Alexander')
    expect((wrapper.vm as any).search).toBe('Alexander')

    wrapper.unmount()
  })
})

