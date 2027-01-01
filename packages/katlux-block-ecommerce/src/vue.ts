import type { IKatluxVueBlock } from '@katlux/toolkit/types'
import KProductList from './runtime/components/KProductList/KProductList.global.vue'
import KProductListItem from './runtime/components/KProductListItem/KProductListItem.global.vue'

/**
 * Standalone Vue 3 descriptor for `@katlux/block-ecommerce`.
 * Pass to `createKatlux({ blocks: [ecommerce()] })`.
 */
export function ecommerce(): IKatluxVueBlock {
	return {
		name: 'block-ecommerce',
		components: {
			KProductList,
			KProductListItem
		}
	}
}

export default ecommerce
