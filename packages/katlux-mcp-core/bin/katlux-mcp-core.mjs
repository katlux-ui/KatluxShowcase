#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distPath = resolve(__dirname, '../dist/index.mjs')

const mod = existsSync(distPath)
	? await import(distPath)
	: await import(resolve(__dirname, '../src/index.ts'))

const startServer = mod.startServer || mod.default?.startServer
await startServer()
