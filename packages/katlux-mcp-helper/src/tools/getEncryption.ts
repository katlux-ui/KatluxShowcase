import { z } from 'zod'
import type { IGetEncryptionOptions, IMcpToolResult } from '@katlux/mcp-helper/types'
import encryptionData from '../data/encryption.manifest.json' with { type: 'json' }
import { getEncryptionMigrationPayload } from './getMigration.js'

export const getEncryptionSchema = {
	topic: z
		.string()
		.optional()
		.describe(
			"Topic or cipher to inspect. Options: 'overview', 'CWebCryptoEncryptionProvider' (symmetric AES-GCM), 'CECDHEncryptionProvider' (ECDH forward-secure hybrid), 'CRSAEncryptionProvider' (RSA hybrid), 'CNodeCryptoEncryptionProvider' (Node sync), 'CWebCryptoAESCBCProvider' (legacy CBC), 'CKeyManager' (key wrapping/PEM), 'dataprovider' (table field-level encryption), 'searchIndex' (blind search index), 'persistenceSearch' (Backend persistence B-Tree, inverted trigram indexing, shadow bucketing & negated-search performance cost model for server-side datatables), 'controlledLeakage' (threat model, security warnings & opt-in SSE feature toggles), 'requestProvider' (in-flight HTTP encryption), 'threatModel' (GDPR & trust boundaries), 'securityGuarantees' (AAD & tamper resistance), 'keyManagement' (PBKDF2/HKDF & rotation), 'wireFormatInterop' (cross-language JSON framing, canonical-field-v1 AAD, DB auto-increment pitfall, resolveSalt rules & lp1 blind-index interop), or 'edgeRuntimes' (Cloudflare Workers / V8 isolates, zero-knowledge E2EE vs server-managed secrets, handler-scoped WebCrypto & workerd limits)"
		),
	section: z
		.enum(['all', 'reference', 'examples', 'instructions'])
		.optional()
		.describe("Filter response to 'reference' (APIs & options), 'examples' (code snippets & recipes), or 'instructions' (threat model, AAD, guidelines) to minimize token consumption"),
	query: z
		.string()
		.optional()
		.describe("Fuzzy or keyword search query (e.g. 'AAD', 'wrappedKey', 'blind index', 'P-256', 'PBKDF2')")
}

const TOPIC_ALIASES: Record<string, string> = {
	aes: 'CWebCryptoEncryptionProvider',
	'aes-gcm': 'CWebCryptoEncryptionProvider',
	symmetric: 'CWebCryptoEncryptionProvider',
	gcm: 'CWebCryptoEncryptionProvider',
	cwebcrypto: 'CWebCryptoEncryptionProvider',
	cwebcryptoencryptionprovider: 'CWebCryptoEncryptionProvider',

	ecdh: 'CECDHEncryptionProvider',
	'hybrid-ecdh': 'CECDHEncryptionProvider',
	cecdh: 'CECDHEncryptionProvider',
	cecdhencryptionprovider: 'CECDHEncryptionProvider',
	curve: 'CECDHEncryptionProvider',
	'p-256': 'CECDHEncryptionProvider',

	rsa: 'CRSAEncryptionProvider',
	'hybrid-rsa': 'CRSAEncryptionProvider',
	crsa: 'CRSAEncryptionProvider',
	crsaencryptionprovider: 'CRSAEncryptionProvider',
	'rsa-oaep': 'CRSAEncryptionProvider',

	node: 'CNodeCryptoEncryptionProvider',
	'node-sync': 'CNodeCryptoEncryptionProvider',
	cnode: 'CNodeCryptoEncryptionProvider',
	cnodecrypto: 'CNodeCryptoEncryptionProvider',
	cnodecryptoencryptionprovider: 'CNodeCryptoEncryptionProvider',
	sync: 'CNodeCryptoEncryptionProvider',

	cbc: 'CWebCryptoAESCBCProvider',
	'aes-cbc': 'CWebCryptoAESCBCProvider',
	cwebcryptoaescbcprovider: 'CWebCryptoAESCBCProvider',
	legacy: 'CWebCryptoAESCBCProvider',

	keymanager: 'CKeyManager',
	ckeymanager: 'CKeyManager',
	keys: 'CKeyManager',
	pem: 'CKeyManager',
	wrapping: 'CKeyManager',

	base: 'AEncryptionProvider',
	aencryptionprovider: 'AEncryptionProvider',
	envelope: 'overview',

	dataprovider: 'dataprovider',
	cflat: 'dataprovider',
	table: 'dataprovider',
	field: 'dataprovider',

	search: 'searchIndex',
	searchindex: 'searchIndex',
	blind: 'searchIndex',
	'blind-index': 'searchIndex',
	trigram: 'searchIndex',
	bidx: 'searchIndex',

	persistence: 'persistenceSearch',
	persistencesearch: 'persistenceSearch',
	datatable: 'persistenceSearch',
	datatablesserver: 'persistenceSearch',
	storage: 'persistenceSearch',
	database: 'persistenceSearch',
	databasesearch: 'persistenceSearch',
	sql: 'persistenceSearch',
	gin: 'persistenceSearch',

	request: 'requestProvider',
	requestprovider: 'requestProvider',
	http: 'requestProvider',
	inflight: 'requestProvider',

	threat: 'threatModel',
	threatmodel: 'threatModel',
	gdpr: 'threatModel',
	e2ee: 'threatModel',

	controlledleakage: 'controlledLeakage',
	controlledleak: 'controlledLeakage',
	leakage: 'controlledLeakage',
	leak: 'controlledLeakage',
	warnings: 'controlledLeakage',
	securitywarnings: 'controlledLeakage',
	threats: 'controlledLeakage',
	rangebucketing: 'persistenceSearch',
	rangebuckets: 'persistenceSearch',
	shadowbucketing: 'persistenceSearch',
	queryrewriter: 'persistenceSearch',
	rewriteencryptedfilters: 'persistenceSearch',
	negation: 'persistenceSearch',
	negatedsearch: 'persistenceSearch',
	'negated-search': 'persistenceSearch',
	candidateverification: 'persistenceSearch',
	refill: 'persistenceSearch',

	security: 'securityGuarantees',
	securityguarantees: 'securityGuarantees',
	aad: 'securityGuarantees',
	tamper: 'securityGuarantees',

	keymanagement: 'keyManagement',
	rotation: 'keyManagement',
	keyring: 'keyManagement',
	lifecycle: 'keyManagement',
	kdf: 'keyManagement',

	strict: 'securityGuarantees',
	whitelisting: 'securityGuarantees',
	signing: 'CKeyManager',
	grants: 'CKeyManager',
	jcs: 'CKeyManager',
	canonical: 'CKeyManager',
	rewrap: 'CKeyManager',
	derivation: 'keyManagement',

	pinning: 'CKeyManager',
	keypinning: 'CKeyManager',
	keypin: 'CKeyManager',
	tofu: 'CKeyManager',
	ckeypinningstore: 'CKeyManager',
	cmemorykeypinningstore: 'CKeyManager',
	clocalstoragekeypinningstore: 'CKeyManager',
	cindexeddbkeypinningstore: 'CKeyManager',

	migration: 'migration',
	migrations: 'migration',
	migrate: 'migration',
	reencrypt: 'migration',
	reencryptdataset: 'migration',
	reencryptbatch: 'migration',
	batchmigration: 'migration',
	keyrotation: 'migration',
	'key-rotation': 'migration',

	wireformat: 'wireFormatInterop',
	'wire-format': 'wireFormatInterop',
	wireformatinterop: 'wireFormatInterop',
	interop: 'wireFormatInterop',
	interoperability: 'wireFormatInterop',
	crosslanguage: 'wireFormatInterop',
	'cross-language': 'wireFormatInterop',
	resolvesalt: 'wireFormatInterop',
	salt: 'wireFormatInterop',
	lp1: 'wireFormatInterop',

	edge: 'edgeRuntimes',
	edgeruntimes: 'edgeRuntimes',
	'edge-runtimes': 'edgeRuntimes',
	cloudflare: 'edgeRuntimes',
	workers: 'edgeRuntimes',
	workerd: 'edgeRuntimes',
	serverless: 'edgeRuntimes',
	isolates: 'edgeRuntimes'
}

interface IEncryptionProviderManifest {
	name: string
	category: string
	algorithm: string
	description: string
	features?: string[]
	options?: Record<string, unknown>
	perCallOptions?: Record<string, unknown>
	methods?: Record<string, unknown>
	recipe?: string
}

interface IEncryptionIntegrationManifest {
	title: string
	description: string
	example?: string
}

interface IEncryptionInstructionManifest {
	title: string
	points?: string[]
	guidelines?: string[]
}

interface IEncryptionOverviewManifest {
	title: string
	description: string
	envelopeContract?: Record<string, unknown>
	threatModel?: Record<string, unknown>
	keyDerivation?: Record<string, unknown>
}

interface IEncryptionManifest {
	overview: IEncryptionOverviewManifest
	providers: Record<string, IEncryptionProviderManifest>
	integrations: Record<string, IEncryptionIntegrationManifest>
	instructions: Record<string, IEncryptionInstructionManifest>
}

export function handleGetEncryption(args: IGetEncryptionOptions = {}): IMcpToolResult {
	const data = encryptionData as unknown as IEncryptionManifest
	const rawTopic = (args.topic || '').trim().toLowerCase()
	const section = args.section || 'all'
	const query = (args.query || '').trim().toLowerCase()

	// 1. Resolve normalized topic
	let resolvedTopic = ''
	if (rawTopic && rawTopic !== 'all') {
		resolvedTopic = TOPIC_ALIASES[rawTopic] || ''
		if (!resolvedTopic) {
			// Find partial match in providers
			const providerKey = Object.keys(data.providers).find(k => k.toLowerCase().includes(rawTopic))
			if (providerKey) {
				resolvedTopic = providerKey
			} else if (data.integrations[rawTopic]) {
				resolvedTopic = rawTopic
			} else if (data.instructions[rawTopic]) {
				resolvedTopic = rawTopic
			}
		}
	}

	// 2. Perform query search if query is specified
	if (query) {
		const matches: { query: string; results: Record<string, unknown>[] } = { query, results: [] }

		// Search providers
		for (const [key, prov] of Object.entries(data.providers)) {
			const str = JSON.stringify(prov).toLowerCase()
			if (str.includes(query)) {
				matches.results.push({
					type: 'provider',
					name: key,
					summary: prov.description,
					matchedSection: prov
				})
			}
		}

		// Search integrations
		for (const [key, intg] of Object.entries(data.integrations)) {
			const str = JSON.stringify(intg).toLowerCase()
			if (str.includes(query)) {
				matches.results.push({
					type: 'integration',
					name: key,
					title: intg.title,
					matchedSection: intg
				})
			}
		}

		// Search instructions
		for (const [key, inst] of Object.entries(data.instructions)) {
			const str = JSON.stringify(inst).toLowerCase()
			if (str.includes(query)) {
				matches.results.push({
					type: 'instruction',
					name: key,
					title: inst.title,
					points: (inst.points || []).filter((p: string) => p.toLowerCase().includes(query))
				})
			}
		}

		return {
			content: [
				{
					type: 'text' as const,
					text: JSON.stringify(matches, null, 2)
				}
			]
		}
	}

	// 3. Topic specific view
	if (resolvedTopic === 'migration') {
		return getEncryptionMigrationPayload(section)
	}

	if (resolvedTopic) {
		// Is it a provider?
		if (data.providers[resolvedTopic]) {
			const prov = data.providers[resolvedTopic]
			const result: Record<string, unknown> = { provider: prov.name, algorithm: prov.algorithm }

			if (section === 'all' || section === 'reference') {
				result.description = prov.description
				result.features = prov.features
				result.options = prov.options
				if (prov.perCallOptions) {
					result.perCallOptions = prov.perCallOptions
				}
				result.methods = prov.methods
			}
			if (section === 'all' || section === 'examples') {
				result.recipe = prov.recipe
			}
			if (section === 'all' || section === 'instructions') {
				result.securityNotice = data.overview.threatModel
			}

			return {
				content: [
					{
						type: 'text' as const,
						text: JSON.stringify(result, null, 2)
					}
				]
			}
		}

		// Is it an integration?
		if (data.integrations[resolvedTopic]) {
			const intg = data.integrations[resolvedTopic]
			const result: Record<string, unknown> = { integration: resolvedTopic, title: intg.title }

			if (section === 'all' || section === 'reference') {
				result.description = intg.description
			}
			if (section === 'all' || section === 'examples') {
				result.example = intg.example
			}
			if (section === 'all' || section === 'instructions') {
				result.guidelines = data.instructions.securityGuarantees
			}

			return {
				content: [
					{
						type: 'text' as const,
						text: JSON.stringify(result, null, 2)
					}
				]
			}
		}

		// Is it an instruction?
		if (data.instructions[resolvedTopic]) {
			const inst = data.instructions[resolvedTopic]
			return {
				content: [
					{
						type: 'text' as const,
						text: JSON.stringify(inst, null, 2)
					}
				]
			}
		}

		// Overview
		if (resolvedTopic === 'overview') {
			let result: Record<string, unknown> = { ...data.overview }
			if (section === 'reference') {
				result = { envelopeContract: data.overview.envelopeContract }
			} else if (section === 'instructions') {
				result = { threatModel: data.overview.threatModel, keyDerivation: data.overview.keyDerivation }
			}
			return {
				content: [
					{
						type: 'text' as const,
						text: JSON.stringify(result, null, 2)
					}
				]
			}
		}
	}

	// 4. Default / Catalog view
	const catalog = {
		title: data.overview.title,
		description: data.overview.description,
		availableProviders: Object.keys(data.providers).map(k => ({
			name: k,
			algorithm: data.providers[k].algorithm,
			category: data.providers[k].category,
			description: data.providers[k].description
		})),
		availableIntegrations: Object.keys(data.integrations).map(k => ({
			key: k,
			title: data.integrations[k].title,
			description: data.integrations[k].description
		})),
		availableInstructions: Object.keys(data.instructions).map(k => ({
			key: k,
			title: data.instructions[k].title
		})),
		envelopeContract: section === 'reference' || section === 'all' ? data.overview.envelopeContract : undefined,
		instructionsSummary:
			section === 'instructions' || section === 'all'
				? Object.values(data.instructions).map((i: IEncryptionInstructionManifest) => ({ title: i.title, points: i.points }))
				: undefined
	}

	return {
		content: [
			{
				type: 'text' as const,
				text: JSON.stringify(catalog, null, 2)
			}
		]
	}
}
