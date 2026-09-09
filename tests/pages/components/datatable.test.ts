import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'
import DatatablePage from '~/pages/components/datatable.vue'
import KDatatable from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KPagination from '#toolkit/components/KPagination/KPagination.global.vue'
import KButton from '#toolkit/components/KButton/KButton.global.vue'

describe('Datatable Component Page (apps/showcase/pages/components/datatable.vue)', () => {
  it('should render datatable page and display data tables interactively', async () => {
    const wrapper = mount(DatatablePage, {
      global: {
        components: {
          KDatatable,
          KPagination,
          KButton
        },
        stubs: {
          KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
          KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
          ShowcaseViewer: { template: '<div class="showcase-viewer-stub"><slot name="showcase" /><slot name="code" /></div>' },
          CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KPanel: { template: '<div class="k-panel-stub"><slot name="header" /><slot /></div>' },
          KTextbox: { template: '<input class="k-textbox-stub" />' },
          KCombobox: { template: '<div class="k-combobox-stub"></div>' },
          KLoader: { template: '<div class="k-loader-stub"></div>' },
          KTooltip: { template: '<div class="k-tooltip-stub"><slot /></div>' },
          KCheckbox: { template: '<input type="checkbox" />' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          NuxtLink: { template: '<a><slot /></a>' }
        }
      }
    })

    expect(wrapper.exists()).toBe(true)
    expect(wrapper.find('h1').text()).toContain('Datatable')

    const datatables = wrapper.findAllComponents(KDatatable)
    expect(datatables.length).toBeGreaterThan(0)
  })

  it('should handle pagination correctly and update rendered table rows', async () => {
    const sampleData = Array.from({ length: 25 }, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`,
      email: `user${i + 1}@example.com`
    }))

    const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
    dataProvider.setData(sampleData)

    const wrapper = mount(KDatatable, {
      props: {
        dataProvider,
        visibleFields: ['id', 'name', 'email']
      },
      global: {
        components: {
          KPagination,
          KButton
        },
        stubs: {
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KLoader: { template: '<div class="k-loader-stub"></div>' },
          KCheckbox: { template: '<input type="checkbox" />' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          KTooltip: { template: '<div><slot /></div>' },
          KBulkActions: { template: '<div></div>' }
        }
      }
    })

    await wrapper.vm.$nextTick()

    // Page 1 assertions: Should contain user1@example.com and user10@example.com, but not user11@example.com
    expect(wrapper.text()).toContain('user1@example.com')
    expect(wrapper.text()).toContain('user10@example.com')
    expect(wrapper.text()).not.toContain('user11@example.com')

    // Navigate to Page 2 using setCurrentPage
    dataProvider.setCurrentPage(2)
    await wrapper.vm.$nextTick()

    // Page 2 assertions: Should contain user11@example.com and user20@example.com, but not user1@example.com or user21@example.com
    expect(wrapper.text()).toContain('user11@example.com')
    expect(wrapper.text()).toContain('user20@example.com')
    expect(wrapper.text()).not.toContain('user1@example.com')
    expect(wrapper.text()).not.toContain('user21@example.com')
  })


  it('should filter table rows dynamically based on search criteria', async () => {
    const sampleData = [
      { id: 1, name: 'Alice Smith', email: 'alice@example.com' },
      { id: 2, name: 'Bob Jones', email: 'bob@example.com' },
      { id: 3, name: 'Charlie Brown', email: 'charlie@example.com' }
    ]

    const dataProvider = new CFlatClientDataProvider()
    dataProvider.setData(sampleData)

    const wrapper = mount(KDatatable, {
      props: {
        dataProvider,
        visibleFields: ['id', 'name', 'email']
      },
      global: {
        components: {
          KPagination,
          KButton
        },
        stubs: {
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KLoader: { template: '<div class="k-loader-stub"></div>' },
          KCheckbox: { template: '<input type="checkbox" />' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          KTooltip: { template: '<div><slot /></div>' },
          KBulkActions: { template: '<div></div>' }
        }
      }
    })

    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Alice Smith')
    expect(wrapper.text()).toContain('Bob Jones')
    expect(wrapper.text()).toContain('Charlie Brown')

    // Filter by name containing "Bob" and trigger immediate loadPageData to bypass 300ms debounce
    dataProvider.setFilter({
      operator: EDataFilterOperator.In,
      field: { name: 'bob' },
      active: true
    })
    dataProvider.loadPageData()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Bob Jones')
    expect(wrapper.text()).not.toContain('Alice Smith')
    expect(wrapper.text()).not.toContain('Charlie Brown')
  })

  it('should ensure loading disappears once client-side data provider loads', async () => {
    const dataProvider = new CFlatClientDataProvider()
    dataProvider.loading = true
    dataProvider.notify()

    const wrapper = mount(KDatatable, {
      props: {
        dataProvider,
        visibleFields: ['id', 'name']
      },
      global: {
        components: { KPagination, KButton },
        stubs: {
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KLoader: { template: '<div class="k-loader-stub" :class="{ loading: $attrs.loading }"></div>' },
          KCheckbox: { template: '<input type="checkbox" />' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          KTooltip: { template: '<div><slot /></div>' },
          KBulkActions: { template: '<div></div>' }
        }
      }
    })

    await wrapper.vm.$nextTick()
    // Loader should be active
    expect(wrapper.find('.k-loader-stub').classes()).toContain('loading')

    // Data finishes loading
    dataProvider.setData([{ id: 1, name: 'Loaded Name' }])
    await wrapper.vm.$nextTick()

    // Loader should disappear
    expect(wrapper.find('.k-loader-stub').classes()).not.toContain('loading')
    expect(wrapper.text()).toContain('Loaded Name')
  })

  it('should render rows for server-side provider when handler returns data', async () => {
    const { CFlatServerDataProvider } = await import('@katlux/providers')
    const serverProvider = new CFlatServerDataProvider({ pageSize: 5 })

    const wrapper = mount(KDatatable, {
      props: {
        dataProvider: serverProvider,
        visibleFields: ['id', 'name', 'email']
      },
      global: {
        components: { KPagination, KButton },
        stubs: {
          KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
          KLoader: { template: '<div class="k-loader-stub" :class="{ loading: $attrs.loading }"></div>' },
          KCheckbox: { template: '<input type="checkbox" />' },
          KIcon: { template: '<span class="k-icon-stub"></span>' },
          KTooltip: { template: '<div><slot /></div>' },
          KBulkActions: { template: '<div></div>' }
        }
      }
    })

    await serverProvider.setPageDataHandler(async () => {
      return {
        rows: [
          { id: 101, name: 'Server Alice', email: 'server.alice@example.com' },
          { id: 102, name: 'Server Bob', email: 'server.bob@example.com' }
        ],
        rowCount: 2
      }
    })

    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Server Alice')
    expect(wrapper.text()).toContain('Server Bob')
    expect(wrapper.text()).not.toContain('no result')
    expect(wrapper.find('.k-loader-stub').classes()).not.toContain('loading')
  })
})



