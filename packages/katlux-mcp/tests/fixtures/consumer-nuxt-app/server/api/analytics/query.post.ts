export default defineEventHandler(async () => {
  const sql = 'SELECT order_id, customer_name, tax_id, amount, status FROM orders WHERE status = $1'
  return {
    sql
  }
})

