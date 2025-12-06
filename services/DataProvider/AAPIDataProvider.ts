import { ref, type Ref } from 'vue'

export abstract class AAPIDataProvider {

	apiUrl: Ref<string> = ref("")
	abstract setAPIUrl(url: string): void
}

