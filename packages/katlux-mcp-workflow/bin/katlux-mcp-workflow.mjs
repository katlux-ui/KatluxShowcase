#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startServer } from '@katlux/mcp-core'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distPath = resolve(__dirname, '../dist/index.mjs')

const mod = existsSync(distPath)
	? await import(distPath)
	: await import(resolve(__dirname, '../src/index.ts'))

const createPlugin = mod.createPlugin || mod.default
await startServer({
	plugins: [createPlugin()]
})

