/**
 * Product domain types and hierarchical tree data contracts.
 */

export interface IProductItem {
  id: string
  sku: string
  name: string
  category: string
  price: number
  costPrice?: number
  stockQuantity?: number
  description?: string
  parentId?: string
  children?: IProductItem[]
  attributes?: Record<string, string | number | boolean>
  isActive?: boolean
  createdAt?: string
  updatedAt?: string
}

export interface IProductCategoryTreeDTO {
  categoryId: string
  categoryName: string
  slug: string
  parentCategoryId?: string | null
  displayOrder: number
  productCount: number
  children?: IProductCategoryTreeDTO[]
}

export interface IProductInventoryAllocation {
  warehouseId: string
  warehouseName: string
  allocatedQty: number
  availableQty: number
  reservedQty: number
}
