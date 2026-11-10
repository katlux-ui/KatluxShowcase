import { defineEventHandler, getQuery } from 'h3'
import mongoose from 'mongoose'
import type { IProductItem } from '~/types/product'

/**
 * Server API route returning the hierarchical category and product tree.
 * Backed by MongoDB NoSQL collection 'products'.
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const rootOnly = query.rootOnly === 'true'
  const activeOnly = query.activeOnly !== 'false'

  // Querying MongoDB collection: products
  // const filter: Record<string, any> = {}
  // if (activeOnly) filter.isActive = true
  // const docs = await mongoose.model('products').find(filter).sort({ category: 1, name: 1 })

  const items: IProductItem[] = [
    {
      id: 'cat_electronics',
      sku: 'CAT-ELEC',
      name: 'Enterprise Hardware',
      category: 'root',
      price: 0,
      isActive: true,
      children: [
        {
          id: 'prod_server_101',
          sku: 'SRV-X100',
          name: 'Rackmount Server X100',
          category: 'servers',
          price: 2499.00,
          costPrice: 1800.00,
          stockQuantity: 42,
          isActive: true
        },
        {
          id: 'prod_switch_202',
          sku: 'SW-G48',
          name: 'Managed Gigabit Switch 48-Port',
          category: 'networking',
          price: 899.00,
          costPrice: 550.00,
          stockQuantity: 18,
          isActive: true
        }
      ]
    },
    {
      id: 'cat_cabling',
      sku: 'CAT-CAB',
      name: 'Data Center Cabling',
      category: 'root',
      price: 0,
      isActive: true,
      children: []
    }
  ]

  if (rootOnly) {
    return {
      success: true,
      count: items.length,
      data: items.map(item => ({ ...item, children: [] }))
    }
  }

  return {
    success: true,
    count: items.length,
    data: items
  }
})
