#!/usr/bin/env node
/**
 * buildManifests.mjs
 * Generates JSON manifests for @katlux/mcp by scanning:
 *   - Component skill reference (.agents/skills/katlux-components/SKILL.md)
 *   - Provider skill reference (.agents/skills/katlux-providers/SKILL.md)
 *   - SCSS design tokens (packages/katlux-preset-modern/src/runtime/assets/scss/css-variables.scss)
 *   - SVG icons (packages/katlux-toolkit/src/runtime/presets/default/assets/svg/*.svg)
 */

import { readFileSync, mkdirSync, existsSync } from 'fs'
import { resolve, join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { buildIconsManifest, buildTokensManifest } from './manifests/iconsAndTokens.mjs'
import { buildComponentsManifest } from './manifests/componentsManifest.mjs'
import { buildProvidersManifest } from './manifests/providersManifest.mjs'
import { buildPresetContractsManifest } from './manifests/presetContractsManifest.mjs'
import { buildComposablesManifest } from './manifests/composablesManifest.mjs'
import { buildMigrationsManifest } from './manifests/migrationsManifest.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PACKAGE_DIR = resolve(__dirname, '..')
const ROOT_DIR = resolve(PACKAGE_DIR, '../..')
const DATA_DIR = resolve(PACKAGE_DIR, 'src/data')

if (!existsSync(DATA_DIR)) {
	mkdirSync(DATA_DIR, { recursive: true })
}

console.log('[buildManifests] Generating Katlux MCP manifests...')

buildIconsManifest(ROOT_DIR, DATA_DIR)
buildTokensManifest(ROOT_DIR, DATA_DIR)
buildComponentsManifest(ROOT_DIR, DATA_DIR)
buildProvidersManifest(DATA_DIR)
buildComposablesManifest(ROOT_DIR, DATA_DIR)

const typesPath = join(DATA_DIR, 'types.manifest.json')
if (existsSync(typesPath)) {
	const typesCount = Object.keys(JSON.parse(readFileSync(typesPath, 'utf-8'))).length
	console.log(`  ✔ types.manifest.json: ${typesCount} TypeScript types & interfaces cataloged`)
}

buildPresetContractsManifest(ROOT_DIR, DATA_DIR)
buildMigrationsManifest(ROOT_DIR, DATA_DIR)

console.log('[buildManifests] All manifests generated successfully.')
