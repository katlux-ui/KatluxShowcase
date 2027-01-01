import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'fs'
import { resolve, join, dirname } from 'path'
import ts from 'typescript'
import { parse as parseSfc } from '@vue/compiler-sfc'

function resolveTypeFilePath(rootDir, importPath, fromDir) {
	if (importPath === '@katlux/toolkit/types') {
		return resolve(rootDir, 'packages/katlux-toolkit/types.ts')
	}
	if (importPath.startsWith('#toolkit/')) {
		return resolve(rootDir, 'packages/katlux-toolkit/src/runtime', importPath.replace('#toolkit/', '') + '.ts')
	}
	if (importPath.startsWith('.')) {
		const rawPath = resolve(fromDir, importPath)
		return rawPath.endsWith('.ts') ? rawPath : rawPath + '.ts'
	}
	return null
}

function resolveTypeReference(rootDir, typeName, importPath, fromDir, visited = new Set()) {
	const resolvedFilePath = resolveTypeFilePath(rootDir, importPath, fromDir)
	if (!resolvedFilePath || !existsSync(resolvedFilePath)) return null

	const visitKey = `${resolvedFilePath}::${typeName}`
	if (visited.has(visitKey)) return null
	visited.add(visitKey)

	const content = readFileSync(resolvedFilePath, 'utf-8')
	const sf = ts.createSourceFile('typeRef.ts', content, ts.ScriptTarget.Latest, true)
	let members = []
	let namedReexport = null
	const starReexports = []

	ts.forEachChild(sf, (node) => {
		if (ts.isInterfaceDeclaration(node) && node.name.text === typeName) {
			members = node.members
		} else if (ts.isTypeAliasDeclaration(node) && node.name.text === typeName && ts.isTypeLiteralNode(node.type)) {
			members = node.type.members
		} else if (
			ts.isExportDeclaration(node) &&
			node.moduleSpecifier &&
			ts.isStringLiteral(node.moduleSpecifier)
		) {
			const modSpec = node.moduleSpecifier.text
			if (node.exportClause && ts.isNamedExports(node.exportClause)) {
				for (const spec of node.exportClause.elements) {
					if (spec.name.text === typeName) {
						const origName = spec.propertyName ? spec.propertyName.text : spec.name.text
						namedReexport = { origName, modSpec }
					}
				}
			} else if (!node.exportClause) {
				starReexports.push(modSpec)
			}
		}
	})

	if (members.length > 0) {
		return { members, sf }
	}

	const fileDir = dirname(resolvedFilePath)
	if (namedReexport) {
		const resolved = resolveTypeReference(rootDir, namedReexport.origName, namedReexport.modSpec, fileDir, visited)
		if (resolved) return resolved
	}
	for (const modSpec of starReexports) {
		const resolved = resolveTypeReference(rootDir, typeName, modSpec, fileDir, visited)
		if (resolved && resolved.members.length > 0) return resolved
	}

	return null
}

function collectTypeMembers(rootDir, typeNode, sourceFile, componentName, presetsDir, importMap, onMember) {
	if (ts.isTypeLiteralNode(typeNode)) {
		for (const m of typeNode.members) {
			onMember(m, sourceFile)
		}
		return
	}
	if (ts.isTypeReferenceNode(typeNode)) {
		const refName = typeNode.typeName.getText(sourceFile)
		const mod = importMap.get(refName)
		if (!mod) return
		const resolved = resolveTypeReference(rootDir, refName, mod, join(presetsDir, componentName))
		if (!resolved) return
		for (const m of resolved.members) {
			onMember(m, resolved.sf)
		}
	}
}

function analyzeComponentPreset(rootDir, presetsDir, globalsDir, comp) {
	const filePath = join(presetsDir, comp, `${comp}.vue`)
	if (!existsSync(filePath)) return null

	const content = readFileSync(filePath, 'utf-8')
	const parsed = parseSfc(content)

	let rootTag = 'div'
	let rootClass = comp
	const slots = new Set()

	if (parsed.descriptor.template) {
		const tmpl = parsed.descriptor.template.content
		const firstLine = tmpl.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0) || ''
		const pugMatch = firstLine.match(/^([a-zA-Z0-9_-]+)?(?:\.([a-zA-Z0-9_-]+))?/)
		if (pugMatch) {
			if (pugMatch[1] && !pugMatch[1].startsWith('.')) rootTag = pugMatch[1]
			if (pugMatch[2]) rootClass = pugMatch[2]
		}
		for (const sm of tmpl.matchAll(/slot(?:\(name=["']([^"']+)["']\))?/g)) {
			slots.add(sm[1] || 'default')
		}
		for (const sm of tmpl.matchAll(/<slot(?:\s+name=["']([^"']+)["'])?/g)) {
			slots.add(sm[1] || 'default')
		}
	}

	const props = []
	const defaults = {}
	const emits = []
	const typeImports = []
	const scriptContent = parsed.descriptor.scriptSetup ? parsed.descriptor.scriptSetup.content : ''

	if (scriptContent) {
		const sf = ts.createSourceFile(`${comp}.vue`, scriptContent, ts.ScriptTarget.Latest, true)
		const importMap = new Map()

		const addPropMember = (m, memberSf) => {
			if (!ts.isPropertySignature(m)) return
			const propName = m.name.getText(memberSf)
			if (props.some((p) => p.name === propName)) return
			props.push({
				name: propName,
				type: m.type ? m.type.getText(memberSf) : 'any',
				required: !m.questionToken
			})
		}

		const addEmitMember = (m, memberSf) => {
			if (!ts.isCallSignatureDeclaration(m)) return
			const sig = m.getText(memberSf)
			const firstParam = m.parameters[0]
			if (!firstParam?.type) return
			const evNames = ts.isUnionTypeNode(firstParam.type)
				? firstParam.type.types.map((t) => t.getText(memberSf).replace(/^['"]|['"]$/g, ''))
				: [firstParam.type.getText(memberSf).replace(/^['"]|['"]$/g, '')]
			for (const evName of evNames) {
				if (!evName || emits.some((e) => e.name === evName && e.signature === sig)) continue
				emits.push({ name: evName, signature: sig })
			}
		}

		function visit(node) {
			if (ts.isImportDeclaration(node)) {
				const importText = node.getText(sf)
				const modSpec = node.moduleSpecifier.text
				if (node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
					for (const el of node.importClause.namedBindings.elements) {
						importMap.set(el.name.text, modSpec)
					}
				}
				if (modSpec.includes('@katlux') || modSpec.startsWith('#toolkit') || modSpec.includes('types')) {
					typeImports.push(importText.trim())
				}
			}

			if (ts.isCallExpression(node)) {
				const callText = node.expression.getText(sf)
				if (callText === 'withDefaults') {
					const firstArg = node.arguments[0]
					const secondArg = node.arguments[1]
					if (firstArg && ts.isCallExpression(firstArg) && firstArg.typeArguments?.length) {
						collectTypeMembers(rootDir, firstArg.typeArguments[0], sf, comp, presetsDir, importMap, addPropMember)
					}
					if (secondArg && ts.isObjectLiteralExpression(secondArg)) {
						for (const p of secondArg.properties) {
							if (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) {
								const name = p.name.getText(sf)
								const val = ts.isPropertyAssignment(p) ? p.initializer.getText(sf) : name
								defaults[name] = val
							}
						}
					}
				} else if (callText === 'defineProps' && node.typeArguments?.length) {
					collectTypeMembers(rootDir, node.typeArguments[0], sf, comp, presetsDir, importMap, addPropMember)
				} else if (callText === 'defineEmits' && node.typeArguments?.length) {
					collectTypeMembers(rootDir, node.typeArguments[0], sf, comp, presetsDir, importMap, addEmitMember)
				}
			}
			ts.forEachChild(node, visit)
		}

		visit(sf)
	}

	const globalPath = join(globalsDir, comp, `${comp}.global.vue`)
	if (existsSync(globalPath)) {
		const gContent = readFileSync(globalPath, 'utf-8')
		const tpMatch = gContent.match(/const\s+templateProps\s*=\s*computed\(\s*\(\)\s*=>\s*\(\s*\{([\s\S]*?)\}\s*\)\s*\)/)
		if (tpMatch) {
			const propNames = new Set(props.map((p) => p.name))
			for (const l of tpMatch[1].split(/\r?\n/)) {
				const pm = l.match(/^\s*([a-zA-Z0-9_$]+)\s*[:,\r\n]/)
				if (pm && !pm[1].startsWith('//') && pm[1] !== '...' && !propNames.has(pm[1])) {
					console.warn(`  ⚠ [cross-check] ${comp}: templateProps passes "${pm[1]}" but preset contract does not declare it.`)
				}
			}
		}

		const emitNames = new Set(emits.map((e) => e.name))
		for (const um of gContent.matchAll(/@([a-zA-Z0-9_:-]+)=/g)) {
			const ev = um[1]
			if (ev.startsWith('update:') && !emitNames.has(ev)) {
				console.warn(`  ⚠ [cross-check] ${comp}: *.global.vue listens to "@${ev}" but preset contract does not declare it.`)
			}
		}
	}

	return {
		name: comp,
		rootTag,
		rootClass,
		props,
		defaults,
		emits,
		slots: Array.from(slots),
		typeImports
	}
}

/** Generate `preset-contracts.manifest.json` and mirror it to `@katlux/toolkit/bin/preset-contracts.json`. */
export function buildPresetContractsManifest(rootDir, dataDir) {
	const presetsDir = resolve(rootDir, 'packages/katlux-toolkit/src/runtime/presets/default/components')
	const globalsDir = resolve(rootDir, 'packages/katlux-toolkit/src/runtime/components')
	const presetContracts = {}

	if (!existsSync(presetsDir)) return

	const compDirs = readdirSync(presetsDir).filter((d) => statSync(join(presetsDir, d)).isDirectory()).sort()
	for (const comp of compDirs) {
		const contract = analyzeComponentPreset(rootDir, presetsDir, globalsDir, comp)
		if (contract) {
			presetContracts[comp] = contract
		}
	}

	writeFileSync(
		join(dataDir, 'preset-contracts.manifest.json'),
		JSON.stringify(presetContracts, null, 2),
		'utf-8'
	)

	const toolkitBinDir = resolve(rootDir, 'packages/katlux-toolkit/bin')
	if (existsSync(toolkitBinDir)) {
		writeFileSync(
			join(toolkitBinDir, 'preset-contracts.json'),
			JSON.stringify(presetContracts, null, 2),
			'utf-8'
		)
	}

	console.log(`  ✔ preset-contracts.manifest.json: ${Object.keys(presetContracts).length} component preset contracts cataloged`)
}

