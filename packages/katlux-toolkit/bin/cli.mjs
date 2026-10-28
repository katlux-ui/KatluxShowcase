#!/usr/bin/env node
/**
 * @katlux/toolkit CLI Dispatcher
 *
 * Supported commands:
 *   npx @katlux/toolkit create-preset <preset-name> [--base=<base>]
 *   npx @katlux/toolkit katlux-add-ref
 *
 * katlux-add-ref installs 5 focused AI skill files under .agents/skills/katlux-*
 * and scaffolds AGENTS.md + .agents/rules/rules.md if they don't exist.
 */

import { spawn } from 'child_process'
import { existsSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

const RESET = '\x1b[0m'
const CYAN = '\x1b[36m'
const BOLD = '\x1b[1m'
const RED = '\x1b[31m'
const YELLOW = '\x1b[33m'
const DIM = '\x1b[2m'

const args = process.argv.slice(2)
const command = args[0]

function printHelp() {
	console.log(`
${BOLD}Katlux Toolkit CLI${RESET}

${BOLD}Usage:${RESET}
  npx @katlux/toolkit <command> [options]

${BOLD}Commands:${RESET}
  ${CYAN}create-preset <name> [--base=<base>]${RESET}
      Scaffold a new custom preset (e.g. "cyber-brand --base=modern").
      Any preset can be token-only. Base presets leverage cascading inheritance without copying files.

  ${CYAN}katlux-ai-init [options]${RESET}
      Initialize Katlux AI skills, context (AGENTS.md), and configure MCP server.
      Flags: --cursor, --vscode, --all, --scripts, --dry-run, --force.

  ${CYAN}katlux-add-ref${RESET} ${DIM}(deprecated, use katlux-ai-init)${RESET}
      Deprecated alias for katlux-ai-init.

  ${CYAN}tokens [--report] [-w <week>] [-p <page>]${RESET}
      Analyze AI conversation token usage, week-by-week trends, and session logs.

  ${CYAN}mcp${RESET}
      Start the Katlux Model Context Protocol (MCP) server over stdio for AI coding assistants.

${BOLD}Examples:${RESET}
  npx @katlux/toolkit katlux-ai-init --all
  npx @katlux/toolkit katlux-ai-init --cursor
  npx @katlux/toolkit tokens --report
  npx @katlux/toolkit create-preset cyber-brand --base=modern
  npx @katlux/toolkit mcp
`)
}

if (!command || command === '--help' || command === '-h' || command === 'help') {
	printHelp()
	process.exit(0)
}

let scriptPath = null
let forwardedArgs = []

if (command === 'create-preset') {
	scriptPath = resolve(__dirname, 'create-preset.mjs')
	forwardedArgs = args.slice(1)
} else if (command === 'katlux-ai-init' || command === 'ai-init') {
	scriptPath = resolve(__dirname, 'ai-init.mjs')
	forwardedArgs = args.slice(1)
} else if (command === 'katlux-add-ref' || command === 'add-ref') {
	scriptPath = resolve(__dirname, 'add-ai-reference.mjs')
	forwardedArgs = args.slice(1)
} else if (command === 'tokens' || command === 'ai-tokens') {
	scriptPath = resolve(__dirname, 'ai-tokens.mjs')
	forwardedArgs = args.slice(1)
} else if (command === 'mcp') {
	const localMcpBin = resolve(__dirname, '../../katlux-mcp/bin/katlux-mcp.mjs')
	if (existsSync(localMcpBin)) {
		scriptPath = localMcpBin
		forwardedArgs = args.slice(1)
	} else {
		const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
		const child = spawn(npxCmd, ['-y', '@katlux/mcp', ...args.slice(1)], { stdio: 'inherit' })
		child.on('exit', (code) => process.exit(code ?? 0))
	}
} else {
	console.log(`${RED}${BOLD}[katlux] ✖${RESET} Unknown command: "${command}"`)
	printHelp()
	process.exit(1)
}

const child = spawn(process.execPath, [scriptPath, ...forwardedArgs], {
	stdio: 'inherit',
})

child.on('exit', (code) => {
	process.exit(code ?? 0)
})
