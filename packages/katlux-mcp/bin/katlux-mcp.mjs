#!/usr/bin/env node
import { existsSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distPath = resolve(__dirname, '../dist/index.mjs')

const mod = existsSync(distPath)
	? await import(distPath)
	: await import(resolve(__dirname, '../src/index.ts'))

if (process.argv.includes('--stats')) {
	const handleInspectProject = mod.handleInspectProject
	if (handleInspectProject) {
		const res = await handleInspectProject({ scope: 'stats', cwd: process.cwd() })
		console.log(res.content?.[0]?.text || '')
		process.exit(0)
	}
}

const startServer = mod.startServer || mod.default?.startServer
await startServer()
