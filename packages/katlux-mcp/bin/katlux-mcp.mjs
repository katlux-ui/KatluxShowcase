#!/usr/bin/env node
import { existsSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distPath = resolve(__dirname, '../dist/index.mjs')

if (existsSync(distPath)) {
	const { startServer } = await import(distPath)
	await startServer()
} else {
	// Fallback to local TypeScript in dev if dist doesn't exist yet
	const srcPath = resolve(__dirname, '../src/index.ts')
	const { startServer } = await import(srcPath)
	await startServer()
}
