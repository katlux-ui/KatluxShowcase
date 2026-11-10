/**
 * Order domain types, enumeration constants, and data transfer objects.
 */

export enum EOrderStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  PAID = 'paid',
  SHIPPED = 'shipped',
  DELIVERED = 'delivered',
  REFUNDED = 'refunded',
  CANCELLED = 'cancelled'
}

export interface IOrderRow {
  orderId: string
  customerName: string
  customerEmail?: string
  taxId?: string
  billingAddress?: string
  shippingAddress?: string
  currency?: string
  subtotal?: number
  taxAmount?: number
  amount: number
  status: EOrderStatus
  paymentMethod?: string
  trackingNumber?: string
  createdAt: string
  updatedAt?: string
  notes?: string
}

export interface IOrderSummaryDTO {
  totalOrders: number
  grossRevenue: number
  pendingFulfillmentCount: number
}
