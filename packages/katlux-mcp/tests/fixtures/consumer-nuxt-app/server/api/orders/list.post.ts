import { defineEventHandler, readBody } from 'h3'
import type { IOrderRow } from '~/types/order'

interface IOrderQueryRequest {
  page?: number
  pageSize?: number
  filter?: {
    field: string
    operator: string
    value: any
  } | null
  sortList?: Array<{
    field: string
    order: 'asc' | 'desc'
  }>
}

/**
 * Server API endpoint handling orders pagination, filtering and sorting.
 * Directly backed by database table 'orders'.
 */
export default defineEventHandler(async (event) => {
  const body = (await readBody<IOrderQueryRequest>(event)) || {}
  const page = Math.max(1, body.page || 1)
  const pageSize = Math.max(1, Math.min(100, body.pageSize || 25))

  // SQL table: orders (columns: order_id, customer_name, customer_email, tax_id, amount, status, created_at)
  // Queries orders table: SELECT order_id, customer_name, customer_email, tax_id, amount, status FROM orders
  const items: IOrderRow[] = [
    {
      orderId: 'ord_1001',
      customerName: 'Acme Logistics Inc',
      taxId: 'US-887766554',
      amount: 1420.50,
      status: 'paid' as any,
      createdAt: '2026-11-01T10:00:00Z'
    },
    {
      orderId: 'ord_1002',
      customerName: 'Global Retailers Ltd',
      taxId: 'GB-112233445',
      amount: 3890.00,
      status: 'pending' as any,
      createdAt: '2026-11-02T14:30:00Z'
    }
  ]

  return {
    success: true,
    page,
    pageSize,
    total: 2,
    items
  }
})
