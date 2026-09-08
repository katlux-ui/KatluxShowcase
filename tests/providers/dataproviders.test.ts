import { describe, it, expect } from 'vitest'
import {
  CFlatClientDataProvider,
  CAPIFlatServerDataProvider,
  EDataFilterOperator,
  ECacheStrategy
} from '@katlux/providers'

describe('Katlux DataProviders Integration & Unit Tests', () => {
  describe('CFlatClientDataProvider', () => {
    it('should initialize data and paginate correctly', async () => {
      const data = Array.from({ length: 30 }, (_, i) => ({
        id: i + 1,
        title: `Item ${i + 1}`
      }))

      const provider = new CFlatClientDataProvider({ pageSize: 10 })
      provider.setData(data)

      expect(provider.allData.value.length).toBe(30)
      expect(provider.rowCount.value).toBe(30)
      expect(provider.pageData.value.length).toBe(10)
      expect(provider.pageData.value[0].title).toBe('Item 1')
      expect(provider.pageData.value[9].title).toBe('Item 10')

      // Switch to page 2 and recalculate pageData
      provider.setCurrentPage(2)
      provider.loadPageData()

      expect(provider.currentPage.value).toBe(2)
      expect(provider.pageData.value.length).toBe(10)
      expect(provider.pageData.value[0].title).toBe('Item 11')
      expect(provider.pageData.value[9].title).toBe('Item 20')
    })

    it('should sort data in ascending and descending directions', async () => {
      const data = [
        { id: 3, name: 'Charlie' },
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' }
      ]

      const provider = new CFlatClientDataProvider()
      provider.setData(data)

      // Sort by name ASC
      provider.setSortList([{ field: 'name', direction: 'asc' }])
      provider.loadPageData()
      expect(provider.pageData.value[0].name).toBe('Alice')
      expect(provider.pageData.value[2].name).toBe('Charlie')

      // Sort by name DESC
      provider.setSortList([{ field: 'name', direction: 'desc' }])
      provider.loadPageData()
      expect(provider.pageData.value[0].name).toBe('Charlie')
      expect(provider.pageData.value[2].name).toBe('Alice')
    })

    it('should filter data using In and Equal operators', async () => {
      const data = [
        { id: 1, category: 'Electronics', name: 'Laptop' },
        { id: 2, category: 'Books', name: 'Novel' },
        { id: 3, category: 'Electronics', name: 'Smartphone' }
      ]

      const provider = new CFlatClientDataProvider()
      provider.setData(data)

      // Filter by category == Electronics
      provider.setFilter({
        operator: EDataFilterOperator.Equal,
        field: { category: 'Electronics' },
        active: true
      })
      provider.loadPageData()

      expect(provider.filteredData.value.length).toBe(2)
      expect(provider.filteredData.value.map((i) => i.name)).toEqual(['Laptop', 'Smartphone'])

      // Filter by name containing "smart" (In operator)
      provider.setFilter({
        operator: EDataFilterOperator.In,
        field: { name: 'smart' },
        active: true
      })
      provider.loadPageData()

      expect(provider.filteredData.value.length).toBe(1)
      expect(provider.filteredData.value[0].name).toBe('Smartphone')
    })
  })

  describe('CAPIFlatServerDataProvider', () => {
    it('should initialize server provider with cache options', () => {
      const provider = new CAPIFlatServerDataProvider({
        pageSize: 15,
        SSR: true,
        cacheStrategy: ECacheStrategy.Session,
        urlPageParam: 'page'
      })

      expect(provider.pageSize.value).toBe(15)
      expect(provider.SSR.value).toBe(true)
      expect(provider.urlPageParam.value).toBe('page')
    })

    it('should allow setting API URL and triggering refresh', async () => {
      const provider = new CAPIFlatServerDataProvider({ pageSize: 10 })
      await provider.setAPIUrl('/api/test-endpoint')

      expect(provider.apiUrl.value).toBe('/api/test-endpoint')

      // Trigger soft refresh and hard refresh without crashing
      await expect(provider.refresh()).resolves.not.toThrow()
      await expect(provider.refresh(true)).resolves.not.toThrow()
    })
  })
})
