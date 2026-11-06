import { CAPIFlatServerDataProvider } from '@katlux/providers'
import type { IOrderRow } from '../types/order'

/**
 * Global composable managing server-side orders data fetching, pagination,
 * multi-column sorting, and encrypted payload transmission.
 */
export const ordersProvider = new CAPIFlatServerDataProvider<IOrderRow>({
  pageSize: 25,
  idKey: 'orderId',
  cache: {
    ttl: 300,
    strategy: 'memory'
  },
  encryption: {
    key: 'SECRET_ENCRYPTION_KEY_MUST_BE_REDACTED',
    algorithm: 'aes-256-gcm'
  }
})

ordersProvider.setAPIUrl('/api/orders/list')

export function useOrders() {
  const refreshOrders = async () => {
    await ordersProvider.refresh()
  }

  const filterByStatus = (status: string | null) => {
    if (!status) {
      ordersProvider.setFilter(null)
    } else {
      ordersProvider.setFilter({
        field: 'status',
        operator: 'eq',
        value: status
      })
    }
  }

  const setPageSize = (size: number) => {
    ordersProvider.setPageSize(size)
  }

  return {
    provider: ordersProvider,
    refreshOrders,
    filterByStatus,
    setPageSize
  }
}
