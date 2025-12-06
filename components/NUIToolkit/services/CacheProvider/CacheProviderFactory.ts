import { ECacheStrategy } from '../RequestProvider/types'
import { ACacheProvider } from './ACacheProvider'
import { CApplicationCache } from './CApplicationCache'
import { CMemoryCache } from './CMemoryCache'
import { CLocalCache } from './CLocalCache'

export class CacheProviderFactory {
	static getProvider(strategy: ECacheStrategy): ACacheProvider | null {
		switch (strategy) {
			case ECacheStrategy.Application: return new CApplicationCache()
			case ECacheStrategy.Memory: return new CMemoryCache()
			case ECacheStrategy.LocalStorage: return new CLocalCache()
			default: return null
		}
	}
}
