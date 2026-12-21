import {
	matchApiRoute,
	type IFileFacts,
	type IInspectProjectArgs,
	type IWorkspaceEnricher,
	type IWorkspaceIndex
} from '@katlux/mcp-core'
import { analyzeProviders } from './providerAnalyzer.js'
import { analyzeRouteDataFilters, enrichKatluxVueFacts } from './katluxComponentEnricher.js'
import { handleProvidersScope, handlePresetsScope } from './providersAndPresetsScope.js'

const KNOWN_KATLUX_COMPOSABLES = new Set([
	'useKatluxI18n',
	'useKatluxValidation',
	'useVirtualDataset',
	'useDataProvider'
])

export const katluxEnricher: IWorkspaceEnricher = {
	id: 'helper',
	contributedScopes: ['providers', 'presets'],

	enrichFileFacts(relPath: string, content: string, facts: IFileFacts): void {
		const normRel = relPath.replace(/\\/g, '/')
		const skipProviderExtraction =
			normRel.startsWith('packages/katlux-mcp-') || normRel.includes('/tools/scaffold/')

		if (facts.kind === 'vue-page' || facts.kind === 'vue-component') {
			enrichKatluxVueFacts(content, facts)
			if (!skipProviderExtraction) {
				const provAnalysis = analyzeProviders(relPath, content)
				if (provAnalysis.providers.length > 0) {
					facts.providers = provAnalysis.providers
				}
			}
			return
		}

		if (facts.kind === 'server-route') {
			if (facts.routes && facts.routes.length > 0) {
				const dataFilterRes = analyzeRouteDataFilters(relPath, content)
				if (dataFilterRes.usesDataFilter) {
					for (const r of facts.routes) {
						r.usesDataFilter = true
						r.filterImports = dataFilterRes.filterImports
					}
				}
			}
			return
		}

		if (facts.kind !== 'test' && facts.kind !== 'todo') {
			if (!skipProviderExtraction) {
				const provAnalysis = analyzeProviders(relPath, content)
				if (provAnalysis.providers.length > 0) {
					facts.providers = provAnalysis.providers
				}
			}

			const tokensSet = new Set<string>(facts.styles?.tokens || [])
			const tokenRegex = /--k-[a-zA-Z0-9-_]+/g
			let m: RegExpExecArray | null
			while ((m = tokenRegex.exec(content)) !== null) {
				tokensSet.add(m[0])
			}
			if (tokensSet.size > 0) {
				facts.styles = {
					...(facts.styles || {}),
					tokens: Array.from(tokensSet)
				}
			}
		}
	},

	enrichGraph(index: IWorkspaceIndex): void {
		const { files, graph } = index
		const allRoutes: Array<{ path: string; method?: string; filePath: string; lineStart?: number; lineEnd?: number }> = []

		for (const [relPath, record] of files.entries()) {
			if (record.facts.types) {
				for (const t of record.facts.types) {
					t.isKatluxConnected = undefined
					t.connectedReasons = undefined
				}
			}
			if (record.facts.providers) {
				for (const p of record.facts.providers) {
					const providerId = `${relPath}#${p.name}`
					graph.addNode({
						id: providerId,
						filePath: relPath,
						symbolName: p.name,
						kind: 'provider',
						confidence: 'resolved',
						uses: new Set(),
						usedBy: new Set(),
						metadata: { type: p.type, options: p.options, lineStart: p.lineStart, lineEnd: p.lineEnd }
					})
					graph.addEdge(relPath, providerId, 'resolved')
				}
			}
			if (record.facts.routes) {
				for (const r of record.facts.routes) {
					allRoutes.push({
						path: r.path,
						method: r.method,
						filePath: relPath,
						lineStart: r.lineStart,
						lineEnd: r.lineEnd
					})
				}
			}
		}

		for (const [relPath, record] of files.entries()) {
			if (record.facts.providers) {
				for (const p of record.facts.providers) {
					const providerId = `${relPath}#${p.name}`
					if (p.apiUrl?.url) {
						const routeMatch = matchApiRoute(p.apiUrl.url, allRoutes)
						if (routeMatch.matched) {
							p.apiUrl.confidence = 'resolved'
							p.apiUrl.routeFilePath = routeMatch.matched.filePath
							p.apiUrl.routeLineStart = routeMatch.matched.lineStart
							p.apiUrl.routeLineEnd = routeMatch.matched.lineEnd
							if (routeMatch.allMatched && routeMatch.allMatched.length > 1) {
								p.apiUrl.candidates = routeMatch.allMatched.map(m => m.filePath)
							} else {
								p.apiUrl.candidates = undefined
							}
							for (const m of routeMatch.allMatched || [routeMatch.matched]) {
								const routeId = `${m.filePath}#route:${m.method || 'ALL'}:${m.path}`
								graph.addEdge(providerId, routeId, 'resolved')
								graph.addEdge(relPath, m.filePath, 'resolved')
							}
						} else if (routeMatch.candidates && routeMatch.candidates.length > 0) {
							p.apiUrl.confidence = 'dynamic'
							p.apiUrl.candidates = routeMatch.candidates
							p.apiUrl.routeFilePath = undefined
							p.apiUrl.routeLineStart = undefined
							p.apiUrl.routeLineEnd = undefined
						} else {
							p.apiUrl.routeFilePath = undefined
							p.apiUrl.routeLineStart = undefined
							p.apiUrl.routeLineEnd = undefined
							p.apiUrl.candidates = undefined
						}
					}

					if (p.genericType) {
						graph.addEdge(providerId, `type#${p.genericType}`, 'resolved')
						graph.addEdge(relPath, `type#${p.genericType}`, 'resolved')
						for (const [candFile, candRec] of files.entries()) {
							const matchingType = candRec.facts.types?.find(t => t.name === p.genericType)
							if (matchingType) {
								matchingType.isKatluxConnected = true
								if (!matchingType.connectedReasons) matchingType.connectedReasons = []
								matchingType.connectedReasons.push(`Provider generic in ${relPath}`)
								graph.addEdge(providerId, `${candFile}#${p.genericType}`, 'resolved')
								graph.addEdge(relPath, candFile, 'resolved')
								break
							}
						}
					}
				}
			}

			if (record.facts.routes && record.facts.routes.length > 0) {
				for (const imp of record.imports) {
					let targetPath = imp.resolvedPath
					if (targetPath) {
						for (const ext of ['', '.ts', '.js', '.mjs']) {
							if (files.has(`${targetPath}${ext}`)) {
								targetPath = `${targetPath}${ext}`
								break
							}
						}
						const targetRec = files.get(targetPath)
						for (const spec of imp.specifiers) {
							if (spec.imported.endsWith('Service') || spec.imported.endsWith('Repository')) {
								const svcType = targetRec?.facts.types?.find(t => t.name === spec.imported)
								if (svcType) {
									svcType.isKatluxConnected = true
									if (!svcType.connectedReasons) svcType.connectedReasons = []
									svcType.connectedReasons.push(`Service imported by route ${relPath}`)
								}
							}
						}
					}
				}
			}

			if (record.facts.katluxComponents) {
				for (const kComp of record.facts.katluxComponents) {
					graph.addEdge(relPath, `katlux#${kComp}`, 'resolved')
				}
				for (const imp of record.imports) {
					if (imp.resolvedPath) {
						let targetPath = imp.resolvedPath
						for (const ext of ['', '.ts', '.js', '.mjs']) {
							if (files.has(`${targetPath}${ext}`)) {
								targetPath = `${targetPath}${ext}`
								break
							}
						}
						const targetRec = files.get(targetPath)
						if (targetRec?.facts.types) {
							for (const t of targetRec.facts.types) {
								if (imp.specifiers.some(s => s.imported === t.name)) {
									t.isKatluxConnected = true
									if (!t.connectedReasons) t.connectedReasons = []
									t.connectedReasons.push(`Imported by ${relPath} using ${record.facts.katluxComponents?.join(', ')}`)
								}
							}
						}
					}
				}
			}

			if (record.facts.autoImportedCalls) {
				for (const callName of record.facts.autoImportedCalls) {
					if (KNOWN_KATLUX_COMPOSABLES.has(callName)) {
						graph.addEdge(relPath, `katlux#${callName}`, 'inferred')
					}
				}
			}

			if (record.facts.componentUsages) {
				for (const usage of record.facts.componentUsages) {
					if (usage.isKatlux) {
						graph.addEdge(relPath, `katlux#${usage.name}`, 'resolved')
					}

					if (usage.dataProviderBinding) {
						const bindingName = usage.dataProviderBinding
						let boundProviderId = `${relPath}#${bindingName}`
						const inSameFile = record.facts.providers?.some(p => p.name === bindingName)
						if (inSameFile) {
							graph.addEdge(relPath, boundProviderId, 'resolved')
						} else {
							let imported = false
							for (const imp of record.imports) {
								const spec = imp.specifiers.find(s => s.local === bindingName)
								if (spec && imp.resolvedPath) {
									let resolvedFile = imp.resolvedPath
									for (const ext of ['', '.ts', '.js', '.mjs', '.vue']) {
										if (files.has(`${resolvedFile}${ext}`)) {
											resolvedFile = `${resolvedFile}${ext}`
											break
										}
									}
									boundProviderId = `${resolvedFile}#${spec.imported}`
									graph.addEdge(relPath, boundProviderId, 'resolved')
									graph.addEdge(relPath, resolvedFile, 'resolved')
									imported = true
									break
								}
							}
							if (!imported) {
								for (const cand of files.keys()) {
									if (cand.endsWith(`/${bindingName}.ts`) || cand.endsWith(`/${bindingName}.js`)) {
										graph.addEdge(relPath, cand, 'inferred')
										break
									}
								}
							}
						}
					}
				}
			}
		}
	},

	inspectScope(scope: string, index: IWorkspaceIndex, args: IInspectProjectArgs): string | undefined {
		const limit = args.limit ?? 30
		const offset = args.offset ?? 0
		const format = args.format || 'text'
		if (scope === 'providers') {
			return handleProvidersScope(index, args.target, limit, offset, format)
		}
		if (scope === 'presets') {
			return handlePresetsScope(index, args.target, limit, offset, format)
		}
		return undefined
	}
}

