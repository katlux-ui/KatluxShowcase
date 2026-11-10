import { CAPIFlatServerDataProvider } from '@katlux/providers'
import type { IProductItem } from '../types/product'

/**
 * Products tree data provider for multi-level category navigation.
 */
export const productsTreeProvider = new CAPIFlatServerDataProvider<IProductItem>({
  pageSize: 50,
  idKey: 'id',
  cache: {
    ttl: 600,
    strategy: 'memory'
  }
})

productsTreeProvider.setAPIUrl('/api/products/tree')

export function useProductsTree() {
  const refreshTree = async () => {
    await productsTreeProvider.refresh()
  }

  return {
    provider: productsTreeProvider,
    refreshTree
  }
}
