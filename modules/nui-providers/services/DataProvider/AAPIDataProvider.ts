import { ref, type Ref } from 'vue'
import { ECacheStrategy } from '../types';
import type { IDataProviderOptions } from '../types';
import { RequestProvider } from '../RequestProvider/RequestProvider';

export abstract class AAPIDataProvider {

	apiUrl: Ref<string> = ref("")
	cacheStrategy: Ref<ECacheStrategy | null> = ref(null)
	cacheLifetime: Ref<number> = ref(60 * 1000)
	requestProvider: RequestProvider = new RequestProvider()
	refreshOnMutation: Ref<boolean | undefined> = ref(undefined)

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

