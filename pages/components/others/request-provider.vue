<template lang="pug">
.p-4
  h1.text-2xl.font-bold.mb-4 RequestProvider Verification

  UIGrid
    // Memory Cache Test
    UIPanel
      template(#header)
        h2.text-xl.font-bold Memory Strategy
      
      UIButton(type="primary" @click="testMemory") Fetch Memory
      .mt-2 Result: {{ memoryResult }}
      
      template(#footer)
        .text-sm.text-gray-500 Check Network Tab. 2nd click should be instant/no-network.

    // Application Cache Test
    UIPanel
      template(#header)
        h2.text-xl.font-bold Application Strategy
      
      UIButton(type="success" @click="testApplication") Fetch Application
      .mt-2 Result: {{ appResult }}

    // LocalStorage Cache Test
    UIPanel
      template(#header)
        h2.text-xl.font-bold LocalStorage Strategy
      
      .flex.gap-2
        UIButton(type="warning" @click="testLocalStorage") Fetch LocalStorage
        UIButton(type="danger" @click="clearLocalStorage") Clear LS
      .mt-2 Result: {{ lsResult }}
      
      template(#footer)
        .text-sm.text-gray-500 Reload page -> Should load from LS (No Network).

    // Register & Execute Test (Multiple Instances)
    UIPanel
      template(#header)
        h2.text-xl.font-bold Register & Execute (Shared Queue)
      
      .flex.gap-2
        UIButton(type="primary" @click="testRegisterExecute") Register & Execute All
        UIButton(type="secondary" @click="clearResults") Clear Results
      .mt-2
        div Result 1: {{ registerResult1 }}
        div Result 2: {{ registerResult2 }}
        div Result 3: {{ registerResult3 }}
      
      template(#footer)
        .text-sm.text-gray-500 Registers requests from different instances, then executes all at once.
</template>

<script setup lang="ts">
	/* eslint-disable @typescript-eslint/no-unused-vars */
	// Functions are used in template via @click handlers
	import { RequestProvider } from '~/components/NUIToolkit/services/RequestProvider/RequestProvider'
	import { ECacheStrategy } from '~/components/NUIToolkit/services/types'

	const provider = new RequestProvider()
	const memoryResult = ref('')
	const appResult = ref('')
	const lsResult = ref('')

	// Multiple instances for register/execute test
	const provider1 = new RequestProvider()
	const provider2 = new RequestProvider()
	const provider3 = new RequestProvider()
	const registerResult1 = ref('')
	const registerResult2 = ref('')
	const registerResult3 = ref('')

	// Use a public API for testing
	const TEST_API = 'https://jsonplaceholder.typicode.com/posts/'

	const testMemory = async () => {
		const res = await provider.request<{ title: string }[]>(TEST_API, {
			cacheStrategy: ECacheStrategy.Memory,
			lifetime: 10000, // 10s
			key: 'test-memory-key',
		})
		memoryResult.value = `${
			res[0].title
		} (${new Date().toLocaleTimeString()})`
	}

	const testApplication = async () => {
		const res = await provider.request<{ title: string }[]>(TEST_API, {
			cacheStrategy: ECacheStrategy.Application,
			lifetime: 10000, // 10s
			key: 'test-app-key',
		})
		appResult.value = `${res[0].title} (${new Date().toLocaleTimeString()})`
	}

	const testLocalStorage = async () => {
		const res = await provider.request<{ title: string }[]>(TEST_API, {
			cacheStrategy: ECacheStrategy.LocalStorage,
			lifetime: 60000, // 60s
			key: 'test-ls-key',
		})
		lsResult.value = `${res[0].title} (${new Date().toLocaleTimeString()})`
	}

	const clearLocalStorage = () => {
		localStorage.removeItem('test-ls-key')
		lsResult.value = 'Cleared'
	}

	const testRegisterExecute = async () => {
		// Register requests one by one - each promise can be used elsewhere
		// Requests execute automatically as soon as they are registered
		const promise1 = RequestProvider.registerAndExecute(() =>
			provider1.registerRequest<{ title: string }>(TEST_API + '1', {
				cacheStrategy: ECacheStrategy.Memory,
				lifetime: 10000,
				key: 'register-test-1',
			})
		)

		const promise2 = RequestProvider.registerAndExecute(() =>
			provider2.registerRequest<{ title: string }>(TEST_API + '2', {
				cacheStrategy: ECacheStrategy.Memory,
				lifetime: 10000,
				key: 'register-test-2',
			})
		)

		const promise3 = RequestProvider.registerAndExecute(() =>
			provider3.registerRequest<{ title: string }>(TEST_API + '3', {
				cacheStrategy: ECacheStrategy.Memory,
				lifetime: 10000,
				key: 'register-test-3',
			})
		)

		registerResult1.value = `${await promise1} (${new Date().toLocaleTimeString()})`
		registerResult2.value = `${await promise2} (${new Date().toLocaleTimeString()})`
		registerResult3.value = `${await promise3} (${new Date().toLocaleTimeString()})`
	}

	const clearResults = () => {
		registerResult1.value = ''
		registerResult2.value = ''
		registerResult3.value = ''
	}
</script>
