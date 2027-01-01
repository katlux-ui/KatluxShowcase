import { readdirSync, readFileSync, writeFileSync, existsSync } from 'fs'
import { resolve, join, basename } from 'path'
import ts from 'typescript'

/**
 * Curated metadata overrides and usage examples for core Katlux composables and helper utilities.
 * Merged with AST-extracted signatures, parameters, return types, and JSDoc summaries.
 */
const CURATED_METADATA = {
	useDataProvider: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useDataProvider',
		autoImported: true,
		description: 'Reactive Vue 3 bridge connecting any ADataProvider instance to Vue refs (pageData, rowCount, loading, error, currentPage, pageSize, filter, sortList) with optional Pinia store bidirectional sync and automatic onScopeDispose cleanup.',
		example: `const provider = new CAPIFlatServerDataProvider({ url: '/api/users', pageSize: 20 })
const { pageData, loading, rowCount, currentPage, setFilter, refresh } = useDataProvider(provider)`
	},
	useVirtualDataset: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useVirtualDataset',
		autoImported: true,
		description: 'Unified virtualization bridge (used by KDatatable, KDataIterator, KTree) combining useDataProvider, DOM viewport windowing (useVirtualScroll), row delivery caching, multi-page/dataset selection with tree cascading, and encryption.decryptedCache-aligned memory eviction: when encryption is enabled with decryptedCache !== true (default), evicts previous-page and off-screen decrypted rows on pagination switches, virtual window shifts, and unmount while preserving selection tracking without caching unselected off-screen rows; when decryptedCache === true, bounds deliveredRowsCache to maxDecryptedCacheSize (default 5000) via LRU without dropping visible rows.',
		example: `const virtual = useVirtualDataset({
  provider: () => props.dataProvider,
  itemHeight: 44,
  viewportHeight: 500,
  scrollContainerRef: containerRef,
  idKey: 'id'
})`
	},
	useVirtualScroll: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useVirtualScroll',
		autoImported: true,
		description: 'Low-level viewport windowing composable computing visible slice indices, top/bottom spacer heights, and scroll-to-index navigation for fixed or dynamic row heights.',
		example: `const { visibleItems, startIndex, endIndex, topSpacerHeight, bottomSpacerHeight, onScroll } = useVirtualScroll({
  items: rowsRef,
  itemHeight: 40,
  viewportHeight: 480,
  scrollContainerRef
})`
	},
	useKatluxForm: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useKatluxForm',
		autoImported: true,
		description: 'Schema-based form state and validation composable supporting Standard Schema, Zod, or custom validators with zero-boilerplate v-bind="register(\'field\')" bindings for Katlux inputs.',
		example: `const { register, errors, isSubmitting, handleSubmit, reset } = useKatluxForm({
  initialValues: { email: '', role: 'viewer' },
  schema: userZodSchema
})
const onSubmit = handleSubmit(async (values) => { await saveUser(values) })`
	},
	useKatluxI18n: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useKatluxI18n',
		autoImported: true,
		description: 'Multi-tier internationalization composable providing t(key, params) with fallback through injected context i18n, Nuxt $t/$i18n, Vue globalProperties.$t/$i18n (vue-i18n), config.katluxToolkit.translations, 24 built-in locales, English defaults, and raw key.',
		example: `const { t } = useKatluxI18n()
const label = t('Welcome back, {name}!', { name: 'Alex' })`
	},
	useKatluxContext: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useKatluxContext',
		autoImported: true,
		description: 'Returns the request-scoped H3 event context ({ event }) during SSR or null in client environments, isolating per-request deduplication and cookie forwarding across concurrent SSR requests.',
		example: `const context = useKatluxContext()
const provider = new CAPIFlatServerDataProvider({ url: '/api/orders', context })`
	},
	createKatlux: {
		kind: 'helper',
		package: '@katlux/toolkit',
		importPath: '@katlux/toolkit/vue',
		autoImported: false,
		description: 'Standalone Vue 3 plugin initializing the Katlux runtime context (katluxToolkit & katluxProviders using the exact same shape as Nuxt app.config.ts), v-click-outside directive, presets, blocks, PresetResolver, vue-i18n auto-detection, and toast portal.',
		example: `import { createApp } from 'vue'
import { createKatlux } from '@katlux/toolkit/vue'
import modern from '@katlux/preset-modern/vue'
import App from './App.vue'

createApp(App)
  .use(createKatlux({
    presets: [modern()],
    katluxToolkit: { activePreset: 'modern', presetList: [{ name: 'Default', value: 'default' }, { name: 'Modern', value: 'modern' }] },
    katluxProviders: { locale: 'en-US' }
  }))
  .mount('#app')`
	},
	provideKatluxContext: {
		kind: 'helper',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useKatluxContext',
		autoImported: true,
		description: 'Provides a scoped Katlux runtime context (config, activePreset, presetList, setPreset, optional i18n and linkComponent) via Vue provide() for standalone Vue 3 CSR apps and isolated component tests.',
		example: `provideKatluxContext({ config: { katluxToolkit: { activePreset: 'modern', presetList: [{ name: 'Default', value: 'default' }, { name: 'Modern', value: 'modern' }] } } })`
	},
	useKatluxRuntimeContext: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useKatluxContext',
		autoImported: true,
		description: 'Resolves the cross-framework Katlux runtime context from Vue inject(KATLUX_CONTEXT_KEY), bridged/ambient Nuxt composables, or standalone Vue 3 CSR fallback state.',
		example: `const ctx = useKatluxRuntimeContext()
ctx.setPreset(['modern', 'dark'])`
	},
	useKatluxPreset: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useKatluxPreset',
		autoImported: true,
		description: 'Cross-framework preset composable returning { activePreset, presetList, setPreset }, syncing preset state, config, cookies, PresetResolver, and <html data-preset="..."> identically in Nuxt SSR/CSR and standalone Vue 3 CSR.',
		example: `const { activePreset, presetList, setPreset } = useKatluxPreset()
setPreset(['modern', 'dark'])`
	},
	useRequestProvider: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useRequestProvider',
		autoImported: true,
		description: 'Registers a RequestProvider instance with RequestProviderRegistry under string tags for automatic mutation-driven cache invalidation and unregisters automatically on component unmount.',
		example: `const invoiceApi = useRequestProvider(new RequestProvider(ECacheStrategy.Memory, 60000), ['invoices'])`
	},
	useUnregisterProvider: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useUnregisterProvider',
		autoImported: true,
		description: 'Explicitly unregisters a RequestProvider instance from RequestProviderRegistry (useful in <keep-alive> onDeactivated hooks).',
		example: `onDeactivated(() => useUnregisterProvider(invoiceApi))`
	},
	useRequestQueue: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useRequestQueue',
		autoImported: true,
		description: 'Vue 3 reactive interface for the offline PWA mutation RequestQueue exposing queue, deadLetterQueue, isFlushing, enqueue, flushAll, flushOne, retryOne, discard, and storage backend selection.',
		example: `const { queue, deadLetterQueue, isFlushing, enqueue, flushAll, retryOne } = useRequestQueue()
await enqueue({ url: '/api/orders', method: 'POST', body: orderPayload, tags: ['orders'] })`
	},
	useToast: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useToast',
		autoImported: true,
		description: 'Global imperative toast notification queue composable providing success, error, warning, info, primary, show, dismiss, and clear methods without extra boilerplate.',
		example: `const toast = useToast()
toast.success('Record saved!')
toast.show('Sync complete', { title: 'Offline Queue', position: 'bottom-right', duration: 4000 })`
	},
	useTemplate: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/useTemplate',
		autoImported: true,
		description: 'Reactive template resolution composable returning metadata, isCustomTemplate, templateName, and refreshTemplate for custom preset templates.',
		example: `const { metadata, isCustomTemplate, templateName, refreshTemplate } = useTemplate({
  componentName: 'KButton',
  fallbackToDefault: true
})`
	},
	usePresetComponent: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/composables/usePresetComponent',
		autoImported: true,
		description: 'Resolves the active preset Vue component implementation across the preset cascade with module-level async component caching and zero-overhead default fast-path.',
		example: `const ActiveButton = usePresetComponent('KButton', DefaultKButton)`
	},
	useFilterLogic: {
		kind: 'composable',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Framework-agnostic filter engine composable returning evaluateFilter, filterData, and filterTreeData for IDataFilter AST evaluation in browser or Nitro server routes.',
		example: `import { useFilterLogic } from '@katlux/providers'

const { evaluateFilter, filterData } = useFilterLogic({ locale: 'en', asciiFold: true })
const { results } = filterData(rows, activeFilter)`
	},
	useSortLogic: {
		kind: 'composable',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Framework-agnostic stable merge-sort engine composable returning sortData for IDataSort[] multi-column sorting with Intl.Collator locale support.',
		example: `import { useSortLogic } from '@katlux/providers'

const { sortData } = useSortLogic()
const sorted = sortData([{ field: 'name', direction: 'asc' }], rows, { locale: 'en-US' })`
	},
	useDebounce: {
		kind: 'composable',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Debounces a callback by delay milliseconds and exposes .cancel() to abort pending invocations.',
		example: `import { useDebounce } from '@katlux/providers'

const debouncedSearch = useDebounce((q: string) => provider.setFilter(buildFilter(q)), 300)`
	},
	useChartData: {
		kind: 'composable',
		package: '@katlux/block-charts',
		importPath: '@katlux/block-charts/runtime/composables/useChartData',
		autoImported: false,
		description: 'Bridges ADataProvider or raw array datasets into reactive chart items, loading, error, and reload states, coordinating reactive fetchAll() for server providers with AbortController cancellation.',
		example: `const { items, loading, error, reload } = useChartData(computed(() => props.dataProvider), { fetchAll: () => props.fetchAll, onError: (err) => emit('error', err) })`
	},
	sanitizeHtml: {
		kind: 'helper',
		package: '@katlux/toolkit',
		importPath: '#toolkit/utils/sanitize',
		autoImported: false,
		description: 'Zero-DOM, SSR-safe HTML and SVG sanitizer using a strict tag/attribute/URI allowlist tokenizer that strips scripts, event handlers, and dangerous schemes identically in browser, Node SSR, and edge workers.',
		example: `import { sanitizeHtml } from '#toolkit/utils/sanitize'

const safeMarkup = sanitizeHtml(untrustedHtml)`
	},
	PresetResolver: {
		kind: 'helper',
		package: '@katlux/toolkit',
		importPath: '#toolkit/utils/PresetResolver',
		autoImported: false,
		description: 'Manages active preset stack resolution, custom preset discovery, fallback ordering, and resolution caching for Katlux components.',
		example: `import { usePresetResolver } from '#toolkit/utils/PresetResolver'

const resolver = usePresetResolver()
resolver.setActivePreset(['modern', 'dark'])`
	},
	usePresetResolver: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/utils/PresetResolver',
		autoImported: false,
		description: 'Returns the shared PresetResolver instance from the Nuxt app bridge when available, or a standalone CSR singleton in router-less/non-Nuxt Vue 3 apps.',
		example: `import { usePresetResolver } from '#toolkit/utils/PresetResolver'

const resolver = usePresetResolver()
const active = resolver.getActivePreset()`
	},
	resolveLinkComponent: {
		kind: 'helper',
		package: '@katlux/toolkit',
		importPath: '#toolkit/utils/link',
		autoImported: false,
		description: 'Resolves the link component for internal routes vs external URLs: returns native "a" for external URLs, external: true, or router-less Vue 3 apps; respects an explicit override; otherwise prefers registered NuxtLink, then RouterLink.',
		example: `import { resolveLinkComponent } from '#toolkit/utils/link'

const tag = resolveLinkComponent({ href: '/dashboard' })`
	},
	isExternalUrl: {
		kind: 'helper',
		package: '@katlux/toolkit',
		importPath: '#toolkit/utils/link',
		autoImported: false,
		description: 'Returns true when a URL string points to an external origin or non-route protocol (http:, https:, protocol-relative //, mailto:, tel:, sms:, data:, blob:, javascript:).',
		example: `import { isExternalUrl } from '#toolkit/utils/link'

isExternalUrl('https://katlux.dev') // true`
	},
	TemplateResolver: {
		kind: 'helper',
		package: '@katlux/toolkit',
		importPath: '#toolkit/utils/TemplateResolver',
		autoImported: false,
		description: 'Compatibility wrapper around PresetResolver for resolving component templates and active template stacks.',
		example: `import { useTemplateResolver } from '#toolkit/utils/TemplateResolver'

const templateResolver = useTemplateResolver()
const meta = templateResolver.resolveTemplate('KButton')`
	},
	useTemplateResolver: {
		kind: 'composable',
		package: '@katlux/toolkit',
		importPath: '#toolkit/utils/TemplateResolver',
		autoImported: false,
		description: 'Returns the TemplateResolver helper instance backed by usePresetResolver().',
		example: `import { useTemplateResolver } from '#toolkit/utils/TemplateResolver'

const resolver = useTemplateResolver()`
	},
	evaluateFilter: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Evaluates an IDataFilter AST (and/or/not/leaf operators) against a single data row with optional locale/ASCII-fold normalization.',
		example: `import { evaluateFilter } from '@katlux/providers'

const matches = evaluateFilter(filterAst, row, { asciiFold: true })`
	},
	filterData: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Filters a flat or hierarchical array using an IDataFilter AST and optional tree ancestor/descendant expansion.',
		example: `import { filterData } from '@katlux/providers'

const { results } = filterData(rows, filterAst)`
	},
	sortData: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Stably sorts rows according to IDataSort[] descriptors with locale-aware string collation and null/date/numeric handling.',
		example: `import { sortData } from '@katlux/providers'

const sorted = sortData([{ field: 'createdAt', direction: 'desc' }], rows)`
	},
	normalizeFilterValue: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Canonical string normalizer (NFKC, trim, case-folding, optional locale or ASCII folding) shared across filterLogic, CSearchIndex, CKeyManager, and rewriteEncryptedFilters.',
		example: `import { normalizeFilterValue } from '@katlux/providers'

const normalized = normalizeFilterValue('İstanbul', { asciiFold: true }) // 'istanbul'`
	},
	foldAscii: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Folds extended Latin, accented diacritics, Turkish/German/Nordic/Polish ligatures, and Greek final sigma into deterministic lowercase ASCII equivalents.',
		example: `import { foldAscii } from '@katlux/providers'

const folded = foldAscii('Straße Łódź') // 'strasse lodz'`
	},
	isEncrypted: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Checks whether an unknown payload or value is a Katlux encrypted envelope (__encrypted: true).',
		example: `import { isEncrypted } from '@katlux/providers'

if (isEncrypted(record.ssn)) {
  record.ssn = await cipher.decrypt(record.ssn)
}`
	},
	createEncryptionProvider: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Convenience factory function delegating to EncryptionProviderFactory.create(options) for AES-GCM, AES-CBC, RSA-OAEP, ECDH, or NodeSync ciphers. Supply a raw 32-byte binary DEK (Uint8Array/Buffer) or unwrapped CryptoKey ADEK for row/record encryption.',
		example: `import { createEncryptionProvider, EEncryptionAlgorithm } from '@katlux/providers'

const cipher = createEncryptionProvider({ algorithm: EEncryptionAlgorithm.AES_GCM, key: Buffer.from(process.env.DATA_KEY_BASE64!, 'base64'), kid: 'v1' })`
	},
	rewriteEncryptedFilters: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Pure AST transformer that rewrites plaintext IDataFilter nodes into HMAC blind-index (*_bidx), trigram (*_trigrams), and shadow range-bucket (*_bucket) queries across key rotation eras.',
		example: `import { rewriteEncryptedFilters } from '@katlux/providers'

const rewritten = await rewriteEncryptedFilters(filters, {
  blindIndexFields: { email: { column: 'email_bidx', keyring } }
})`
	},
	reencryptDataset: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Streams or batches encrypted records from an old cipher/key version to a new cipher/key version with optional blind-index/trigram re-indexing.',
		example: `import { reencryptDataset } from '@katlux/providers'

const migrated = await reencryptDataset(rows, { fromCipher: oldCipher, toCipher: newCipher, fields: ['email', 'ssn'] })`
	},
	createEncryptionStream: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Creates a Web Streams TransformStream implementing KTLXSTRM v3 chunked AES-256-GCM AEAD encryption with constant memory ceiling.',
		example: `import { createEncryptionStream } from '@katlux/providers'

const encrypted = file.stream().pipeThrough(createEncryptionStream({ key: wrappingKey, kid: 'v1' }))`
	},
	createDecryptionStream: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Creates a Web Streams TransformStream decrypting and authenticating KTLXSTRM v1–v3 encrypted streams with truncation and reorder detection.',
		example: `import { createDecryptionStream } from '@katlux/providers'

const decrypted = encryptedStream.pipeThrough(createDecryptionStream({ key: wrappingKey }))`
	},
	encryptBlob: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Encrypts a browser Blob/File via CWebCryptoStreamCipher into an authenticated KTLXSTRM v3 Blob.',
		example: `import { encryptBlob } from '@katlux/providers'

const encryptedBlob = await encryptBlob(fileBlob, { key: wrappingKey, kid: 'v1' })`
	},
	decryptBlob: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Decrypts a KTLXSTRM encrypted Blob back into a Blob with optional MIME type.',
		example: `import { decryptBlob } from '@katlux/providers'

const decryptedBlob = await decryptBlob(encryptedBlob, { key: wrappingKey }, 'application/pdf')`
	},
	setGlobalDataProviderConfig: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Sets global defaults (such as locale) for all ADataProvider instances when instance-level options omit them.',
		example: `import { setGlobalDataProviderConfig } from '@katlux/providers'

setGlobalDataProviderConfig({ locale: 'en-US' })`
	},
	getGlobalDataProviderConfig: {
		kind: 'helper',
		package: '@katlux/providers',
		importPath: '@katlux/providers',
		autoImported: false,
		description: 'Returns the currently active global DataProvider configuration object.',
		example: `import { getGlobalDataProviderConfig } from '@katlux/providers'

const cfg = getGlobalDataProviderConfig()`
	}
}

function hasExportModifier(node) {
	if (!ts.canHaveModifiers(node)) return false
	const mods = ts.getModifiers(node)
	return Boolean(mods?.some(m => m.kind === ts.SyntaxKind.ExportKeyword))
}

function extractJsDocSummary(node, sourceText) {
	const ranges = ts.getLeadingCommentRanges(sourceText, node.pos)
	if (!ranges || ranges.length === 0) return ''
	for (let i = ranges.length - 1; i >= 0; i--) {
		const raw = sourceText.slice(ranges[i].pos, ranges[i].end)
		if (!raw.startsWith('/**')) continue
		const cleaned = raw
			.replace(/^\/\*\*/, '')
			.replace(/\*\/$/, '')
			.split(/\r?\n/)
			.map(line => line.replace(/^\s*\*\s?/, '').trim())
			.filter(line => !line.startsWith('@'))
		const lines = []
		for (const line of cleaned) {
			if (!line) {
				if (lines.length > 0) break
				continue
			}
			lines.push(line)
		}
		if (lines.length > 0) {
			return lines.join(' ').replace(/\s+/g, ' ').trim()
		}
	}
	return ''
}

function formatParams(params, sourceFile) {
	return params.map(p => ({
		name: p.name.getText(sourceFile),
		type: p.type ? p.type.getText(sourceFile).replace(/\s+/g, ' ') : 'unknown'
	}))
}

function formatSignature(params, returnType, sourceFile) {
	const paramStr = params
		.map(p => {
			const name = p.name.getText(sourceFile)
			const opt = p.questionToken ? '?' : ''
			const typeStr = p.type ? `: ${p.type.getText(sourceFile).replace(/\s+/g, ' ')}` : ''
			return `${name}${opt}${typeStr}`
		})
		.join(', ')
	const retStr = returnType ? returnType.getText(sourceFile).replace(/\s+/g, ' ') : 'unknown'
	return `(${paramStr}) => ${retStr}`
}

function scanSourceFile(filePath, meta, entries) {
	if (!existsSync(filePath)) return
	const content = readFileSync(filePath, 'utf-8').replace(/\r\n?/g, '\n')
	const sf = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true)

	const registerEntry = (name, extracted) => {
		if (!name || name.startsWith('_')) return
		if (meta.onlyNames && !meta.onlyNames.has(name)) return
		const curated = CURATED_METADATA[name] || {}
		const isComposable = /^use[A-Z]/.test(name)
		const kind = curated.kind || (isComposable ? 'composable' : 'helper')
		const pkg = curated.package || meta.package
		const importPath = curated.importPath || meta.importPath
		const autoImported = curated.autoImported ?? meta.autoImported
		const description = curated.description || extracted.description || `${name} ${kind} from ${pkg}.`
		const signature = extracted.signature
		const parameters = extracted.parameters
		const returns = extracted.returns
		const example =
			curated.example ||
			(autoImported
				? `const result = ${name}()`
				: `import { ${name} } from '${importPath}'`)

		const nextEntry = {
			name,
			kind,
			package: pkg,
			importPath,
			autoImported,
			signature,
			description,
			parameters,
			...(returns ? { returns } : {}),
			example
		}

		// Prefer @katlux/toolkit entry if duplicate name exists across packages
		if (!entries[name] || pkg === '@katlux/toolkit') {
			entries[name] = nextEntry
		}
	}

	ts.forEachChild(sf, (node) => {
		if (!hasExportModifier(node)) return

		if (ts.isFunctionDeclaration(node) && node.name) {
			const name = node.name.text
			registerEntry(name, {
				description: extractJsDocSummary(node, content),
				parameters: formatParams(node.parameters, sf),
				returns: node.type ? node.type.getText(sf).replace(/\s+/g, ' ') : undefined,
				signature: formatSignature(node.parameters, node.type, sf)
			})
			return
		}

		if (ts.isClassDeclaration(node) && node.name && meta.includeClasses) {
			const name = node.name.text
			const methods = []
			for (const member of node.members) {
				if (ts.isMethodDeclaration(member) && member.name) {
					const isPrivate = ts.getModifiers(member)?.some(
						m => m.kind === ts.SyntaxKind.PrivateKeyword || m.kind === ts.SyntaxKind.ProtectedKeyword
					)
					if (!isPrivate) {
						methods.push(`${member.name.getText(sf)}${formatSignature(member.parameters, member.type, sf)}`)
					}
				}
			}
			registerEntry(name, {
				description: extractJsDocSummary(node, content),
				parameters: [],
				returns: name,
				signature: methods.length > 0 ? `class ${name} { ${methods.join('; ')} }` : `class ${name}`
			})
			return
		}

		if (ts.isVariableStatement(node)) {
			const doc = extractJsDocSummary(node, content)
			for (const decl of node.declarationList.declarations) {
				if (!ts.isIdentifier(decl.name) || !decl.initializer) continue
				if (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer)) {
					const fn = decl.initializer
					registerEntry(decl.name.text, {
						description: doc,
						parameters: formatParams(fn.parameters, sf),
						returns: fn.type ? fn.type.getText(sf).replace(/\s+/g, ' ') : undefined,
						signature: formatSignature(fn.parameters, fn.type, sf)
					})
				}
			}
		}
	})
}

function scanDirectoryTopLevel(dirPath, metaFactory, entries) {
	if (!existsSync(dirPath)) return
	const dirEntries = readdirSync(dirPath, { withFileTypes: true })
	for (const entry of dirEntries) {
		if (!entry.isFile() || !entry.name.endsWith('.ts') || entry.name.endsWith('.d.ts')) continue
		const base = basename(entry.name, '.ts')
		scanSourceFile(join(dirPath, entry.name), metaFactory(base), entries)
	}
}

/**
 * Generate `composables.manifest.json` from @katlux/toolkit, @katlux/providers,
 * and @katlux/block-charts composable and utility source files.
 */
export function buildComposablesManifest(rootDir, dataDir) {
	const entries = {}

	// 1. @katlux/toolkit auto-imported composables
	scanDirectoryTopLevel(
		resolve(rootDir, 'packages/katlux-toolkit/src/runtime/composables'),
		(base) => ({
			package: '@katlux/toolkit',
			importPath: `#toolkit/composables/${base}`,
			autoImported: true
		}),
		entries
	)

	// 1b. @katlux/toolkit standalone Vue 3 plugin entry
	scanSourceFile(
		resolve(rootDir, 'packages/katlux-toolkit/src/vue.ts'),
		{
			package: '@katlux/toolkit',
			importPath: '@katlux/toolkit/vue',
			autoImported: false,
			onlyNames: new Set(['createKatlux'])
		},
		entries
	)

	// 2. @katlux/toolkit runtime helper utilities
	scanDirectoryTopLevel(
		resolve(rootDir, 'packages/katlux-toolkit/src/runtime/utils'),
		(base) => ({
			package: '@katlux/toolkit',
			importPath: `#toolkit/utils/${base}`,
			autoImported: false,
			includeClasses: base === 'PresetResolver' || base === 'TemplateResolver'
		}),
		entries
	)

	// 3. @katlux/providers composables & exported utilities
	const providerFiles = [
		{ path: 'packages/katlux-providers/services/utils/filterLogic.ts', onlyNames: new Set(['useFilterLogic', 'evaluateFilter', 'filterData', 'filterTreeData']) },
		{ path: 'packages/katlux-providers/services/utils/sortLogic.ts', onlyNames: new Set(['useSortLogic', 'sortData']) },
		{ path: 'packages/katlux-providers/services/utils/debounce.ts', onlyNames: new Set(['useDebounce']) },
		{ path: 'packages/katlux-providers/services/utils/normalization.ts', onlyNames: new Set(['foldAscii', 'normalizeFilterValue']) },
		{ path: 'packages/katlux-providers/services/utils/numericParsing.ts', onlyNames: new Set(['parseNumericValue']) },
		{ path: 'packages/katlux-providers/services/DataProvider/ADataProvider.ts', onlyNames: new Set(['setGlobalDataProviderConfig', 'getGlobalDataProviderConfig']) },
		{ path: 'packages/katlux-providers/services/EncryptionProvider/index.ts', onlyNames: new Set(['isEncrypted']) },
		{ path: 'packages/katlux-providers/services/EncryptionProvider/encryptionFactory.ts', onlyNames: new Set(['createEncryptionProvider']) },
		{ path: 'packages/katlux-providers/services/EncryptionProvider/rewriteEncryptedFilters.ts', onlyNames: new Set(['rewriteEncryptedFilters']) },
		{ path: 'packages/katlux-providers/services/EncryptionProvider/reencryptDataset.ts', onlyNames: new Set(['reencryptDataset']) },
		{ path: 'packages/katlux-providers/services/EncryptionProvider/CWebCryptoStreamCipher.ts', onlyNames: new Set(['createEncryptionStream', 'createDecryptionStream', 'encryptBlob', 'decryptBlob']) },
		{ path: 'packages/katlux-providers/services/hydration/index.ts', onlyNames: new Set(['getSSRData', 'fetchWithSSR', 'clearSSRData', 'getSSRPayload', 'getHydrationAdapter', 'setHydrationAdapter']) }
	]
	for (const spec of providerFiles) {
		scanSourceFile(
			resolve(rootDir, spec.path),
			{
				package: '@katlux/providers',
				importPath: '@katlux/providers',
				autoImported: false,
				onlyNames: spec.onlyNames
			},
			entries
		)
	}

	// 4. @katlux/block-charts composables
	scanDirectoryTopLevel(
		resolve(rootDir, 'packages/katlux-block-charts/src/runtime/composables'),
		(base) => ({
			package: '@katlux/block-charts',
			importPath: `@katlux/block-charts/runtime/composables/${base}`,
			autoImported: false,
			onlyNames: base.startsWith('use') ? undefined : new Set()
		}),
		entries
	)

	// Sort keys deterministically
	const sorted = {}
	for (const key of Object.keys(entries).sort((a, b) => a.localeCompare(b))) {
		sorted[key] = entries[key]
	}

	writeFileSync(
		join(dataDir, 'composables.manifest.json'),
		JSON.stringify(sorted, null, 2),
		'utf-8'
	)

	const count = Object.keys(sorted).length
	const composablesCount = Object.values(sorted).filter(e => e.kind === 'composable').length
	const helpersCount = count - composablesCount
	console.log(`  ✔ composables.manifest.json: ${count} entries (${composablesCount} composables, ${helpersCount} helpers)`)
}
