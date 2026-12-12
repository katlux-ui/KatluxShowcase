#!/usr/bin/env node
import { existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const distPath = resolve(__dirname, '../dist/index.mjs')
const targetPath = existsSync(distPath)
	? distPath
	: resolve(__dirname, '../src/index.ts')

const mod = await import(pathToFileURL(targetPath).href)

const startServer = mod.startServer || mod.default?.startServer
await startServer()
