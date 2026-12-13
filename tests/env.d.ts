declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, any>
  export default component
}

declare global {
  const CMemoryCache: typeof import('@katlux/providers').CMemoryCache
  const CLocalStorageCache: typeof import('@katlux/providers').CLocalStorageCache
  const CIndexedDBCache: typeof import('@katlux/providers').CIndexedDBCache
  const CCookieCache: typeof import('@katlux/providers').CCookieCache
  const CServerSessionCache: typeof import('@katlux/providers').CServerSessionCache
  const CApplicationCache: typeof import('@katlux/providers').CApplicationCache
  function defineEventHandler<T = any>(handler: (event: any) => T): (event: any) => T
  function getQuery(event: any): Record<string, any>
  function setResponseHeader(event: any, name: string, value: string): void
}

export {}
