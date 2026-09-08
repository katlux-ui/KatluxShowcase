import { ECacheStrategy } from '../types';
import type { IDataProviderOptions } from '../types';
import { RequestProvider } from '../RequestProvider/RequestProvider';
import { CompatRef } from '../utils/compatRef';

export abstract class AAPIDataProvider {
	apiUrl: CompatRef<string> = new CompatRef<string>("")
	cacheStrategy: CompatRef<ECacheStrategy | null> = new CompatRef<ECacheStrategy | null>(null)
	cacheLifetime: CompatRef<number> = new CompatRef<number>(60 * 1000)
	requestProvider: RequestProvider = new RequestProvider()
	refreshOnMutation: CompatRef<boolean | undefined> = new CompatRef<boolean | undefined>(undefined)

	constructor(options?: IDataProviderOptions) {
		if (options?.cacheStrategy) this.cacheStrategy.value = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime.value = options.cacheLifetime
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation.value = options.refreshOnMutation
	}
	abstract setAPIUrl(url: string): void
	abstract create(item: any): Promise<void>
	abstract update(item: any): Promise<void>
	abstract delete(items: any[]): Promise<void>
}
