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

    // Session Cache Test
    UIPanel
      template(#header)
        h2.text-xl.font-bold Session Strategy
      
      UIButton(type="info" @click="testSession") Fetch Session
      .mt-2 Result: {{ sessionResult }}
      
      template(#footer)
        .text-sm.text-gray-500 SessionId should persist across requests. Check server logs.
</template>

<script setup lang="ts">
import { RequestProvider } from '~/components/NUIToolkit/services/RequestProvider/RequestProvider'
import { ECacheStrategy } from '~/components/NUIToolkit/services/types'

const provider = new RequestProvider()
const memoryResult = ref('')
const appResult = ref('')
const lsResult = ref('')
const sessionResult = ref('')

// Use a public API for testing
const TEST_API = 'https://jsonplaceholder.typicode.com/posts/'

const testMemory = async () => {
    const res = await provider.request<{ title: string }[]>(TEST_API, {
        cacheStrategy: ECacheStrategy.Memory,
        lifetime: 10000, // 10s
        key: 'test-memory-key'
    })
    memoryResult.value = `${res[0].title} (${new Date().toLocaleTimeString()})`
}

const testApplication = async () => {
    const res = await provider.request<{ title: string }[]>(TEST_API, {
        cacheStrategy: ECacheStrategy.Application,
        lifetime: 10000, // 10s
        key: 'test-app-key'
    })
    appResult.value = `${res[0].title} (${new Date().toLocaleTimeString()})`
}

const testLocalStorage = async () => {
    const res = await provider.request<{ title: string }[]>(TEST_API, {
        cacheStrategy: ECacheStrategy.LocalStorage,
        lifetime: 60000, // 60s
        key: 'test-ls-key'
    })
    lsResult.value = `${res[0].title} (${new Date().toLocaleTimeString()})`
}

const testSession = async () => {
    const res = await provider.request<{ title: string }[]>(TEST_API, {
        cacheStrategy: ECacheStrategy.Session,
        lifetime: 60000, // 60s
        key: 'test-session-key',
        cacheKey: 'session-test'
    })
    sessionResult.value = `${res[0].title} (${new Date().toLocaleTimeString()})`
}

const clearLocalStorage = () => {
    localStorage.removeItem('test-ls-key')
    lsResult.value = 'Cleared'
}
</script>
