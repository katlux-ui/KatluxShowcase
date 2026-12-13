#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { startServer } from '@katlux/mcp-core'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distPath = resolve(__dirname, '../dist/index.mjs')
const targetPath = existsSync(distPath)
	? distPath
	: resolve(__dirname, '../src/index.ts')

const mod = await import(pathToFileURL(targetPath).href)

const createPlugin = mod.createPlugin || mod.default
await startServer({
	plugins: [createPlugin()]
})

