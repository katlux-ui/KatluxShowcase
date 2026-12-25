import { z } from 'zod'
import type { IScaffoldProviderOptions, ProviderFeature, IMcpToolResult } from '@katlux/mcp-helper/types'

export const scaffoldProviderSchema = {
	provider: z
		.string()
		.min(1)
		.describe("Provider class name, e.g. 'CAPIFlatServerDataProvider', 'CFlatClientDataProvider', 'RequestProvider', 'CWebCryptoEncryptionProvider', 'CTreeClientDataProvider'"),
	entityName: z
		.string()
		.optional()
		.describe("Entity name for route/model conventions, e.g. 'Invoice', 'Customer', 'Product'"),
	features: z
		.array(z.enum(['caching', 'encryption', 'chunked', 'pagination', 'tag-invalidation', 'batch']))
		.optional()
		.describe('Enabled feature presets'),
	density: z
		.enum(['minimal', 'full'])
		.optional()
		.default('minimal')
		.describe("Scaffolding density mode: 'minimal' (default, compact compile-safe code omitting redundant defaults and empty stubs) or 'full' (complete starter boilerplate with interfaces and helpers)")
}

export function handleScaffoldProvider(args: IScaffoldProviderOptions): IMcpToolResult {
	const providerName = args.provider.trim()
	const entity = (args.entityName || 'Item').trim()
	const entityLower = entity.toLowerCase()
	const entityPlural = entity.endsWith('s') ? entity : `${entity}s`
	const entityPluralLower = entityPlural.toLowerCase()
	const rawFeaturesInput = args.features as unknown
	const normalizedFeatures = Array.isArray(rawFeaturesInput)
		? rawFeaturesInput
		: typeof rawFeaturesInput === 'string'
			? rawFeaturesInput.split(',').map(s => s.trim()).filter(Boolean)
			: []
	const features = new Set<ProviderFeature>(normalizedFeatures as ProviderFeature[])
	const density = args.density || 'minimal'

	let snippet: string

	switch (providerName) {
		case 'CAPIFlatServerDataProvider': {
			const imports = ['CAPIFlatServerDataProvider']
			if (features.has('caching')) {
				imports.push('ECacheStrategy')
			}
			if (features.has('encryption')) {
				imports.push('type IProviderEncryptionOptions')
			}

			if (density === 'minimal') {
				const optionsLines: string[] = [
					`  url: '/api/${entityPluralLower}'`
				]
				if (features.has('pagination')) {
					optionsLines.push(`  pageSize: 25`)
				}
				if (features.has('caching')) {
					optionsLines.push(`  cacheStrategy: ECacheStrategy.ServerSession`)
				}
				if (features.has('encryption')) {
					optionsLines.push(`  encryption: {\n    key: () => useRuntimeConfig().dataEncryptionKey\n  }`)
				}

				const optionsBlock = optionsLines.length > 0 ? `{\n${optionsLines.join(',\n')}\n}` : '{}'
				snippet = `import { ${imports.join(', ')} } from '@katlux/providers'

export const ${entityLower}DataProvider = new CAPIFlatServerDataProvider(${optionsBlock})`
				break
			}

			const optionsLines: string[] = [
				`  url: '/api/${entityPluralLower}',`,
				`  pageSize: ${features.has('pagination') ? 25 : 15},`
			]

			if (features.has('caching')) {
				optionsLines.push(`  cacheStrategy: ECacheStrategy.ServerSession,`)
				optionsLines.push(`  cacheLifetime: 300000, // 5 minutes`)
			}

			if (features.has('encryption')) {
				optionsLines.push(`  encryption: {`)
				optionsLines.push(`    key: () => useRuntimeConfig().dataEncryptionKey,`)
				optionsLines.push(`    kid: 'v1'`)
				optionsLines.push(`  }`)
			}

			snippet = `import { ${imports.join(', ')} } from '@katlux/providers'

export interface I${entity}Record {
  id: string | number
  name: string
  createdAt: string
  [key: string]: unknown
}

export const ${entityLower}DataProvider = new CAPIFlatServerDataProvider<I${entity}Record>({
${optionsLines.join('\n')}
})

export const ${entityLower}VisibleFields: (keyof I${entity}Record)[] = [
  'id',
  'name',
  'createdAt'
]

export const ${entityLower}ColumnHeaders: Partial<Record<keyof I${entity}Record, string>> = {
  id: 'ID',
  name: 'Name',
  createdAt: 'Created At'
}`
			break
		}

		case 'CFlatClientDataProvider': {
			const imports = ['CFlatClientDataProvider']
			if (features.has('caching')) {
				imports.push('ECacheStrategy')
			}
			if (features.has('encryption')) {
				imports.push('type IProviderEncryptionOptions')
			}

			if (density === 'minimal') {
				const optionsLines: string[] = []
				if (features.has('pagination')) {
					optionsLines.push(`  pageSize: 25`)
				}
				if (features.has('caching')) {
					optionsLines.push(`  cacheStrategy: ECacheStrategy.LocalStorage`)
				}
				if (features.has('encryption')) {
					optionsLines.push(`  encryption: {\n    key: async () => await fetchSessionKey()\n  }`)
				}

				const optionsBlock = optionsLines.length > 0 ? `{\n${optionsLines.join(',\n')}\n}` : '{}'
				let ingestChunk = ''
				if (features.has('chunked')) {
					ingestChunk = `\n\nexport async function load${entityPlural}Data(dataset: Record<string, unknown>[]): Promise<void> {\n  await ${entityLower}DataProvider.setDataChunked(dataset, { chunkSize: 250 })\n}`
				}

				snippet = `import { ${imports.join(', ')} } from '@katlux/providers'

export const ${entityLower}DataProvider = new CFlatClientDataProvider(${optionsBlock})${ingestChunk}`
				break
			}

			const optionsLines: string[] = [
				`  pageSize: ${features.has('pagination') ? 25 : 20}`
			]

			if (features.has('batch')) {
				optionsLines.push(`  batchSize: 50,`)
			}

			if (features.has('caching')) {
				optionsLines.push(`  cacheStrategy: ECacheStrategy.LocalStorage,`)
				optionsLines.push(`  cacheLifetime: 3600000 // 1 hour`)
			}

			if (features.has('encryption')) {
				optionsLines.push(`  encryption: {`)
				optionsLines.push(`    key: async () => await fetchSessionKey(),`)
				optionsLines.push(`    strict: true`)
				optionsLines.push(`  }`)
			}

			if (features.has('batch')) {
				optionsLines.push(`  onBatchLoaded: (event) => {\n    console.log('[Batch Loaded]', event.pageNumber, event.totalLoaded)\n  }`)
			}

			let ingestMethod = `await ${entityLower}DataProvider.setData(dataset)`
			if (features.has('chunked')) {
				ingestMethod = `// Non-blocking chunked ingestion for large datasets
await ${entityLower}DataProvider.setDataChunked(dataset, { chunkSize: 250 })`
			}

			snippet = `import { ${imports.join(', ')} } from '@katlux/providers'

export interface I${entity}Record {
  id: string | number
  name: string
  [key: string]: unknown
}

export const ${entityLower}DataProvider = new CFlatClientDataProvider<I${entity}Record>({
${optionsLines.join('\n')}
})

export const ${entityLower}VisibleFields: (keyof I${entity}Record)[] = [
  'id',
  'name'
]

export const ${entityLower}ColumnHeaders: Partial<Record<keyof I${entity}Record, string>> = {
  id: 'ID',
  name: 'Name'
}

export async function load${entityPlural}Data(dataset: I${entity}Record[]): Promise<void> {
  ${ingestMethod}
}`
			break
		}

		case 'RequestProvider': {
			if (density === 'minimal') {
				const invalidateSnippet = features.has('tag-invalidation')
					? `\nrequestProvider.invalidateByTag('${entityLower}-list')`
					: ''

				snippet = `import { RequestProvider } from '@katlux/providers'

export const requestProvider = new RequestProvider({
  baseURL: '/api'
})${invalidateSnippet}`
				break
			}

			const invalidateSnippet = features.has('tag-invalidation')
				? `\n// Invalidate queries sharing cache tags\nrequestProvider.invalidateByTag('${entityLower}-list')`
				: ''

			snippet = `import { RequestProvider } from '@katlux/providers'

export const requestProvider = new RequestProvider({
  baseURL: '/api'
})

export async function fetch${entityPlural}() {
  return await requestProvider.request({
    url: '/${entityPluralLower}',
    method: 'GET',
    cache: ${features.has('caching') ? 'true' : 'false'},
    cacheTTL: 60000${features.has('tag-invalidation') ? `,\n    cacheTags: ['${entityLower}-list']` : ''}
  })
}${invalidateSnippet}`
			break
		}

		case 'CWebCryptoEncryptionProvider': {
			if (density === 'minimal') {
				snippet = `import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

export const cipherProvider = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  key: () => useRuntimeConfig().dataEncryptionKey,
  kdfIterations: 600000
})`
				break
			}

			snippet = `import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

export const cipherProvider = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  key: () => useRuntimeConfig().dataEncryptionKey,
  kid: 'v1',
  kdf: 'pbkdf2',
  kdfIterations: 600000
})

export async function encryptSensitiveField(plaintext: string): Promise<Record<string, unknown>> {
  return (await cipherProvider.encrypt(plaintext, { baseAad: 'tenant:42' })) as unknown as Record<string, unknown>
}

export async function decryptSensitiveField(envelope: Record<string, unknown>): Promise<string> {
  return (await cipherProvider.decrypt(envelope, { baseAad: 'tenant:42' })) as string
}`
			break
		}

		case 'CTreeClientDataProvider': {
			if (density === 'minimal') {
				snippet = `import { CTreeClientDataProvider } from '@katlux/providers'

export const ${entityLower}TreeProvider = new CTreeClientDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId'
})`
				break
			}

			snippet = `import { CTreeClientDataProvider, type ITreeNode } from '@katlux/providers'

export interface I${entity}TreeNode extends ITreeNode {
  name: string
  [key: string]: unknown
}

export const ${entityLower}TreeProvider = new CTreeClientDataProvider<I${entity}TreeNode>({
  idKey: 'id',
  parentIdKey: 'parentId'
})

export async function load${entity}Hierarchy(nodes: I${entity}TreeNode[]): Promise<void> {
  await ${entityLower}TreeProvider.setData(nodes)
}`
			break
		}

		case 'CAPIFlatClientDataProvider': {
			const imports = ['CAPIFlatClientDataProvider']
			if (features.has('caching')) {
				imports.push('ECacheStrategy')
			}
			if (features.has('encryption')) {
				imports.push('type IProviderEncryptionOptions')
			}

			if (density === 'minimal') {
				const optionsLines: string[] = [
					`  apiUrl: '/api/${entityPluralLower}'`
				]
				if (features.has('pagination')) {
					optionsLines.push(`  pageSize: 25`)
				}
				if (features.has('batch')) {
					optionsLines.push(`  batchSize: 50`)
				}
				if (features.has('caching')) {
					optionsLines.push(`  cacheStrategy: ECacheStrategy.Memory`)
				}

				const optionsBlock = optionsLines.length > 0 ? `{\n${optionsLines.join(',\n')}\n}` : '{}'
				snippet = `import { ${imports.join(', ')} } from '@katlux/providers'

export const ${entityLower}DataProvider = new CAPIFlatClientDataProvider(${optionsBlock})`
				break
			}

			const optionsLines: string[] = [
				`  apiUrl: '/api/${entityPluralLower}',`,
				`  pageSize: ${features.has('pagination') ? 25 : 15},`
			]
			if (features.has('batch')) {
				optionsLines.push(`  batchSize: 50, // Fetches Batch 1 immediately, then streams remaining`)
				optionsLines.push(`  onBatchLoaded: (event) => {\n    console.log('[Batch]', event.pageNumber, event.totalLoaded, event.rowCount)\n  },`)
			}
			if (features.has('caching')) {
				optionsLines.push(`  cacheStrategy: ECacheStrategy.Memory,`)
				optionsLines.push(`  cacheLifetime: 300000, // 5 minutes`)
			}

			snippet = `import { ${imports.join(', ')} } from '@katlux/providers'

export interface I${entity}Record {
  id: string | number
  name: string
  createdAt: string
  [key: string]: unknown
}

export const ${entityLower}DataProvider = new CAPIFlatClientDataProvider<I${entity}Record>({
${optionsLines.join('\n')}
})

export const ${entityLower}VisibleFields: (keyof I${entity}Record)[] = [
  'id',
  'name',
  'createdAt'
]`
			break
		}

		case 'CAPITreeClientDataProvider': {
			if (density === 'minimal') {
				snippet = `import { CAPITreeClientDataProvider } from '@katlux/providers'

export const ${entityLower}TreeProvider = new CAPITreeClientDataProvider({
  apiUrl: '/api/${entityPluralLower}',
  idKey: 'id',
  parentIdKey: 'parentId'${features.has('batch') ? ',\n  batchSize: 50' : ''}
})`
				break
			}

			snippet = `import { CAPITreeClientDataProvider, type ITreeNode } from '@katlux/providers'

export interface I${entity}TreeNode extends ITreeNode {
  name: string
  [key: string]: unknown
}

export const ${entityLower}TreeProvider = new CAPITreeClientDataProvider<I${entity}TreeNode>({
  apiUrl: '/api/${entityPluralLower}',
  idKey: 'id',
  parentIdKey: 'parentId'${features.has('batch') ? ',\n  batchSize: 50' : ''}
})`
			break
		}

		default: {
			return {
				isError: true,
				content: [
					{
						type: 'text' as const,
						text: `Provider '${providerName}' not supported. Supported providers: CAPIFlatServerDataProvider, CFlatClientDataProvider, CAPIFlatClientDataProvider, CTreeClientDataProvider, CAPITreeClientDataProvider, RequestProvider, CWebCryptoEncryptionProvider.`
					}
				]
			}
		}
	}

	return {
		content: [
			{
				type: 'text' as const,
				text: snippet
			}
		]
	}
}
