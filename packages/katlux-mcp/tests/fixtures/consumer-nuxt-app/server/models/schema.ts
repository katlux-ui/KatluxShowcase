import { pgTable, text, numeric, timestamp, varchar } from 'drizzle-orm/pg-core'

/**
 * Drizzle ORM schema mapping for PostgreSQL 'orders' table.
 */
export const ordersTable = pgTable('orders', {
  orderId: varchar('order_id', { length: 64 }).primaryKey(),
  customerName: varchar('customer_name', { length: 255 }).notNull(),
  customerEmail: varchar('customer_email', { length: 255 }).notNull(),
  taxId: varchar('tax_id', { length: 50 }),
  billingAddress: text('billing_address'),
  shippingAddress: text('shipping_address'),
  currency: varchar('currency', { length: 3 }).default('USD'),
  subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull().default('0.00'),
  taxAmount: numeric('tax_amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
  status: varchar('status', { length: 32 }).notNull().default('pending'),
  paymentMethod: varchar('payment_method', { length: 50 }),
  trackingNumber: varchar('tracking_number', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow()
})
