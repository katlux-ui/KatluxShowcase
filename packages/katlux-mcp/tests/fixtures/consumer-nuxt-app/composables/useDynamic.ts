import { CAPIFlatServerDataProvider } from '@katlux/providers'

export function useDynamic(entity: string) {
  const provider = new CAPIFlatServerDataProvider({
    pageSize: 10
  })
  provider.setAPIUrl(`/api/${entity}`)
  return provider
}

