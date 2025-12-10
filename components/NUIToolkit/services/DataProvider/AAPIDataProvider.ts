import { ref, type Ref } from 'vue'
import { ECacheStrategy } from '../RequestProvider/types';
import type { IDataProviderOptions } from './types';
import { RequestProvider } from '../RequestProvider/RequestProvider';

export abstract class AAPIDataProvider {

	apiUrl: Ref<string> = ref("")
	cacheStrategy: Ref<ECacheStrategy | null> = ref(null)
	cacheLifetime: Ref<number> = ref(60 * 1000)
	requestProvider: RequestProvider = new RequestProvider()

	constructor(options?: IDataProviderOptions) {
		if (options?.cacheStrategy) this.cacheStrategy.value = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime.value = options.cacheLifetime
	}
	abstract setAPIUrl(url: string): void
}

