import { ECacheStrategy } from '../types';
import type { IDataProviderOptions, IProviderEncryptionOptions } from '../types';
import { RequestProvider } from '../RequestProvider/RequestProvider';

export abstract class AAPIDataProvider {
	apiUrl: string = ""
	cacheStrategy: ECacheStrategy | null = null
	cacheLifetime: number = 60 * 1000
	requestProvider: RequestProvider = new RequestProvider()
	refreshOnMutation: boolean | undefined = undefined
	encryption?: IProviderEncryptionOptions

	constructor(options?: IDataProviderOptions) {
		if (options?.cacheStrategy) this.cacheStrategy = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime = options.cacheLifetime
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation = options.refreshOnMutation
		if (options?.encryption) {
			this.encryption = options.encryption
			this.requestProvider.setEncryption(options.encryption)
		}
	}
	abstract setAPIUrl(url: string): void
	abstract create(item: any): Promise<void>
	abstract update(item: any): Promise<void>
	abstract delete(items: any[]): Promise<void>
}
