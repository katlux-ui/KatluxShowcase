import { describe, it, expect, vi } from 'vitest'
import { ref, h } from 'vue'
import { mount, config, flushPromises } from '@vue/test-utils'
import { routeLocationKey, routerKey } from 'vue-router'
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'
import { allowExpectedWarnings } from '../../setup'
import DatatablePage from '~/pages/components/datatable.vue'
import KDatatable from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KPagination from '#toolkit/components/KPagination/KPagination.global.vue'
import KButton from '#toolkit/components/KButton/KButton.global.vue'

config.global.provide = {
  ...config.global.provide,
  [routeLocationKey as symbol]: {
    path: '/components/datatable',
    query: {},
    hash: '',
    fullPath: '/components/datatable',
    matched: [],
    params: {},
    meta: {}
  },
  [routerKey as symbol]: {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn()
  }
}

describe('Datatable Component Page (apps/showcase/pages/components/datatable.vue)', () => {

  it('should render datatable page and display data tables interactively', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ rows: [], rowCount: 0, totalCount: 0 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })))
    vi.stubGlobal('$fetch', vi.fn(async () => ({ rows: [], rowCount: 0, totalCount: 0, key: '', hmacKey: '' })))

    try {
      await allowExpectedWarnings(async () => {
        const wrapper = mount(DatatablePage, {
          global: {
            provide: {
              [routeLocationKey as symbol]: {
                path: '/components/datatable',
                query: {},
                hash: '',
                fullPath: '/components/datatable',
                matched: [],
                params: {},
                meta: {}
              }
            },
            components: {
              KDatatable,
              KPagination,
              KButton,
              ClientOnly: {
                render(this: any) { return this.$slots.default?.() }
              }
            },
            stubs: {
              KTabs: { render(this: any) { return h('div', this.$slots.default?.()) } },
              KTabItem: { render(this: any) { return h('div', this.$slots.default?.()) } },
              ShowcaseViewer: { render(this: any) { return h('div', [this.$slots.showcase?.(), this.$slots.code?.()]) } },
              CodeBlock: { render(this: any) { return h('div', this.$slots.default?.()) } },
              KGrid: { render(this: any) { return h('div', this.$slots.default?.()) } },
              KPanel: { render(this: any) { return h('div', [this.$slots.header?.(), this.$slots.default?.()]) } },
              KTooltip: { render(this: any) { return h('div', this.$slots.default?.()) } },
              KTextbox: true,
              KCombobox: true,
              KLoader: true,
              KCheckbox: true,
              KIcon: true,
              KBulkActions: true,
              NuxtLink: true
            }
          }
        })

        const datatables = wrapper.findAllComponents(KDatatable)
        expect(datatables.length).toBeGreaterThan(0)

        const virtualTable = datatables.find(d => d.props('virtualScroll') === true)
        expect(virtualTable).toBeDefined()
        expect(virtualTable?.props('bulkActions')).toBeDefined()
        expect(virtualTable?.props('bulkActions')?.length).toBeGreaterThan(0)

        // Verify showcase architecture badge and trust model disclosure
        const pageHtml = wrapper.html()
        expect(pageHtml).not.toContain('Wire Transport: Zero Plaintext Over HTTP')
        expect(pageHtml).toContain('Architecture: Server-Side Blind Indexing Demo')
        expect(pageHtml).toContain('Cryptographic Trust Model &amp; Blind Index Disclosure')
        expect(pageHtml).not.toMatch(/high-entropy identifiers[^.]*(SSN|tax ID|national ID|phone)/i)
        expect(pageHtml).toContain('random UUID')
        expect(pageHtml).toContain('cryptographic token')
        expect(pageHtml).toContain('offline enumeration')

        await flushPromises()
        wrapper.unmount()
        await flushPromises()
      })
    } finally {
      vi.unstubAllGlobals()
    }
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

// ─── Regression tests for __v_skip ADataProvider consumer fixes ─────────────

describe('KDatatable multi-page selection retention', () => {
  it('should retain selected rows when navigating across pages', async () => {
    const sampleData = Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`
    }))
    const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
    dataProvider.setData(sampleData)

    const selectedRows = ref<any[]>([])

    const wrapper = mount(KDatatable, {
      props: {
        dataProvider,
        visibleFields: ['id', 'name'],
        rowActions: [],
        bulkActions: [{ label: 'Delete', action: () => {} }],
        selectedRows: selectedRows.value,
        'onUpdate:selectedRows': (val: any[]) => { selectedRows.value = val }
      },
      global: {
        components: { KPagination, KButton },
        stubs: {
          KGrid: { template: '<div><slot /></div>' },
          KLoader: { template: '<div></div>' },
          KCheckbox: { template: '<input type="checkbox" />' },
          KIcon: { template: '<span></span>' },
          KTooltip: { template: '<div><slot /></div>' },
          KBulkActions: { template: '<div></div>' }
        }
      }
    })

    await wrapper.vm.$nextTick()

    // Select row 1 on page 1
    selectedRows.value = [{ id: 1, name: 'User 1' }]
    await wrapper.setProps({ selectedRows: selectedRows.value })
    await wrapper.vm.$nextTick()

    // Navigate to page 2
    dataProvider.setCurrentPage(2)
    await wrapper.vm.$nextTick()

    // Selection on page 1 must be retained!
    expect(selectedRows.value).toHaveLength(1)
    expect(selectedRows.value[0].id).toBe(1)
  })
})

describe('KPagination currentPage highlight regression', () => {
  it('should render page 3 button as active when currentPage is 3', async () => {
    const sampleData = Array.from({ length: 50 }, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`
    }))
    const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
    dataProvider.setData(sampleData)
    dataProvider.setCurrentPage(3)

    const wrapper = mount(KPagination, {
      props: { dataProvider },
      global: {
        components: { KButton },
        stubs: {
          KButton: {
            template: '<button :data-current="$attrs[\'aria-current\']"><slot /></button>',
            inheritAttrs: false
          }
        }
      }
    })

    await wrapper.vm.$nextTick()

    const pageButtons = wrapper.findAll('button[data-current="page"]')
    expect(pageButtons.length).toBe(1)
    expect(pageButtons[0].text().trim()).toBe('3')
  })

  it('should render mobile-ready navigation elements and datatable container', async () => {
    const dataProvider = new CFlatClientDataProvider({ pageSize: 5 })
    dataProvider.setData(Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` })))

    const tableWrapper = mount(KDatatable, {
      props: {
        dataProvider,
        visibleFields: ['id', 'name']
      },
      global: {
        components: { KPagination, KButton },
        stubs: {
          KGrid: { render(this: any) { return h('div', this.$slots.default?.()) } },
          KCheckbox: true,
          KIcon: true,
          KBulkActions: true,
          KLoader: true
        }
      }
    })

    const container = tableWrapper.find('.datatable-container')
    expect(container.classes()).toContain('datatable-container')

    const pagination = tableWrapper.find('.k-pagination')
    expect(pagination.classes()).toContain('k-pagination')
    expect(pagination.findAll('li.nav-page').length).toBeGreaterThan(0)
    expect(pagination.find('li.nav-page.is-active').text()).toBe('1')

    await flushPromises()
    tableWrapper.unmount()
    await flushPromises()
  })
})

describe('useChartHitTest findNearestX argument order regression', () => {
  it('should return a result when items and mouseX are in the correct order', async () => {
    const { useChartHitTest } = await import(
      '../../../packages/katlux-block-charts/src/runtime/composables/useChartHitTest'
    )
    const { findNearestX } = useChartHitTest()

    const items = [{ x: 0 }, { x: 50 }, { x: 100 }]
    const fakeAxes: any = {
      fromX: (px: number) => px,
      toX: (val: number) => val,
      toY: (val: number) => val,
      plotLeft: 0,
      plotTop: 0,
      plotWidth: { value: 200 },
      plotHeight: { value: 200 }
    }

    // With correct arg order: (items, mouseX, xField, axes)
    const result = findNearestX(items, 45, 'x', fakeAxes)
    expect(result).not.toBeNull()
    expect(result?.index).toBe(1) // item with x=50 is nearest to mouseX=45
  })
})
